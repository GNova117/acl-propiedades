import { lazy, Suspense, useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from "react";
import PlanCanvas2D from "./plan-canvas-2d";
import PlanMap2D from "./plan-map-2d";
import ObjetosPalette from "./objetos-palette";
import ZonasPanel from "./zonas-panel";
import MurosTabla from "./muros-tabla";
import { agregarAberturaEnMapa, actualizarAberturaEnMapa, moverAberturaEnMapa, parcheDeEstilo, quitarAberturaEnMapa } from "../../lib/construccion/aberturasMapa";
import { ESTILOS_PUERTA, ESTILOS_VENTANA, estiloDe, estilosDe } from "../../lib/construccion/estilosAbertura";
import { puntoInterior } from "../../lib/construccion/geometry";
import { pegarAPared } from "../../lib/construccion/instalaciones";
import { conexionesEscaleras, problemaDeConexion } from "../../lib/construccion/conexiones";
import { PLANTILLAS, aplicarPlantilla } from "../../lib/construccion/plantillas";
import { murosDeContorno, moverVerticesLigados, rectanguloPuntos, setGiroContorno, setLargoContorno } from "../../lib/construccion/contorno";
import { aplicarDivisor, cambiarMedidaZona, redimensionarZona } from "../../lib/construccion/divisores";
import { usePlanDrag } from "./plan-drag";
import { gridStep, usePlanViewport } from "./use-plan-viewport";
import { useCoarsePointer } from "./use-coarse-pointer";
import {
  appendByMeasure,
  clampOpeningsToWalls,
  closingGap,
  moveVertex,
  pointInPolygon,
  polygonArea,
  polygonBounds,
  polygonPerimeter,
  setWallLength,
  snapBoundsToNeighbors,
  snapToAxes,
  unionBounds,
  wallSegmentsFromPolygon,
  type Bounds,
  type Point,
} from "../../lib/construccion/geometry";
import { cortarPorMedida, dividirHabitacion, puntoEnBorde } from "../../lib/construccion/dividir";
import { ZONAS, zonaDe, colocarKit, nuevoObjeto, objetoDef, type Kit } from "../../lib/construccion/objetos";
import { exportPlanAsPdf, exportPlanAsPng, planAsPngBlob } from "../../lib/construccion/export-plan";
import PublicarPlano from "./publicar-plano";
import { downloadDxf } from "../../lib/construccion/exportDxf";
import { db } from "../../lib/dataStore";
import { compressImageFile } from "../../lib/imageCompression";
import {
  type Abertura,
  type FondoNivel,
  type Habitacion,
  type Objeto,
  type Proyecto,
  type TipoAbertura,
  type TipoHabitacion,
} from "../../lib/construccion/types";
import { crearNivel, duplicarNivel, elevacionesPorNivel, nombreNivelSugerido, quitarNivel } from "../../lib/construccion/niveles";
import { estadisticasHabitacion } from "../../lib/construccion/stats";
import { confirmDialog } from "../../lib/toast";

const CLOSE_TOLERANCE_PX = 14;
const ALIGN_TOLERANCE_PX = 10;
const DEFAULT_ALTURA_M = 2.5;
const SNAP_ROOMS_M = 0.3;

/** Giros disponibles al dibujar por medidas (+ = a la derecha en la pantalla). */
const GIROS = [
  { value: "90", label: "90° a la derecha" },
  { value: "-90", label: "90° a la izquierda" },
  { value: "45", label: "45° a la derecha" },
  { value: "-45", label: "45° a la izquierda" },
  { value: "135", label: "135° a la derecha" },
  { value: "-135", label: "135° a la izquierda" },
  { value: "0", label: "Seguir recto" },
];

/** Caja que encierra habitaciones y objetos (para ajustar la vista y para exportar). */
function contentBoxOf(habs: Habitacion[], objs: Objeto[], fondo?: FondoNivel | null): Bounds | null {
  const boxes = habs.filter((h) => h.puntos.length > 0).map((h) => polygonBounds(h.puntos));
  for (const o of objs) {
    const r = Math.max(o.anchoM, o.largoM) / 2;
    boxes.push({ minX: o.x - r, maxX: o.x + r, minZ: o.z - r, maxZ: o.z + r });
  }
  // El fondo entra al ajuste de vista (para que se vea completo al cambiar de nivel/modo), pero no
  // a la exportación — exportPlanAsPng/Pdf siguen recortando solo a cuartos y muebles.
  if (fondo) boxes.push({ minX: fondo.xM, maxX: fondo.xM + fondo.widthM, minZ: fondo.zM, maxZ: fondo.zM + fondo.heightM });
  return unionBounds(boxes);
}

// Las sumas repetidas dejan ruido de punto flotante (6.4999999999999964): se redondea a 0.1 mm.
const r4 = (v: number) => Math.round(v * 10_000) / 10_000;

function trasladarHabitacion(p: Proyecto, id: string, dx: number, dz: number): Proyecto {
  return {
    ...p,
    habitaciones: p.habitaciones.map((h) => (h.id === id ? { ...h, puntos: h.puntos.map((pt) => ({ x: r4(pt.x + dx), z: r4(pt.z + dz) })) } : h)),
    objetos: p.objetos.map((o) => (o.habitacionId === id ? { ...o, x: r4(o.x + dx), z: r4(o.z + dz) } : o)),
  };
}

// three.js/@react-three/fiber son pesados (~250kB gzip) — se difieren hasta que
// alguien de verdad hace clic en "Vista 3D", en vez de bajarlos siempre que se
// abre un proyecto (la mayoría de las ediciones son solo en el plano 2D).
const RoomPreview = lazy(() => import("./room-preview"));

type Props = {
  proyecto: Proyecto;
  setProyecto: Dispatch<SetStateAction<Proyecto>>;
  selectedId: string | null;
  setSelectedId: Dispatch<SetStateAction<string | null>>;
  /** El proyecto siempre llega con al menos un nivel (se normaliza al cargarlo). */
  selectedNivelId: string;
  setSelectedNivelId: Dispatch<SetStateAction<string>>;
};

export default function EditorTab({ proyecto, setProyecto, selectedId, setSelectedId, selectedNivelId, setSelectedNivelId }: Props) {
  const currentNivel = proyecto.niveles.find((n) => n.id === selectedNivelId) ?? proyecto.niveles[0];
  const [edificioCompleto, setEdificioCompleto] = useState(false);
  // En teléfono la barra lateral (herramientas y zonas) va plegada para que el plano ocupe la pantalla.
  const [panelAbierto, setPanelAbierto] = useState(false);
  const coarse = useCoarsePointer();
  // Con el dedo hay que acertar más lejos del punto exacto (cerrar el área en el primer punto, muros, esquinas).
  const touch = coarse ? 1.6 : 1;
  const [draftPoints, setDraftPoints] = useState<Point[]>([]);
  const [view, setView] = useState<"2d" | "3d">("2d");
  const [mode, setMode] = useState<"cuarto" | "mapa">("mapa");
  const [placing, setPlacing] = useState<string | null>(null);
  const [selectedObjetoId, setSelectedObjetoId] = useState<string | null>(null);
  const [categoria, setCategoria] = useState<TipoHabitacion>("sala");
  const [medida, setMedida] = useState("");
  const [giro, setGiro] = useState("90");
  const svgRef = useRef<SVGSVGElement>(null);
  const medidaRef = useRef<HTMLInputElement>(null);

  // Fondo (plano/croquis para calcar) — no vive en `proyecto` (igual que las fotos): tiene su
  // propia tabla sin cascada hacia nivel_id, para no perderse con cada guardado del plano.
  const [fondos, setFondos] = useState<Record<string, FondoNivel>>({});
  const [fondoMoving, setFondoMoving] = useState(false);
  const [fondoLoading, setFondoLoading] = useState(false);
  const [pendingFondoFile, setPendingFondoFile] = useState<File | null>(null);
  const [pendingWidthM, setPendingWidthM] = useState("10");
  const fondoPosRef = useRef<{ xM: number; zM: number } | null>(null);
  const fondoOpacityTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Croquis a borrador con IA — ver server/sketchToPlan.js. No se guarda ningún estado aparte
  // (a diferencia de fotos/fondo): el resultado se vuelve habitaciones normales de una vez.
  const [sketchLoading, setSketchLoading] = useState(false);
  const [sketchError, setSketchError] = useState<string | null>(null);
  const [sketchCostUsd, setSketchCostUsd] = useState<number | null>(null);

  // Contorno y división en "Plano completo": se dibuja el área de la casa y luego se parte en cuartos.
  const [mapDrawing, setMapDrawing] = useState(false);
  // Herramientas de "Plano completo" que se suman a dibujar/dividir: poner puertas o ventanas con un clic
  // sobre cualquier muro, y una regla de dos clics para comprobar una distancia.
  const [herramienta, setHerramientaState] = useState<"puerta" | "ventana" | "regla" | null>(null);
  const [medicion, setMedicion] = useState<Point[]>([]);
  // Imán de "Plano completo": "auto" = la cuadrícula que se ve; o un paso fijo en metros. Al mover cuartos, redimensionarlos
  // o arrastrar divisorias, todo cae sobre líneas de esa cuadrícula (nada queda "a ojo").
  const [iman, setIman] = useState<"auto" | number>("auto");
  const [techos, setTechos] = useState(false);
  const [caminando, setCaminando] = useState<{ x: number; z: number; nivelId: string } | null>(null);
  const [mostrarMedidas, setMostrarMedidas] = useState(false);
  const [estiloPuerta, setEstiloPuerta] = useState<string>(ESTILOS_PUERTA[0].id);
  const [estiloVentana, setEstiloVentana] = useState<string>(ESTILOS_VENTANA[0].id);
  const [herrMsg, setHerrMsg] = useState<string | null>(null);
  const [selAbertura, setSelAbertura] = useState<{ habId: string; id: string } | null>(null);
  const [plantillaId, setPlantillaId] = useState(PLANTILLAS[0].id);
  const [plantillaN, setPlantillaN] = useState<Record<string, number>>({});
  const [plantillaGirar, setPlantillaGirar] = useState(false);
  const [plantillaMsg, setPlantillaMsg] = useState<string | null>(null);
  const [panelTab, setPanelTab] = useState<"zonas" | "muros">("zonas");
  // Pared que se tocó en el plano: solo vale mientras siga seleccionada su zona.
  const [selWallState, setSelWall] = useState<{ habId: string; index: number } | null>(null);
  const selWall = selWallState && selWallState.habId === selectedId ? selWallState : null;
  const [rectAncho, setRectAncho] = useState("");
  const [rectLargo, setRectLargo] = useState("");
  const [corteMuro, setCorteMuro] = useState("0");
  const [corteDist, setCorteDist] = useState("");
  const [splitting, setSplitting] = useState(false);
  const [splitFromState, setSplitFromState] = useState<{ roomId: string; point: Point } | null>(null);
  const [splitMsg, setSplitMsg] = useState<string | null>(null);

  const nivelIdsKey = proyecto.niveles.map((n) => n.id).join(",");
  useEffect(() => {
    const ids = nivelIdsKey ? nivelIdsKey.split(",") : [];
    if (ids.length === 0) {
      setFondos({});
      return;
    }
    db.getConstruccionFondos(ids)
      .then(setFondos)
      .catch(() => setFondos({}));
  }, [nivelIdsKey]);

  const selected = proyecto.habitaciones.find((h) => h.id === selectedId) ?? null;
  const isMap = mode === "mapa";
  // Los cuartos solo se dibujan en "Plano completo" (contorno + divisiones); "Muebles y aberturas" no dibuja.
  const drawing = mapDrawing;
  const splitRoom = isMap && splitting && selected && selected.nivelId === selectedNivelId ? selected : null;
  // El primer clic del corte solo vale mientras siga seleccionado el mismo cuarto.
  const splitFrom = splitFromState && splitFromState.roomId === selectedId ? splitFromState.point : null;
  const mapTool = isMap
    ? mapDrawing
      ? "draw"
      : splitRoom
        ? "split"
        : herramienta === "regla"
          ? "measure"
          : herramienta
            ? "opening"
            : null
    : null;
  // Al elegir una herramienta, colocar un mueble o tocar una zona, la barra lateral se pliega (en teléfono): el plano manda.
  useEffect(() => {
    if (mapTool || placing || selectedId) setPanelAbierto(false);
  }, [mapTool, placing, selectedId]);
  // Escaleras que unen un nivel con el siguiente (el hueco del piso de arriba y el desnivel que salvan).
  const conexiones = useMemo(() => conexionesEscaleras(proyecto), [proyecto]);
  const fantasmas = conexiones
    .filter((c) => c.nivelDestinoId === selectedNivelId)
    .map((c) => ({ huella: c.huella, hueco: c.hueco, etiqueta: `Escalera desde ${proyecto.niveles.find((n) => n.id === c.nivelOrigenId)?.nombre ?? "abajo"}` }));
  const rises = Object.fromEntries(conexiones.map((c) => [c.objetoId, c.riseM]));
  const abSel = selAbertura && isMap ? proyecto.habitaciones.find((h) => h.id === selAbertura.habId)?.aberturas.find((a) => a.id === selAbertura.id) ?? null : null;
  const selectedObjeto = proyecto.objetos.find((o) => o.id === selectedObjetoId) ?? null;
  const objetosDeSelected = selected ? proyecto.objetos.filter((o) => o.habitacionId === selected.id) : [];
  // "Plano completo" muestra un nivel a la vez (cada piso es su propio plano) — el edificio entero
  // solo se ve apilado en la Vista 3D, con el interruptor de más abajo.
  const nivelHabitaciones = proyecto.habitaciones.filter((h) => h.nivelId === selectedNivelId);
  const nivelObjetos = proyecto.objetos.filter((o) => o.nivelId === selectedNivelId);

  const habitacionesVista = isMap ? nivelHabitaciones : selected ? [selected] : [];
  const objetosVista = isMap ? nivelObjetos : objetosDeSelected;
  // El fondo solo se ve (y se ajusta la vista a él) en "Plano completo" — en un cuarto solo
  // estorbaría al calcar justo esa habitación.
  const fondo = isMap ? fondos[selectedNivelId] ?? null : null;
  const contentBox = contentBoxOf(habitacionesVista, objetosVista, fondo);
  // La vista se ajusta sola solo al cambiar de cuarto, de nivel o de modo; mientras se edita no se mueve.
  const vp = usePlanViewport({ box: contentBox, resetKey: `${selectedNivelId}|${isMap ? "mapa" : (selected?.id ?? "nueva")}` });
  const pasoImán = iman === "auto" ? gridStep(vp.visible.maxX - vp.visible.minX) : iman;
  const roomStats = selected ? estadisticasHabitacion(selected, proyecto.objetos) : null;
  // Solo se calcula cuando de verdad hace falta (edificio con 2+ niveles, viendo el 3D completo).
  // Caminando o con "ver todo el edificio" se ve el edificio completo, para poder subir las escaleras.
  const edificio3D = edificioCompleto || !!caminando;
  const elevacionPorNivel = useMemo(
    () => (edificio3D ? elevacionesPorNivel(proyecto) : undefined),
    [edificio3D, proyecto],
  );

  function updateSelected(fn: (h: Habitacion) => Habitacion) {
    setProyecto((p) => ({
      ...p,
      habitaciones: p.habitaciones.map((h) => (h.id === selectedId ? fn(h) : h)),
    }));
  }

  // Solo busca entre los cuartos del nivel actual: un objeto nunca "cae" en un cuarto de otro piso
  // aunque sus coordenadas x,z coincidan con las de abajo.
  function habitacionEn(p: Point): Habitacion | undefined {
    return nivelHabitaciones.find((h) => h.puntos.length >= 3 && pointInPolygon(p, h.puntos));
  }

  function updateObjeto(id: string, patch: Partial<Objeto>) {
    setProyecto((p) => ({ ...p, objetos: p.objetos.map((o) => (o.id === id ? { ...o, ...patch } : o)) }));
  }

  function deleteObjeto(id: string) {
    setProyecto((p) => ({ ...p, objetos: p.objetos.filter((o) => o.id !== id) }));
    setSelectedObjetoId((cur) => (cur === id ? null : cur));
  }

  function duplicateObjeto(o: Objeto) {
    const copia = { ...o, id: crypto.randomUUID(), x: o.x + 0.3, z: o.z + 0.3 };
    setProyecto((p) => ({ ...p, objetos: [...p.objetos, copia] }));
    setSelectedObjetoId(copia.id);
  }

  function handlePlace(p: Point) {
    if (!placing) return;
    const def = objetoDef(placing);
    let { x, z } = p;
    let rotDeg = 0;
    let habId = habitacionEn(p)?.id ?? null;
    // Las instalaciones de pared (contactos, apagadores…) se pegan al muro más cercano, mirando hacia adentro.
    if (def?.montaje === "pared") {
      const pegado = pegarAPared(nivelHabitaciones, p, Math.max(0.8, 30 * vp.mpp));
      if (pegado) ({ x, z, rotDeg, habId } = { x: pegado.x, z: pegado.z, rotDeg: pegado.rotDeg, habId: pegado.habId });
    }
    const nuevo = nuevoObjeto(placing, x, z, habId, selectedNivelId);
    if (!nuevo) return;
    nuevo.rotDeg = rotDeg;
    setProyecto((pr) => ({ ...pr, objetos: [...pr.objetos, nuevo] }));
    setSelectedObjetoId(nuevo.id);
  }

  function addKit(kit: Kit) {
    const room = selected;
    const area = room
      ? polygonBounds(room.puntos)
      : { minX: 0.5, maxX: 6.5, minZ: 0.5, maxZ: 0.5 };
    const items = colocarKit(kit, area, room?.id ?? null, selectedNivelId);
    setProyecto((p) => ({ ...p, objetos: [...p.objetos, ...items] }));
    setPlacing(null);
    setSelectedObjetoId(null);
  }

  function pickObjeto(defId: string | null) {
    setPlacing(defId);
    if (defId) {
      setHerramientaState(null);
      setMedicion([]);
      setSelectedObjetoId(null);
      setView("2d");
    }
  }

  const drag = usePlanDrag({
    getStep: () => (mode === "mapa" ? pasoImán : undefined),
    // Asa de redimensionar: el lado (o la esquina) cae en la línea de la cuadrícula más cercana al puntero.
    onLadoMove: (id, asa, p) => {
      const habs = redimensionarZona(proyecto.habitaciones, id, asa, p, pasoImán);
      if (habs && habs !== proyecto.habitaciones) setProyecto((pr) => ({ ...pr, habitaciones: habs }));
    },
    onObjetoMove: (id, c) => {
      const o = proyecto.objetos.find((x) => x.id === id);
      const def = o ? objetoDef(o.tipo) : undefined;
      if (o && def?.montaje === "pared") {
        const pegado = pegarAPared(proyecto.habitaciones.filter((h) => h.nivelId === o.nivelId), c, Math.max(1.0, 40 * vp.mpp));
        if (pegado) {
          updateObjeto(id, { x: pegado.x, z: pegado.z, rotDeg: pegado.rotDeg });
          return;
        }
      }
      updateObjeto(id, { x: c.x, z: c.z });
    },
    onObjetoDrop: (id) =>
      setProyecto((pr) => {
        const o = pr.objetos.find((x) => x.id === id);
        if (!o) return pr;
        // Un mueble solo puede caer en un cuarto de SU MISMO nivel — nunca "atraviesa" el piso.
        const hab = pr.habitaciones.find((h) => h.nivelId === o.nivelId && h.puntos.length >= 3 && pointInPolygon({ x: o.x, z: o.z }, h.puntos));
        return { ...pr, objetos: pr.objetos.map((x) => (x.id === id ? { ...x, habitacionId: hab?.id ?? null } : x)) };
      }),
    // El lienzo ya no tiene límite: las habitaciones pueden quedar en cualquier coordenada.
    onHabitacionMove: (id, dx, dz) => setProyecto((pr) => (pr.habitaciones.some((x) => x.id === id) ? trasladarHabitacion(pr, id, dx, dz) : pr)),
    onHabitacionDrop: (id) =>
      setProyecto((pr) => {
        const h = pr.habitaciones.find((x) => x.id === id);
        if (!h) return pr;
        // En "Plano completo" el cuarto cae con su esquina sobre una línea de la cuadrícula.
        if (mode === "mapa") {
          const b = polygonBounds(h.puntos);
          const ax = Math.round(b.minX / pasoImán) * pasoImán;
          const az = Math.round(b.minZ / pasoImán) * pasoImán;
          const dx = Math.round((ax - b.minX) * 1e4) / 1e4;
          const dz = Math.round((az - b.minZ) * 1e4) / 1e4;
          return dx === 0 && dz === 0 ? pr : trasladarHabitacion(pr, id, dx, dz);
        }
        // El imán solo pega con cuartos del MISMO nivel — dos pisos con huellas parecidas no deben
        // engancharse entre sí solo por coincidir en x,z.
        const otros = pr.habitaciones.filter((x) => x.id !== id && x.nivelId === h.nivelId && x.puntos.length >= 3).map((x) => polygonBounds(x.puntos));
        const { dx, dz } = snapBoundsToNeighbors(polygonBounds(h.puntos), otros, SNAP_ROOMS_M);
        if (dx === 0 && dz === 0) return pr;
        return trasladarHabitacion(pr, id, dx, dz);
      }),
    // Arrastrar un vértice: imán de 5 cm (en el hook) + alineación con los demás vértices del cuarto.
    onVerticeMove: (id, index, raw) =>
      setProyecto((pr) => {
        const h = pr.habitaciones.find((x) => x.id === id);
        if (!h) return pr;
        // En el plano completo el vértice cae en la cuadrícula; en un cuarto suelto, se alinea con los demás vértices.
        const p = mode === "mapa" ? raw : snapToAxes(raw, h.puntos.filter((_, i) => i !== index), ALIGN_TOLERANCE_PX * vp.mpp);
        const puntos = moveVertex(h.puntos, index, p);
        // Los vértices de otros cuartos que estaban en esa misma esquina se mueven con ella: el muro compartido no se desfasa.
        const habitaciones = moverVerticesLigados(pr.habitaciones, id, puntos).map((x) => (x.puntos === h.puntos ? x : { ...x, aberturas: clampOpeningsToWalls(x.puntos, x.aberturas) }));
        return { ...pr, habitaciones };
      }),
    // Arrastrar una divisoria compartida: los cuartos de ambos lados se reacomodan juntos.
    onDivisorMove: (div, d) =>
      setProyecto((pr) => {
        const habitaciones = aplicarDivisor(pr.habitaciones, div, d);
        return habitaciones ? { ...pr, habitaciones } : pr;
      }),
    // Arrastrar una puerta/ventana ya puesta: se pega al muro más cercano (y su otro lado la sigue).
    onAberturaMove: (habId, id, p) => {
      const res = moverAberturaEnMapa(proyecto, habId, id, p, Math.max(0.6, 40 * vp.mpp), mode === "cuarto" ? habId : undefined);
      if (!res) return;
      setProyecto(() => res.proyecto);
      setSelAbertura(res.seleccion);
      if (mode === "mapa") setSelectedId(res.seleccion.habId);
    },
    // El fondo se mueve libre (sin imán ni límite): debe poder calzar exacto con el plano real.
    onFondoMove: (dx, dz) =>
      setFondos((prev) => {
        const f = prev[selectedNivelId];
        if (!f) return prev;
        const next = { ...f, xM: f.xM + dx, zM: f.zM + dz };
        fondoPosRef.current = { xM: next.xM, zM: next.zM };
        return { ...prev, [selectedNivelId]: next };
      }),
    onFondoDrop: () => {
      const pos = fondoPosRef.current;
      fondoPosRef.current = null;
      if (pos) db.updateConstruccionFondo(selectedNivelId, pos).catch(() => {});
    },
  });

  // Si el nivel seleccionado se borró (o el proyecto cambió de otra fuente), cae al primero que exista.
  useEffect(() => {
    if (!proyecto.niveles.some((nv) => nv.id === selectedNivelId)) setSelectedNivelId(proyecto.niveles[0]?.id ?? "");
  }, [proyecto.niveles, selectedNivelId, setSelectedNivelId]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "SELECT" || t.tagName === "TEXTAREA")) return;
      if (e.key === "Escape") {
        setPlacing(null);
        setSplitting(false);
        setSplitFromState(null);
        setHerramientaState(null);
        setMedicion([]);
        setHerrMsg(null);
        setCaminando(null);
      }
      else if ((e.key === "Delete" || e.key === "Backspace") && selectedObjetoId) {
        e.preventDefault();
        deleteObjeto(selectedObjetoId);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // deleteObjeto solo usa setState funcional.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedObjetoId]);

  function handleCanvasClick(p: Point) {
    if (draftPoints.length >= 3) {
      const first = draftPoints[0];
      if (Math.hypot(p.x - first.x, p.z - first.z) <= Math.min(1, Math.max(0.15, CLOSE_TOLERANCE_PX * touch * vp.mpp))) {
        closeDraftRoom();
        return;
      }
    }
    setDraftPoints((pts) => [...pts, p]);
  }

  function closeDraftRoom() {
    if (draftPoints.length < 3) return;
    const nueva: Habitacion = {
      id: crypto.randomUUID(),
      nivelId: selectedNivelId,
      nombre: mapDrawing ? `Área ${proyecto.habitaciones.length + 1}` : `Habitación ${proyecto.habitaciones.length + 1}`,
      puntos: draftPoints,
      alturaM: DEFAULT_ALTURA_M,
      aberturas: [],
    };
    setProyecto((p) => ({ ...p, habitaciones: [...p.habitaciones, nueva] }));
    setSelectedId(nueva.id);
    setDraftPoints([]);
    setMapDrawing(false);
  }

  /** "Dibujar contorno" en Plano completo: se traza el área y después se divide en cuartos. */
  function startMapDrawing() {
    setHerramienta(null);
    setSelectedId(null);
    setSelectedObjetoId(null);
    setPlacing(null);
    setSplitting(false);
    setSplitFromState(null);
    setSplitMsg(null);
    setDraftPoints([]);
    setView("2d");
    setMapDrawing(true);
  }

  function cancelMapDrawing() {
    setMapDrawing(false);
    setDraftPoints([]);
  }

  /** Empieza (o termina) el recorrido en primera persona, parado en la zona elegida (o en la primera del nivel). */
  function alternarRecorrido() {
    if (caminando) {
      setCaminando(null);
      return;
    }
    const base = (selected && selected.tipo !== "terreno" ? selected : null) ?? nivelHabitaciones.find((h) => h.puntos.length >= 3 && h.tipo !== "terreno");
    if (!base) return;
    const p = puntoInterior(base.puntos);
    setCaminando({ x: p.x, z: p.z, nivelId: base.nivelId });
  }

  function setHerramienta(h: "puerta" | "ventana" | "regla" | null) {
    setHerramientaState(h);
    setHerrMsg(null);
    setMedicion([]);
    if (h) {
      setSplitting(false);
      setSplitFromState(null);
      setPlacing(null);
      setView("2d");
    }
  }

  function handleOpeningClick(p: Point) {
    if (herramienta !== "puerta" && herramienta !== "ventana") return;
    const res = agregarAberturaEnMapa(proyecto, selectedNivelId, p, herramienta, Math.max(0.3, 24 * touch * vp.mpp), herramienta === "puerta" ? estiloPuerta : estiloVentana);
    if (!res) {
      setHerrMsg("Haz clic sobre un muro.");
      return;
    }
    setHerrMsg(null);
    setProyecto(() => res.proyecto);
    setSelAbertura(res.seleccion);
    setSelectedId(res.seleccion.habId);
  }

  function handleMeasureClick(p: Point) {
    setMedicion((m) => (m.length >= 2 ? [p] : [...m, p]));
  }

  function aplicarPlantillaASeleccion() {
    const plantilla = PLANTILLAS.find((x) => x.id === plantillaId);
    if (!plantilla || !selected) {
      setPlantillaMsg("Elige primero la zona que quieres repartir.");
      return;
    }
    const n = plantillaN[plantilla.id] ?? plantilla.param?.def ?? 0;
    const res = aplicarPlantilla(proyecto, selected.id, plantilla, n, plantillaGirar);
    if ("error" in res) {
      setPlantillaMsg(res.error);
      return;
    }
    setPlantillaMsg(null);
    setProyecto(() => res.proyecto);
    setSelectedId(res.ids[0]);
    vp.fit();
  }

  function toggleSplit() {
    setHerramientaState(null);
    setMedicion([]);
    setSplitMsg(null);
    setSplitFromState(null);
    setPlacing(null);
    setView("2d");
    setSplitting((s) => !s);
  }

  /** Primer clic: un punto del muro del cuarto seleccionado. Segundo clic: hacia dónde cortar (el corte llega al muro de enfrente). */
  function handleSplitClick(p: Point) {
    if (!selected) return;
    if (!splitFrom) {
      const inicio = puntoEnBorde(selected.puntos, p, Math.max(0.3, 24 * touch * vp.mpp));
      if (!inicio) {
        setSplitMsg("Haz el primer clic sobre un muro del cuarto seleccionado.");
        return;
      }
      setSplitMsg(null);
      setSplitFromState({ roomId: selected.id, point: inicio });
      return;
    }
    const resultado = dividirHabitacion(proyecto, selected.id, splitFrom, p);
    if (!resultado) {
      setSplitMsg("Ese corte no cabe dentro del cuarto. Haz el segundo clic hacia el interior del cuarto.");
      return;
    }
    setProyecto(() => resultado.proyecto);
    setSelectedId(resultado.nuevaId); // la parte nueva queda seleccionada para ponerle nombre y zona enseguida
    setSplitting(false);
    setSplitFromState(null);
    setSplitMsg(null);
  }

  /** "Cortar a N m de un muro": parte el cuarto seleccionado con una línea paralela a ese muro. */
  function handleCortePorMedida() {
    if (!selected) return;
    const dist = Number(corteDist.replace(",", "."));
    const resultado = cortarPorMedida(proyecto, selected.id, Number(corteMuro), dist);
    if (!resultado) {
      setSplitMsg(`No se puede cortar a ${corteDist || "0"} m de ese muro: queda fuera del cuarto.`);
      return;
    }
    setProyecto(() => resultado.proyecto);
    setSelectedId(resultado.nuevaId);
    setCorteDist("");
    setSplitMsg(null);
  }

  function undoLastPoint() {
    setDraftPoints((pts) => pts.slice(0, -1));
  }

  /** Dónde empieza un contorno nuevo: a la derecha de lo que ya hay en el nivel (o en (1, 1) si está vacío). */
  function puntoLibre(): Point {
    const existentes = nivelHabitaciones.filter((h) => h.puntos.length >= 3).map((h) => polygonBounds(h.puntos));
    if (existentes.length === 0) return { x: 1, z: 1 };
    return { x: Math.round((Math.max(...existentes.map((b) => b.maxX)) + 1) * 100) / 100, z: Math.round(Math.min(...existentes.map((b) => b.minZ)) * 100) / 100 };
  }

  /** "Rectángulo rápido": una zona de ancho × largo de un clic, que luego se divide. */
  function crearRectangulo() {
    const ancho = Number(rectAncho.replace(",", "."));
    const largo = Number(rectLargo.replace(",", "."));
    if (!(ancho > 0.2) || !(largo > 0.2)) return;
    const nueva: Habitacion = {
      id: crypto.randomUUID(),
      nivelId: selectedNivelId,
      nombre: `Área ${proyecto.habitaciones.length + 1}`,
      puntos: rectanguloPuntos(puntoLibre(), ancho, largo),
      alturaM: DEFAULT_ALTURA_M,
      aberturas: [],
    };
    setProyecto((p) => ({ ...p, habitaciones: [...p.habitaciones, nueva] }));
    setSelectedId(nueva.id);
    setRectAncho("");
    setRectLargo("");
    vp.ensureVisible(nueva.puntos);
  }

  /** Cambia el largo de un muro de la zona seleccionada; los cuartos pegados a esa esquina se mueven con ella. */
  function cambiarLargoMuroZona(index: number, largoM: number): boolean {
    if (!selected) return false;
    const nuevos = setWallLength(selected.puntos, index, largoM);
    if (nuevos === selected.puntos) return false;
    setProyecto((pr) => {
      const antes = pr.habitaciones;
      const despues = moverVerticesLigados(antes, selected.id, nuevos);
      return { ...pr, habitaciones: despues.map((h, i) => (h === antes[i] ? h : { ...h, aberturas: clampOpeningsToWalls(h.puntos, h.aberturas) })) };
    });
    vp.ensureVisible(nuevos);
    return true;
  }

  /** Dibujar por medidas: agrega un muro de `medida` m girando `giro`° respecto al anterior. */
  function addMeasuredWall() {
    const largo = Number(medida.replace(",", "."));
    if (!(largo > 0)) return;
    const pts = appendByMeasure(draftPoints, largo, Number(giro), puntoLibre());
    setDraftPoints(pts);
    vp.ensureVisible(pts);
    setMedida("");
    medidaRef.current?.focus();
  }

  function selectNivel(id: string) {
    setCaminando(null);
    setHerramientaState(null);
    setMedicion([]);
    setMapDrawing(false);
    setSplitting(false);
    setSplitFromState(null);
    setSelectedNivelId(id);
    setSelectedId(null);
    setSelectedObjetoId(null);
    setDraftPoints([]);
    setPlacing(null);
  }

  function renameNivel(nombre: string) {
    setProyecto((p) => ({ ...p, niveles: p.niveles.map((nv) => (nv.id === selectedNivelId ? { ...nv, nombre } : nv)) }));
  }

  /** Nivel nuevo y vacío, justo arriba del actual. */
  function addNivel() {
    const nuevo = crearNivel(nombreNivelSugerido(proyecto.niveles));
    const idx = proyecto.niveles.findIndex((nv) => nv.id === selectedNivelId);
    setProyecto((p) => ({ ...p, niveles: [...p.niveles.slice(0, idx + 1), nuevo, ...p.niveles.slice(idx + 1)] }));
    selectNivel(nuevo.id);
  }

  /** Copia los cuartos (y sus muebles) del nivel actual en uno nuevo arriba — para pisos que repiten la planta de abajo. */
  function duplicateNivel() {
    const { proyecto: next, nivelNuevoId } = duplicarNivel(proyecto, selectedNivelId, { incluirObjetos: true });
    setProyecto(next);
    selectNivel(nivelNuevoId);
  }

  async function deleteNivel() {
    if (proyecto.niveles.length <= 1) return;
    if (!(await confirmDialog(`¿Eliminar "${currentNivel?.nombre}" y todo lo que contiene? No se puede deshacer.`, { danger: true }))) return;
    const nivelIdABorrar = selectedNivelId;
    setProyecto((p) => quitarNivel(p, nivelIdABorrar));
    // La selección se corrige sola en el efecto de abajo si el nivel actual desapareció.
    // construccion_fondos tampoco cascada por nivel_id (ver nota en sync.ts) — se limpia aquí.
    if (fondos[nivelIdABorrar]) {
      db.deleteConstruccionFondo(nivelIdABorrar).catch(() => {});
      setFondos((prev) => {
        const next = { ...prev };
        delete next[nivelIdABorrar];
        return next;
      });
    }
  }

  function handleFondoFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file) setPendingFondoFile(file);
  }

  async function confirmFondoUpload() {
    if (!pendingFondoFile) return;
    const widthM = Number(pendingWidthM);
    if (!(widthM > 0)) return;
    setFondoLoading(true);
    try {
      const result = await db.upsertConstruccionFondo({ proyectoId: proyecto.id, nivelId: selectedNivelId, file: pendingFondoFile, widthM });
      setFondos((prev) => ({ ...prev, [selectedNivelId]: result }));
      setPendingFondoFile(null);
    } catch (err) {
      window.alert(err instanceof Error ? err.message : String(err));
    } finally {
      setFondoLoading(false);
    }
  }

  async function commitFondoWidth(newWidthM: number) {
    if (!fondo || !(newWidthM > 0) || newWidthM === fondo.widthM) return;
    const heightM = fondo.heightM * (newWidthM / fondo.widthM);
    setFondos((prev) => ({ ...prev, [selectedNivelId]: { ...fondo, widthM: newWidthM, heightM } }));
    try {
      await db.updateConstruccionFondo(selectedNivelId, { widthM: newWidthM, heightM });
    } catch (err) {
      window.alert(err instanceof Error ? err.message : String(err));
    }
  }

  function handleOpacidadChange(opacidad: number) {
    if (!fondo) return;
    setFondos((prev) => ({ ...prev, [selectedNivelId]: { ...fondo, opacidad } }));
    if (fondoOpacityTimer.current) clearTimeout(fondoOpacityTimer.current);
    fondoOpacityTimer.current = setTimeout(() => {
      db.updateConstruccionFondo(selectedNivelId, { opacidad }).catch(() => {});
    }, 400);
  }

  async function handleFondoRemove() {
    if (!(await confirmDialog("¿Quitar el plano de fondo de este nivel?", { danger: true }))) return;
    try {
      await db.deleteConstruccionFondo(selectedNivelId);
      setFondos((prev) => {
        const next = { ...prev };
        delete next[selectedNivelId];
        return next;
      });
      setFondoMoving(false);
    } catch (err) {
      window.alert(err instanceof Error ? err.message : String(err));
    }
  }

  function fileToBase64(file: File): Promise<{ base64: string; mediaType: string }> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(reader.error);
      reader.onload = () => {
        const dataUrl = String(reader.result);
        const comma = dataUrl.indexOf(",");
        resolve({ base64: dataUrl.slice(comma + 1), mediaType: dataUrl.slice(5, dataUrl.indexOf(";")) });
      };
      reader.readAsDataURL(file);
    });
  }

  /** Arma el polígono de un cuarto desde su secuencia de muros (igual que "Dibujar por medidas" a mano). */
  function habitacionDesdeMuros(
    sketch: { nombre: string; tipo: TipoHabitacion; muros: { largoM: number; giroDeg: number; confirmado: boolean }[] },
    nivelId: string,
    start: Point,
  ): Habitacion {
    let puntos: Point[] = [];
    for (const m of sketch.muros) puntos = appendByMeasure(puntos, m.largoM, m.giroDeg, start);
    const sinConfirmar = sketch.muros.some((m) => !m.confirmado);
    return {
      id: crypto.randomUUID(),
      nivelId,
      nombre: sinConfirmar ? `${sketch.nombre} (revisar medidas)` : sketch.nombre,
      tipo: ZONAS.some((z) => z.id === sketch.tipo) ? sketch.tipo : undefined,
      puntos,
      alturaM: DEFAULT_ALTURA_M,
      aberturas: [],
    };
  }

  async function handleSketchFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setSketchError(null);
    setSketchLoading(true);
    try {
      const comprimido = await compressImageFile(file);
      const { base64, mediaType } = await fileToBase64(comprimido);
      const res = await db.requestSketchToPlan({ imageBase64: base64, mediaType });
      if (res.configured === false) {
        setSketchError("La lectura de croquis con IA aún no está activada: falta la variable ANTHROPIC_API_KEY en Vercel.");
        return;
      }
      const detectadas = (res.habitaciones ?? []) as { nombre: string; tipo: TipoHabitacion; muros: { largoM: number; giroDeg: number; confirmado: boolean }[] }[];
      if (detectadas.length === 0) {
        setSketchError("No se distinguió ningún cuarto en la imagen. Prueba con una foto más clara o de más cerca.");
        return;
      }
      // Se acomodan en fila, a la derecha de lo que ya haya en el nivel, para no encimarse con nada —
      // el asesor las arrastra después a su posición real (el imán ya ayuda a pegarlas entre sí).
      const existentes = proyecto.habitaciones.filter((h) => h.nivelId === selectedNivelId && h.puntos.length >= 3).map((h) => polygonBounds(h.puntos));
      let cursorX = existentes.length > 0 ? Math.max(...existentes.map((b) => b.maxX)) + 1 : 1;
      const nuevas: Habitacion[] = [];
      for (const sketch of detectadas) {
        const hab = habitacionDesdeMuros(sketch, selectedNivelId, { x: cursorX, z: 1 });
        nuevas.push(hab);
        cursorX = polygonBounds(hab.puntos).maxX + 1;
      }
      setProyecto((p) => ({ ...p, habitaciones: [...p.habitaciones, ...nuevas] }));
      setMode("mapa");
      setSelectedId(nuevas[0].id);
      if (res.usage?.costUsd > 0) setSketchCostUsd(res.usage.costUsd);
    } catch (err) {
      const code = (err as { code?: string; limit?: number })?.code;
      if (code === "limit") setSketchError(`Ya se alcanzó el tope de consultas de hoy (${(err as { limit?: number }).limit ?? "?"} por día).`);
      else if (code === "no_table") setSketchError("Falta crear la tabla construccion_sketch_usage en Supabase (corre el bloque «Construcción · croquis a borrador con IA» de supabase/schema.sql).");
      else if (code === "no_function") setSketchError("La lectura de croquis no está disponible en este entorno (solo existe en el sitio publicado en Vercel).");
      else setSketchError(err instanceof Error ? err.message : String(err));
    } finally {
      setSketchLoading(false);
    }
  }

  async function deleteRoom(id: string) {
    if (!(await confirmDialog("¿Eliminar esta habitación (y los objetos que tiene dentro)? No se puede deshacer.", { danger: true }))) return;
    setProyecto((p) => ({
      ...p,
      habitaciones: p.habitaciones.filter((h) => h.id !== id),
      objetos: p.objetos.filter((o) => o.habitacionId !== id),
    }));
    if (selectedId === id) setSelectedId(null);
    // construccion_fotos no cascada por habitacion_id (ver nota en sync.ts) — se limpia aquí.
    db.deleteConstruccionFotosDeHabitacion(id).catch(() => {});
  }

  function handleWallClick(segmentIndex: number, offsetM: number) {
    if (!selected) return;
    const seg = wallSegmentsFromPolygon(selected.puntos)[segmentIndex];
    if (!seg) return;
    const medidas = parcheDeEstilo("puerta", estiloPuerta);
    const ancho = Math.min(medidas.anchoM, Math.max(0.4, seg.length - 0.2));
    const offset = Math.min(Math.max(offsetM, ancho / 2), Math.max(seg.length - ancho / 2, ancho / 2));
    const nueva: Abertura = {
      id: crypto.randomUUID(),
      segmentIndex,
      tipo: "puerta",
      offsetM: offset,
      ...medidas,
      anchoM: ancho,
    };
    updateSelected((h) => ({ ...h, aberturas: [...h.aberturas, nueva] }));
  }

  function updateAbertura(id: string, patch: Partial<Abertura>) {
    updateSelected((h) => ({
      ...h,
      aberturas: h.aberturas.map((a) => (a.id === id ? { ...a, ...patch } : a)),
    }));
  }

  function setAberturaTipo(id: string, tipo: TipoAbertura) {
    updateAbertura(id, { tipo, ...parcheDeEstilo(tipo) });
  }

  function deleteAbertura(id: string) {
    updateSelected((h) => ({ ...h, aberturas: h.aberturas.filter((a) => a.id !== id) }));
  }

  // El lote (terreno) no suma a lo construido.
  const construidasNivel = nivelHabitaciones.filter((h) => h.tipo !== "terreno");
  const areaM2 = isMap
    ? construidasNivel.reduce((sum, h) => sum + polygonArea(h.puntos), 0)
    : selected
      ? polygonArea(selected.puntos)
      : 0;
  const perimetroM = isMap
    ? construidasNivel.reduce((sum, h) => sum + polygonPerimeter(h.puntos), 0)
    : selected
      ? polygonPerimeter(selected.puntos)
      : 0;
  const puedeExportar = isMap ? nivelHabitaciones.length > 0 : !!selected;

  async function handleExport(kind: "png" | "pdf" | "dxf") {
    if (!puedeExportar) return;
    const nombre = isMap ? `${proyecto.nombre} - ${currentNivel?.nombre ?? "plano"}` : (selected as Habitacion).nombre;
    if (kind === "dxf") {
      downloadDxf(habitacionesVista, nombre);
      return;
    }
    if (!svgRef.current) return;
    const meta = { nombre, areaM2, perimetroM };
    if (kind === "png") await exportPlanAsPng(svgRef.current, meta, contentBox);
    else await exportPlanAsPdf(svgRef.current, meta, contentBox);
  }

  const placingDef = placing ? objetoDef(placing) : undefined;

  return (
    <div className="construccion-editor">
      <button type="button" className="btn btn-outline btn-sm construccion-editor__panel-toggle" aria-expanded={panelAbierto} onClick={() => setPanelAbierto((v) => !v)}>
        {panelAbierto ? "Ocultar herramientas ▴" : "Herramientas y zonas ▾"}
      </button>
      <aside className={`construccion-editor__sidebar${panelAbierto ? " construccion-editor__sidebar--open" : ""}`}>
        <div className="construccion-niveles">
          <label className="construccion-niveles__field">
            Nivel
            <select value={selectedNivelId} onChange={(e) => selectNivel(e.target.value)}>
              {proyecto.niveles.map((nv) => (
                <option key={nv.id} value={nv.id}>
                  {nv.nombre}
                </option>
              ))}
            </select>
          </label>
          <input
            value={currentNivel?.nombre ?? ""}
            onChange={(e) => renameNivel(e.target.value)}
            className="construccion-niveles__name-input"
            aria-label="Nombre del nivel"
          />
          <div className="construccion-niveles__actions">
            <button type="button" onClick={addNivel} className="btn btn-outline btn-sm" title="Nivel vacío arriba de este">
              + Nivel
            </button>
            <button type="button" onClick={duplicateNivel} className="btn btn-outline btn-sm" title="Copia los cuartos de este nivel en uno nuevo">
              Duplicar
            </button>
            {proyecto.niveles.length > 1 && (
              <button type="button" onClick={deleteNivel} className="construccion-editor__abertura-delete">
                eliminar nivel
              </button>
            )}
          </div>
        </div>
        <div className="construccion-editor__view-toggle construccion-editor__mode-toggle">
          <button
            onClick={() => {
              setMode("cuarto");
              setHerramientaState(null);
              setMedicion([]);
              setMapDrawing(false);
              setSplitting(false);
              setSplitFromState(null);
              setDraftPoints([]);
              setPlacing(null);
              if (!selectedId && proyecto.habitaciones.length > 0) setSelectedId(proyecto.habitaciones[0].id);
            }}
            className={`construccion-editor__view-btn${!isMap ? " construccion-editor__view-btn--active" : ""}`}
          >
            Muebles y aberturas
          </button>
          <button
            onClick={() => {
              setMode("mapa");
              setMapDrawing(false);
              setDraftPoints([]);
              setPlacing(null);
            }}
            className={`construccion-editor__view-btn${isMap ? " construccion-editor__view-btn--active" : ""}`}
          >
            Plano completo
          </button>
        </div>

        {isMap && (
          <div className="construccion-areas">
            <div className="construccion-areas__row">
              <button
                type="button"
                className={`btn btn-sm ${mapDrawing ? "btn-primary" : "btn-outline"}`}
                onClick={mapDrawing ? cancelMapDrawing : startMapDrawing}
                title="Traza el área completa (por ejemplo la huella de la casa) para después dividirla en cuartos"
              >
                {mapDrawing ? "Cancelar contorno" : "Dibujar contorno"}
              </button>
              <button
                type="button"
                className={`btn btn-sm ${splitRoom ? "btn-primary" : "btn-outline"}`}
                onClick={toggleSplit}
                disabled={!selected || mapDrawing}
                title="Parte el cuarto seleccionado en dos con una línea recta"
              >
                {splitRoom ? "Cancelar corte" : "Dividir cuarto"}
              </button>
            </div>
            {!mapDrawing && (
              <div className="construccion-areas__row">
                {(["puerta", "ventana", "regla"] as const).map((h) => (
                  <button
                    key={h}
                    type="button"
                    className={`btn btn-sm ${herramienta === h ? "btn-primary" : "btn-outline"}`}
                    onClick={() => setHerramienta(herramienta === h ? null : h)}
                    title={h === "regla" ? "Mide la distancia entre dos puntos del plano (se pega a las esquinas)" : `Un clic sobre cualquier muro pone ${h === "puerta" ? "una puerta" : "una ventana"}; si el muro es compartido, queda de los dos lados`}
                  >
                    {h === "puerta" ? "Puerta" : h === "ventana" ? "Ventana" : "Regla"}
                  </button>
                ))}
                <button
                  type="button"
                  className={`btn btn-sm ${mostrarMedidas ? "btn-primary" : "btn-outline"}`}
                  onClick={() => setMostrarMedidas((m) => !m)}
                  title="Escribe la medida de cada muro sobre el plano (también sale en PNG y PDF)"
                >
                  Medidas
                </button>
              </div>
            )}
            {herramienta === "regla" && (
              <p className="construccion-panel__hint">
                {medicion.length === 1 ? "Haz clic en el segundo punto." : medicion.length === 2 ? "Otro clic empieza una medición nueva. Esc termina." : "Haz clic en el primer punto (se pega a las esquinas). Esc termina."}
              </p>
            )}
            {(herramienta === "puerta" || herramienta === "ventana") && (
              <select
                value={herramienta === "puerta" ? estiloPuerta : estiloVentana}
                onChange={(e) => (herramienta === "puerta" ? setEstiloPuerta(e.target.value) : setEstiloVentana(e.target.value))}
                className="construccion-editor__abertura-select"
                aria-label={`Estilo de ${herramienta}`}
              >
                {estilosDe(herramienta).map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.nombre}
                  </option>
                ))}
              </select>
            )}
            {(herramienta === "puerta" || herramienta === "ventana") && (
              <p className={herrMsg ? "construccion__error" : "construccion-panel__hint"}>
                {herrMsg ?? `Haz clic sobre un muro para poner ${herramienta === "puerta" ? "una puerta" : "una ventana"}; toca una ya puesta para editarla. Esc termina.`}
              </p>
            )}
            {!mapDrawing && (
              <details className="construccion-plantillas">
                <summary>Plantillas de distribución</summary>
                {(() => {
                  const plantilla = PLANTILLAS.find((x) => x.id === plantillaId) ?? PLANTILLAS[0];
                  return (
                    <div className="construccion-plantillas__body">
                      <select value={plantilla.id} onChange={(e) => setPlantillaId(e.target.value)} className="construccion-editor__abertura-select" aria-label="Plantilla">
                        {PLANTILLAS.map((x) => (
                          <option key={x.id} value={x.id}>
                            {x.nombre}
                          </option>
                        ))}
                      </select>
                      <p className="construccion-panel__hint">{plantilla.descripcion}</p>
                      {plantilla.param && (
                        <label className="construccion-editor__abertura-label">
                          {plantilla.param.etiqueta}
                          <input
                            type="number"
                            min={plantilla.param.min}
                            max={plantilla.param.max}
                            step={1}
                            value={plantillaN[plantilla.id] ?? plantilla.param.def}
                            onChange={(e) => setPlantillaN((m) => ({ ...m, [plantilla.id]: Math.min(plantilla.param!.max, Math.max(plantilla.param!.min, Math.round(Number(e.target.value)) || plantilla.param!.def)) }))}
                            className="construccion-editor__abertura-input"
                          />
                        </label>
                      )}
                      <label className="construccion-editor__checkbox">
                        <input type="checkbox" checked={plantillaGirar} onChange={(e) => setPlantillaGirar(e.target.checked)} />
                        Girar 90°
                      </label>
                      <button type="button" className="btn btn-outline btn-sm" onClick={aplicarPlantillaASeleccion} disabled={!selected}>
                        {selected ? `Aplicar a «${selected.nombre}»` : "Elige una zona"}
                      </button>
                      {plantillaMsg && <p className="construccion__error">{plantillaMsg}</p>}
                      <p className="construccion-panel__hint">Reemplaza la zona elegida (debe ser un rectángulo). Después ajustas arrastrando las divisorias.</p>
                    </div>
                  );
                })()}
              </details>
            )}
            {!mapDrawing && (
              <form
                className="construccion-areas__row construccion-areas__medida"
                onSubmit={(e) => {
                  e.preventDefault();
                  crearRectangulo();
                }}
              >
                <span>Rectángulo</span>
                <input type="number" inputMode="decimal" step={0.05} min={0.3} value={rectAncho} onChange={(e) => setRectAncho(e.target.value)} placeholder="10" className="construccion-editor__abertura-input" aria-label="Ancho en metros" />
                <span>×</span>
                <input type="number" inputMode="decimal" step={0.05} min={0.3} value={rectLargo} onChange={(e) => setRectLargo(e.target.value)} placeholder="6" className="construccion-editor__abertura-input" aria-label="Largo en metros" />
                <span>m</span>
                <button type="submit" className="btn btn-outline btn-sm" disabled={!(Number(rectAncho.replace(",", ".")) > 0.2 && Number(rectLargo.replace(",", ".")) > 0.2)}>
                  Crear
                </button>
              </form>
            )}
            {selected && !mapDrawing && selected.nivelId === selectedNivelId && (
              <form
                className="construccion-areas__row construccion-areas__medida"
                onSubmit={(e) => {
                  e.preventDefault();
                  handleCortePorMedida();
                }}
              >
                <span>Cortar a</span>
                <input
                  type="number"
                  inputMode="decimal"
                  step={0.05}
                  min={0.1}
                  value={corteDist}
                  onChange={(e) => setCorteDist(e.target.value)}
                  placeholder="3.50"
                  className="construccion-editor__abertura-input"
                  aria-label="Distancia del corte en metros"
                />
                <span>m del</span>
                <select value={corteMuro} onChange={(e) => setCorteMuro(e.target.value)} className="construccion-editor__abertura-select" aria-label="Muro de referencia">
                  {wallSegmentsFromPolygon(selected.puntos).map((w, i) => (
                    <option key={i} value={i}>
                      muro {i + 1} ({w.length.toFixed(2)} m)
                    </option>
                  ))}
                </select>
                <button type="submit" className="btn btn-outline btn-sm" disabled={!(Number(corteDist.replace(",", ".")) > 0)}>
                  Cortar
                </button>
              </form>
            )}
            {splitMsg && !splitRoom && <p className="construccion__error">{splitMsg}</p>}
            {mapDrawing && (
              <p className="construccion-panel__hint">Clic en cada esquina del área (o teclea el largo de cada muro arriba). Se cierra tocando el primer punto, en verde.</p>
            )}
            {splitRoom && (
              <p className={splitMsg ? "construccion__error" : "construccion-panel__hint"}>
                {splitMsg ??
                  (splitFrom
                    ? "Ahora haz clic hacia dónde cortar: la línea llega sola hasta el muro de enfrente (Esc cancela)."
                    : `Haz clic sobre un muro de «${splitRoom.nombre}» donde empieza el corte.`)}
              </p>
            )}
            {!mapDrawing && !splitRoom && (
              <p className="construccion-panel__hint">
                {nivelHabitaciones.length === 0
                  ? "Dibuja el contorno de la casa y luego divídelo en cuartos."
                  : selected
                    ? "«Dividir cuarto» parte el cuarto seleccionado en dos."
                    : "Selecciona un cuarto de la lista para dividirlo."}
              </p>
            )}
          </div>
        )}

        {isMap && (
          <div className="construccion-fondo">
            {!fondo ? (
              <label className="btn btn-outline btn-sm construccion-fondo__upload" style={{ cursor: "pointer" }}>
                <input type="file" accept="image/*" hidden onChange={handleFondoFileSelect} />
                Subir plano de fondo
              </label>
            ) : (
              <>
                <div className="construccion-fondo__row">
                  <label className="construccion-fondo__field">
                    Ancho real (m)
                    <input
                      key={`${fondo.nivelId}-${fondo.widthM}`}
                      type="number"
                      min="0.1"
                      step="0.1"
                      defaultValue={fondo.widthM}
                      onBlur={(e) => commitFondoWidth(Number(e.target.value) || fondo.widthM)}
                    />
                  </label>
                  <label className="construccion-fondo__field">
                    Opacidad
                    <input
                      type="range"
                      min="0.1"
                      max="1"
                      step="0.05"
                      value={fondo.opacidad}
                      onChange={(e) => handleOpacidadChange(Number(e.target.value))}
                    />
                  </label>
                </div>
                <div className="construccion-fondo__row">
                  <button
                    type="button"
                    className={`btn btn-sm ${fondoMoving ? "btn-primary" : "btn-outline"}`}
                    onClick={() => setFondoMoving((m) => !m)}
                  >
                    {fondoMoving ? "Dejar de mover" : "Mover"}
                  </button>
                  <button type="button" className="construccion-editor__abertura-delete" onClick={handleFondoRemove}>
                    quitar fondo
                  </button>
                </div>
              </>
            )}

            {pendingFondoFile && (
              <div className="construccion-fondo__pending">
                <label className="construccion-fondo__field">
                  ¿Cuántos metros mide de ancho esta imagen completa?
                  <input
                    type="number"
                    min="0.1"
                    step="0.1"
                    value={pendingWidthM}
                    onChange={(e) => setPendingWidthM(e.target.value)}
                    autoFocus
                  />
                </label>
                <div className="construccion-fondo__row">
                  <button type="button" className="btn btn-primary btn-sm" onClick={confirmFondoUpload} disabled={fondoLoading || !(Number(pendingWidthM) > 0)}>
                    {fondoLoading ? <span className="spinner" /> : null}
                    Calcar aquí
                  </button>
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => setPendingFondoFile(null)} disabled={fondoLoading}>
                    Cancelar
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {isMap && (
          <>
            <label className="btn btn-outline construccion-editor__new-btn" style={{ cursor: sketchLoading ? "wait" : "pointer" }}>
              <input type="file" accept="image/*" hidden disabled={sketchLoading} onChange={handleSketchFileSelect} />
              {sketchLoading ? <span className="spinner" /> : null}
              Calcar un croquis (IA)
            </label>
            {sketchError && <p className="construccion__error">{sketchError}</p>}
            {sketchCostUsd !== null && !sketchError && (
              <p className="construccion-panel__hint">Costo aprox. de la última lectura: ${sketchCostUsd.toFixed(2)} USD</p>
            )}
          </>
        )}
        <ul className="construccion-editor__rooms">
          {nivelHabitaciones.map((h) => (
            <li key={h.id}>
              <button
                onClick={() => {
                  setSelectedId(h.id);
                  setSelectedObjetoId(null);
                  setDraftPoints([]);
                  if (h.tipo && h.tipo !== "otro") setCategoria(h.tipo);
                }}
                className={`construccion-editor__room${h.id === selectedId ? " construccion-editor__room--active" : ""}`}
              >
                <span className="construccion-editor__room-name">
                  <span className="construccion-editor__room-dot" style={{ background: zonaDe(h.tipo).color }} />
                  {h.nombre}
                </span>
                <span
                  role="button"
                  tabIndex={0}
                  onClick={(e) => {
                    e.stopPropagation();
                    deleteRoom(h.id);
                  }}
                  className="construccion-editor__room-delete"
                  aria-label={`Eliminar ${h.nombre}`}
                >
                  ×
                </span>
              </button>
            </li>
          ))}
        </ul>
        {!drawing && (
          <ObjetosPalette categoria={categoria} onCategoria={setCategoria} placing={placing} onPick={pickObjeto} onKit={addKit} />
        )}
      </aside>

      <main className="construccion-editor__main">
        <div className="construccion-editor__topbar">
          {drawing ? (
            <div className="construccion-editor__topbar-left">
              <span className="construccion-editor__hint-text">
                Clic para poner puntos (se alinean solos) o teclea el largo de cada muro
                {draftPoints.length > 0 ? ` · ${draftPoints.length} punto(s)` : ""}
                {draftPoints.length >= 3 ? ` · ${polygonArea(draftPoints).toFixed(2)} m²` : ""}
              </span>
              <form
                className="construccion-editor__measure"
                onSubmit={(e) => {
                  e.preventDefault();
                  addMeasuredWall();
                }}
              >
                <label className="construccion-editor__abertura-label">
                  Medir muro
                  <input
                    ref={medidaRef}
                    type="number"
                    inputMode="decimal"
                    step={0.01}
                    min={0.1}
                    value={medida}
                    onChange={(e) => setMedida(e.target.value)}
                    placeholder="4.20"
                    className="construccion-editor__abertura-input"
                  />
                  m
                </label>
                {draftPoints.length >= 2 && (
                  <label className="construccion-editor__abertura-label">
                    Giro
                    <select value={giro} onChange={(e) => setGiro(e.target.value)} className="construccion-editor__abertura-select">
                      {GIROS.map((g) => (
                        <option key={g.value} value={g.value}>
                          {g.label}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <button type="submit" className="btn btn-outline btn-sm" disabled={!(Number(medida.replace(",", ".")) > 0)}>
                  Agregar muro
                </button>
              </form>
              {draftPoints.length > 0 && (
                <button onClick={undoLastPoint} className="btn btn-outline btn-sm">
                  Deshacer punto
                </button>
              )}
              {mapDrawing && (
                <button onClick={cancelMapDrawing} className="btn btn-outline btn-sm">
                  Cancelar
                </button>
              )}
              {draftPoints.length >= 3 && (
                <button onClick={closeDraftRoom} className="construccion-editor__confirm-btn">
                  Cerrar área
                  {closingGap(draftPoints) > 0.005 ? ` (último muro: ${closingGap(draftPoints).toFixed(2)} m)` : ""}
                </button>
              )}
            </div>
          ) : (
            <div className="construccion-editor__topbar-left">
              {selected ? (
                <>
                  <input
                    value={selected.nombre}
                    onChange={(e) => updateSelected((h) => ({ ...h, nombre: e.target.value }))}
                    className="construccion-editor__name-input"
                  />
                  <label className="construccion-editor__altura-field">
                    Zona
                    <select
                      value={selected.tipo ?? "otro"}
                      onChange={(e) => {
                        const tipo = e.target.value as TipoHabitacion;
                        updateSelected((h) => ({ ...h, tipo }));
                        if (tipo !== "otro") setCategoria(tipo);
                      }}
                      className="construccion-editor__abertura-select"
                    >
                      {ZONAS.map((z) => (
                        <option key={z.id} value={z.id}>
                          {z.nombre}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="construccion-editor__altura-field">
                    Altura (m)
                    <input
                      type="number"
                      step={0.1}
                      min={2}
                      value={selected.alturaM}
                      onChange={(e) => updateSelected((h) => ({ ...h, alturaM: Number(e.target.value) || DEFAULT_ALTURA_M }))}
                      className="construccion-editor__altura-input"
                    />
                  </label>
                </>
              ) : (
                <span className="construccion-editor__hint-text">
                  {isMap
                    ? "Arrastra una divisoria (asa azul) para repartir el área, o una zona para moverla. Los muebles se acomodan en «Muebles y aberturas»."
                    : "Elige una zona de la lista."}
                </span>
              )}
              <div className="construccion-editor__view-toggle">
                <button
                  onClick={() => {
                    setView("2d");
                    setCaminando(null);
                  }}
                  className={`construccion-editor__view-btn${view === "2d" ? " construccion-editor__view-btn--active" : ""}`}
                >
                  Plano 2D
                </button>
                <button
                  onClick={() => {
                    setView("3d");
                    setPlacing(null);
                  }}
                  className={`construccion-editor__view-btn${view === "3d" ? " construccion-editor__view-btn--active" : ""}`}
                >
                  Vista 3D
                </button>
              </div>
              {view === "3d" && (
                <>
                  <label className="construccion-editor__checkbox">
                    <input type="checkbox" checked={techos} onChange={(e) => setTechos(e.target.checked)} />
                    Ver techos
                  </label>
                  <button type="button" className={`btn btn-sm ${caminando ? "btn-primary" : "btn-outline"}`} onClick={alternarRecorrido}>
                    {caminando ? "Salir del recorrido" : "Caminar"}
                  </button>
                  {caminando && <span className="construccion-editor__hint-text">WASD o flechas para moverte · arrastra para mirar · Shift corre · Esc sale</span>}
                </>
              )}
              {view === "3d" && proyecto.niveles.length > 1 && (
                <label className="construccion-editor__checkbox">
                  <input type="checkbox" checked={edificioCompleto} onChange={(e) => setEdificioCompleto(e.target.checked)} />
                  Ver todo el edificio
                </label>
              )}
              {placingDef && (
                <span className="construccion-editor__placing">
                  Colocando: <strong>{placingDef.nombre}</strong> — clic en el plano
                  <button onClick={() => setPlacing(null)} className="btn btn-outline btn-sm">
                    Listo
                  </button>
                </span>
              )}
            </div>
          )}

          {puedeExportar && !drawing && (
            <div className="construccion-editor__topbar-right">
              <button onClick={() => handleExport("png")} className="btn btn-outline btn-sm" disabled={view === "3d"}>
                Exportar PNG
              </button>
              <button onClick={() => handleExport("pdf")} className="btn btn-outline btn-sm" disabled={view === "3d"}>
                Exportar PDF
              </button>
              <button onClick={() => handleExport("dxf")} className="btn btn-outline btn-sm">
                Exportar DXF
              </button>
              <PublicarPlano
                disabled={view === "3d"}
                obtenerPng={async () => {
                  if (!svgRef.current) throw new Error("El plano no está a la vista.");
                  return planAsPngBlob(svgRef.current, contentBox);
                }}
              />
            </div>
          )}
        </div>

        <div className="construccion-editor__canvas construccion-plan-wrap" ref={vp.wrapRef}>
          {view === "3d" && !drawing ? (
            <Suspense fallback={<div className="construccion-3d-empty">Cargando visor 3D…</div>}>
              <RoomPreview
                habitaciones={edificio3D ? proyecto.habitaciones : habitacionesVista}
                objetos={edificio3D ? proyecto.objetos : objetosVista}
                elevacionPorNivel={edificio3D ? elevacionPorNivel : undefined}
                conexiones={conexiones}
                techos={techos}
                caminar={caminando}
              />
            </Suspense>
          ) : !isMap && !selected ? (
            <div className="construccion-3d-empty">
              {nivelHabitaciones.length === 0
                ? "Primero dibuja el área en «Plano completo» y divídela en zonas; aquí se amueblan y se les ponen puertas y ventanas."
                : "Elige una zona de la lista para ponerle muebles, puertas y ventanas."}
            </div>
          ) : isMap ? (
            <PlanMap2D
              ref={svgRef}
              vp={vp}
              habitaciones={nivelHabitaciones}
              objetos={nivelObjetos}
              selectedId={selectedId}
              selectedObjetoId={selectedObjetoId}
              drag={drag}
              placing={!!placing}
              onPlace={handlePlace}
              onSelectRoom={setSelectedId}
              onSelectObjeto={setSelectedObjetoId}
              fondo={fondo}
              fondoDraggable={fondoMoving}
              tool={mapTool}
              draftPoints={draftPoints}
              onDrawClick={handleCanvasClick}
              splitRoom={splitRoom}
              splitFrom={splitFrom}
              onSplitClick={handleSplitClick}
              openingTipo={herramienta === "ventana" ? "ventana" : "puerta"}
              onOpeningClick={handleOpeningClick}
              medicion={medicion}
              onMeasureClick={handleMeasureClick}
              fantasmas={fantasmas}
              mostrarMedidas={mostrarMedidas}
              pasoImán={iman === "auto" ? null : iman}
              rises={rises}
              selectedAbertura={selAbertura}
              selectedWall={selWall}
              onSelectWall={(w) => {
                setSelWall(w);
                if (w) setPanelTab("muros");
              }}
              onSelectAbertura={(habId, id) => {
                setSelAbertura({ habId, id });
                setSelectedObjetoId(null);
              }}
            />
          ) : (
            <PlanCanvas2D
              ref={svgRef}
              vp={vp}
              highlightWall={null}
              rises={rises}
              draftPoints={draftPoints}
              habitacion={selected}
              onCanvasClick={handleCanvasClick}
              onWallClick={handleWallClick}
              objetos={objetosDeSelected}
              selectedObjetoId={selectedObjetoId}
              drag={drag}
              placing={!!placing}
              onPlace={handlePlace}
              onObjetoSelect={setSelectedObjetoId}
            />
          )}
          {!(view === "3d" && !drawing) && (
            <div className="construccion-zoom" role="group" aria-label="Zoom del plano" title="Rueda del mouse o pellizco para acercar · arrastra el fondo para mover">
              <button type="button" onClick={vp.zoomOut} aria-label="Alejar">
                −
              </button>
              <button type="button" onClick={vp.zoomIn} aria-label="Acercar">
                +
              </button>
              <button type="button" onClick={vp.fit}>
                Ajustar
              </button>
              {isMap ? (
                <label className="construccion-zoom__scale" title="Al mover cuartos, redimensionarlos o arrastrar divisorias, todo cae sobre líneas de esta cuadrícula">
                  Imán{" "}
                  <select value={String(iman)} onChange={(e) => setIman(e.target.value === "auto" ? "auto" : Number(e.target.value))} aria-label="Imán a la cuadrícula">
                    <option value="auto">Cuadrícula ({gridStep(vp.visible.maxX - vp.visible.minX)} m)</option>
                    <option value="1">1 m</option>
                    <option value="0.5">50 cm</option>
                    <option value="0.25">25 cm</option>
                    <option value="0.1">10 cm</option>
                    <option value="0.05">5 cm</option>
                  </select>
                </label>
              ) : (
                <span className="construccion-zoom__scale">Cuadrícula {gridStep(vp.visible.maxX - vp.visible.minX)} m</span>
              )}
            </div>
          )}
        </div>

        {drawing && isMap && (
          <MurosTabla
            titulo="Muros del contorno"
            muros={murosDeContorno(draftPoints)}
            onLargo={(i, v) => {
              const pts = setLargoContorno(draftPoints, i, v);
              setDraftPoints(pts);
              vp.ensureVisible(pts);
              return true;
            }}
            onGiro={(i, v) => {
              const pts = setGiroContorno(draftPoints, i, v);
              setDraftPoints(pts);
              vp.ensureVisible(pts);
              return true;
            }}
            cierreM={closingGap(draftPoints)}
            hint={draftPoints.length === 0 ? "Teclea el largo del primer muro arriba (Medir muro) y Enter; cada muro nuevo aparece aquí y en el plano. Cambia cualquier largo o giro de la tabla y el plano se corrige." : "Edita el largo o el giro de cualquier muro; lo que sigue se mueve con él. «Cerrar área» cierra la figura."}
          />
        )}

        {!drawing && isMap && nivelHabitaciones.length > 0 && (
          <div className="construccion-zonas__tabs">
            <button type="button" className={`construccion-zonas__tab${panelTab === "zonas" ? " construccion-zonas__tab--active" : ""}`} onClick={() => setPanelTab("zonas")}>
              Zonas
            </button>
            <button
              type="button"
              className={`construccion-zonas__tab${panelTab === "muros" ? " construccion-zonas__tab--active" : ""}`}
              onClick={() => setPanelTab("muros")}
              disabled={!selected || selected.nivelId !== selectedNivelId}
            >
              Muros de la zona{selected ? ` «${selected.nombre}»` : ""}
            </button>
          </div>
        )}

        {!drawing && isMap && panelTab === "muros" && selected && selected.nivelId === selectedNivelId && (
          <MurosTabla
            titulo={`Medidas de los muros de «${selected.nombre}»`}
            muros={wallSegmentsFromPolygon(selected.puntos).map((w) => ({ largoM: Math.round(w.length * 100) / 100, giroDeg: null }))}
            activo={selWall?.index ?? null}
            onLargo={cambiarLargoMuroZona}
            hint="Al cambiar un largo, las zonas pegadas a esa esquina se mueven con ella y los ángulos rectos se conservan."
          />
        )}

        {!drawing && isMap && panelTab === "zonas" && (
          <ZonasPanel
            habitaciones={nivelHabitaciones}
            selectedId={selectedId}
            onSelect={setSelectedId}
            onRename={(id, nombre) => setProyecto((pr) => ({ ...pr, habitaciones: pr.habitaciones.map((h) => (h.id === id ? { ...h, nombre } : h)) }))}
            onAcabado={(id, parte, valor) =>
              setProyecto((pr) => ({
                ...pr,
                habitaciones: pr.habitaciones.map((h) => {
                  if (h.id !== id) return h;
                  const acabados = { ...h.acabados };
                  if (valor) acabados[parte] = valor;
                  else delete acabados[parte];
                  return { ...h, acabados: Object.keys(acabados).length ? acabados : undefined };
                }),
              }))
            }
            onTipo={(id, tipo) => {
              setProyecto((pr) => ({
                ...pr,
                habitaciones: pr.habitaciones.map((h) => (h.id === id ? { ...h, tipo, nombre: tipo === "terreno" && /^(Área|Habitación) \d+$/.test(h.nombre) ? "Terreno" : h.nombre } : h)),
              }));
              if (tipo !== "otro") setCategoria(tipo);
            }}
            onMedida={(id, eje, valor) => {
              const habitaciones = cambiarMedidaZona(proyecto.habitaciones, id, eje, valor);
              if (!habitaciones) return false;
              setProyecto((pr) => ({ ...pr, habitaciones }));
              return true;
            }}
          />
        )}

        {!drawing && (
          <div className="construccion-editor__footer">
            <div className="construccion-editor__metrics">
              {isMap ? "Total" : "Área"}: <strong>{areaM2.toFixed(2)} m²</strong> · Perímetro:{" "}
              <strong>{perimetroM.toFixed(2)} m</strong>
              {isMap && (
                <>
                  {" "}
                  · {construidasNivel.length} habitación(es) · {nivelObjetos.length} objeto(s)
                </>
              )}
              {!isMap && roomStats && (
                <>
                  {" "}
                  · Volumen: <strong>{roomStats.volumenM3.toFixed(2)} m³</strong> · Zócalo:{" "}
                  <strong>{roomStats.zocaloM.toFixed(2)} m</strong> · Puertas: <strong>{roomStats.puertas}</strong> · Ventanas:{" "}
                  <strong>{roomStats.ventanas}</strong>
                </>
              )}
            </div>
            {abSel && selAbertura && isMap && !selectedObjeto && (
              <div className="construccion-editor__aberturas">
                <p className="construccion-editor__aberturas-hint">
                  {abSel.tipo === "puerta" ? "Puerta" : "Ventana"} seleccionada — los cambios se aplican también del otro lado si el muro es compartido
                </p>
                <div className="construccion-editor__abertura-row">
                  <select
                    value={abSel.tipo}
                    onChange={(e) => {
                      const tipo = e.target.value as TipoAbertura;
                      setProyecto((pr) => actualizarAberturaEnMapa(pr, selAbertura.habId, selAbertura.id, { tipo, ...parcheDeEstilo(tipo) }));
                    }}
                    className="construccion-editor__abertura-select"
                  >
                    <option value="puerta">Puerta</option>
                    <option value="ventana">Ventana</option>
                  </select>
                  <select
                    value={estiloDe(abSel)}
                    onChange={(e) => setProyecto((pr) => actualizarAberturaEnMapa(pr, selAbertura.habId, selAbertura.id, parcheDeEstilo(abSel.tipo, e.target.value)))}
                    className="construccion-editor__abertura-select"
                    aria-label="Estilo"
                  >
                    {estilosDe(abSel.tipo).map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.nombre}
                      </option>
                    ))}
                  </select>
                  {([["anchoM", "ancho", 0.3], ["altoM", "alto", 0.3], ["altoDesdePisoM", "desde piso", 0]] as const).map(([campo, etiqueta, min]) => (
                    <label key={campo} className="construccion-editor__abertura-label">
                      {etiqueta}
                      <input
                        type="number"
                        step={0.1}
                        min={min}
                        value={abSel[campo]}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          if (Number.isFinite(v) && v >= min) setProyecto((pr) => actualizarAberturaEnMapa(pr, selAbertura.habId, selAbertura.id, { [campo]: v }));
                        }}
                        className="construccion-editor__abertura-input"
                      />
                      m
                    </label>
                  ))}
                  <button
                    onClick={() => {
                      setProyecto((pr) => quitarAberturaEnMapa(pr, selAbertura.habId, selAbertura.id));
                      setSelAbertura(null);
                    }}
                    className="construccion-editor__abertura-delete"
                  >
                    eliminar
                  </button>
                </div>
              </div>
            )}
            {selectedObjeto && (
              <div className="construccion-editor__aberturas">
                <p className="construccion-editor__aberturas-hint">
                  Objeto seleccionado: <strong>{objetoDef(selectedObjeto.tipo)?.nombre ?? selectedObjeto.tipo}</strong> — arrástralo
                  para moverlo (Supr para borrarlo)
                </p>
                {objetoDef(selectedObjeto.tipo)?.tipoEspecial && (() => {
                  const con = conexiones.find((c) => c.objetoId === selectedObjeto.id);
                  const origen = currentNivel?.nombre ?? "este nivel";
                  if (!con) {
                    return <p className="construccion-panel__hint">Esta escalera aún no lleva a ningún lado: crea un nivel arriba de «{origen}» (botón «+ Nivel») y quedará conectada, con su hueco en el piso de arriba.</p>;
                  }
                  const destino = proyecto.niveles.find((n) => n.id === con.nivelDestinoId)?.nombre ?? "el nivel de arriba";
                  const problema = problemaDeConexion(con, proyecto);
                  return (
                    <p className={problema ? "construccion__error" : "construccion-panel__hint"}>
                      Conecta «{origen}» con «{destino}» — salva {con.riseM.toFixed(2)} m.{problema ? ` ${problema}` : ` Se ve punteada con su hueco en «${destino}».`}
                    </p>
                  );
                })()}
                <div className="construccion-editor__abertura-row">
                  <label className="construccion-editor__abertura-label">
                    ancho
                    <input
                      type="number"
                      step={0.05}
                      min={0.1}
                      value={selectedObjeto.anchoM}
                      onChange={(e) => updateObjeto(selectedObjeto.id, { anchoM: Number(e.target.value) || selectedObjeto.anchoM })}
                      className="construccion-editor__abertura-input"
                    />
                    m
                  </label>
                  <label className="construccion-editor__abertura-label">
                    largo
                    <input
                      type="number"
                      step={0.05}
                      min={0.1}
                      value={selectedObjeto.largoM}
                      onChange={(e) => updateObjeto(selectedObjeto.id, { largoM: Number(e.target.value) || selectedObjeto.largoM })}
                      className="construccion-editor__abertura-input"
                    />
                    m
                  </label>
                  <button
                    onClick={() => updateObjeto(selectedObjeto.id, { rotDeg: (selectedObjeto.rotDeg + 90) % 360 })}
                    className="btn btn-outline btn-sm"
                  >
                    Girar 90°
                  </button>
                  <button onClick={() => duplicateObjeto(selectedObjeto)} className="btn btn-outline btn-sm">
                    Duplicar
                  </button>
                  <button onClick={() => deleteObjeto(selectedObjeto.id)} className="construccion-editor__abertura-delete">
                    eliminar
                  </button>
                </div>
              </div>
            )}
            {selected && !isMap && (
              <div className="construccion-editor__aberturas">
                <p className="construccion-editor__aberturas-hint">
                  Aberturas — clic sobre un muro en el plano 2D para agregar una puerta (arrástralas para moverlas) · Estilo de la nueva:{" "}
                  <select value={estiloPuerta} onChange={(e) => setEstiloPuerta(e.target.value)} className="construccion-editor__abertura-select" aria-label="Estilo de puerta nueva">
                    {ESTILOS_PUERTA.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.nombre}
                      </option>
                    ))}
                  </select>
                </p>
                <ul className="construccion-editor__abertura-list">
                  {selected.aberturas.map((a) => (
                    <li key={a.id} className="construccion-editor__abertura-row">
                      <select
                        value={a.tipo}
                        onChange={(e) => setAberturaTipo(a.id, e.target.value as TipoAbertura)}
                        className="construccion-editor__abertura-select"
                      >
                        <option value="puerta">Puerta</option>
                        <option value="ventana">Ventana</option>
                      </select>
                      <select
                        value={estiloDe(a)}
                        onChange={(e) => updateAbertura(a.id, parcheDeEstilo(a.tipo, e.target.value))}
                        className="construccion-editor__abertura-select"
                        aria-label="Estilo"
                      >
                        {estilosDe(a.tipo).map((e) => (
                          <option key={e.id} value={e.id}>
                            {e.nombre}
                          </option>
                        ))}
                      </select>
                      <label className="construccion-editor__abertura-label">
                        ancho
                        <input
                          type="number"
                          step={0.1}
                          min={0.3}
                          value={a.anchoM}
                          onChange={(e) => updateAbertura(a.id, { anchoM: Number(e.target.value) || a.anchoM })}
                          className="construccion-editor__abertura-input"
                        />
                        m
                      </label>
                      <label className="construccion-editor__abertura-label">
                        alto
                        <input
                          type="number"
                          step={0.1}
                          min={0.3}
                          value={a.altoM}
                          onChange={(e) => updateAbertura(a.id, { altoM: Number(e.target.value) || a.altoM })}
                          className="construccion-editor__abertura-input"
                        />
                        m
                      </label>
                      <label className="construccion-editor__abertura-label">
                        desde piso
                        <input
                          type="number"
                          step={0.1}
                          min={0}
                          value={a.altoDesdePisoM}
                          onChange={(e) => updateAbertura(a.id, { altoDesdePisoM: Number(e.target.value) || 0 })}
                          className="construccion-editor__abertura-input"
                        />
                        m
                      </label>
                      <button onClick={() => deleteAbertura(a.id)} className="construccion-editor__abertura-delete">
                        eliminar
                      </button>
                    </li>
                  ))}
                  {selected.aberturas.length === 0 && <li className="empty-state">Ninguna todavía</li>}
                </ul>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
