import { Fragment, lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ALERT_AFTER, alertPlacement } from "../lib/listingAlert";
import { Link, useLocation, useNavigationType, useSearchParams } from "react-router-dom";
import { orderedRange } from "../lib/priceRanges";
import { pageWindow } from "../lib/pageWindow";
import { addRecentSearch } from "../lib/recentSearches";
import { useTranslation } from "react-i18next";
import Seo from "../components/Seo";
import PropertyFilters from "../components/PropertyFilters";
import PropertyCard from "../components/PropertyCard";
import AlertSignupCard from "../components/AlertSignupCard";
import CompareBar from "../components/CompareBar";
import DevelopmentCard from "../components/DevelopmentCard";
import { filtersToCriteria } from "../lib/alertMatch";
import { buildActiveFilterChips } from "../lib/activeFilters";
import { RENT_EMPTY, rentActiveCount, rentFromParams, rentQueryFilters, rentToParams } from "../lib/rentFilters";
import { boundsFromParam, boundsToParam } from "../lib/propertySearch";
import { propertyTypeLabel } from "../lib/format";
import { indexNextSlots } from "../lib/nextVisit";
import { useMediaQuery } from "../lib/useMediaQuery";
import { useZoneNames } from "../lib/useZoneNames";
import { useDebouncedValue } from "../lib/useDebouncedValue";
import { db } from "../lib/dataStore";
import "./Properties.css";
import { CREDIT_TYPES } from "../lib/propertyExtras";
import { amenityLabel as amenityLabelFor } from "../lib/amenityLabel";
import LoadingState from "../components/LoadingState";
import EmptyState from "../components/EmptyState";
import { normalizeOperation } from "../lib/operationType";
import { listingHeading } from "../lib/typeCityPages";
import { splitColonyZone } from "../lib/zoneLandingPages";
import { OFFICE_WHATSAPP } from "../lib/office";
import { itemListJsonLd } from "../lib/structuredData";
import { propertyPath } from "../lib/propertyUrl";
import { siteOrigin } from "../lib/site";

// Leaflet (react-leaflet + leaflet, ~150KB) pesa bastante para algo que
// la mayoría de las visitas nunca activa (por default se ve la lista, no
// el mapa) — cargarlo solo cuando alguien de verdad le da a "Ver en
// mapa" saca ese peso del bundle principal del sitio público.
const PropertyMap = lazy(() => import("../components/PropertyMap"));
// 549: tarjetas cuya primera foto se pide de inmediato y con prioridad (las que se ven sin desplazarse).
const PRIORITY_CARDS = 2;

const EMPTY_FILTERS = {
  q: "",
  bounds: null,
  type: "",
  operationType: "",
  // "" = disponibles y apartadas (las vendidas ya no se ofrecen como si estuvieran a la venta); "disponible" = solo disponibles;
  // "todas" = también las vendidas.
  status: "",
  tipoNave: "",
  zone: "",
  minPrice: "",
  maxPrice: "",
  minArea: "",
  maxArea: "",
  minBedrooms: "",
  minBathrooms: "",
  minParking: "",
  amenities: [],
  gated: false,
  dropped: false,
  credit: "",
  ...RENT_EMPTY, // 338
  sortBy: "newest",
};

// 631/632: la «última visita» se lleva por sección (ver terrenos no borra la cuenta de casas).
const LAST_VISIT_KEY = "acl_last_list_visit";
const readLastVisit = (section) => {
  try {
    const value = Number(localStorage.getItem(`${LAST_VISIT_KEY}:${section}`) || localStorage.getItem(LAST_VISIT_KEY));
    return Number.isFinite(value) && value > 0 ? value : null;
  } catch {
    return null;
  }
};
const writeLastVisit = (section) => {
  try {
    localStorage.setItem(`${LAST_VISIT_KEY}:${section}`, String(Date.now()));
  } catch {
    /* sin almacenamiento */
  }
};
// Filtros que una alerta no puede guardar (623): se avisa en la tarjeta en vez de descartarlos en silencio.
const NOT_IN_ALERTS = ["q", "bounds", "gated", "dropped", "credit", "furnished", "petsAllowed", "maxDeposit", "maxLease", "availableBy"];

const SORT_OPTIONS = ["newest", "price_asc", "price_desc", "area_desc", "price_per_m2", "price_drop"];

// Tamaño de página del listado: solo aplica a la vista de lista — la vista
// de mapa necesita todas las propiedades que cumplen el filtro para poner
// cada pin, así que esa sigue pidiendo el set completo.
const PAGE_SIZE = 24;

// Vistas del listado y cómo se escriben en la dirección (?vista=mapa|dividida).
// «dividida» = lista y mapa a la vez; solo en pantallas anchas.
const VIEW_PARAMS = { map: "mapa", split: "dividida" };
const viewFromParam = (value) => (value === "mapa" ? "map" : value === "dividida" ? "split" : "list");
const SPLIT_MEDIA = "(min-width: 981px)";
// 524: en un celular el buscador y los botones de vista usan textos cortos para caber en un renglón.
const PHONE_MEDIA = "(max-width: 600px)";
const SEARCH_DEBOUNCE_MS = 350;

// Referencia estable para "sin resultados todavía" (el mapa se reajusta si el arreglo cambia).
const EMPTY_LIST = [];

// Al abrir una ficha se anota hasta dónde iba el listado; al volver con «Atrás»
// se regresa justo ahí (el navegador no puede: el listado se vuelve a cargar).
const SCROLL_KEY = "acl_list_scroll";
const currentUrl = () => window.location.pathname + window.location.search;

// Los mismos parámetros en cualquier orden dan el mismo texto.
const sortedQuery = (params) => {
  const copy = new URLSearchParams(params);
  copy.sort();
  return copy.toString();
};

// Se usa una sola vez: al entrar al listado por cualquier otro camino que «Atrás» la
// posición anotada se descarta, y tras restaurarla también (ver el efecto de abajo).
function readSavedScroll(navigationType) {
  try {
    const saved = JSON.parse(sessionStorage.getItem(SCROLL_KEY) || "null");
    if (navigationType !== "POP") {
      sessionStorage.removeItem(SCROLL_KEY);
      return null;
    }
    return saved && saved.path === currentUrl() && Number.isFinite(saved.y) ? saved.y : null;
  } catch {
    return null;
  }
}

function rememberScroll(event) {
  if (!event.target.closest?.('a[href^="/propiedades/"], a[href^="/desarrollos/"]')) return;
  try {
    sessionStorage.setItem(SCROLL_KEY, JSON.stringify({ path: currentUrl(), y: window.scrollY }));
  } catch {
    /* sin almacenamiento: solo no se recuerda la posición */
  }
}

// El número de la oficina sale de lib/office.js (única fuente).

// CTA para cuando un listado queda vacío (sin resultados con los filtros
// actuales, o un apartado tipo Naves Industriales aún deshabilitado): sin
// esto la página era un callejón sin salida — solo el mensaje de "no hay
// nada", sin invitar a nada más.
function NotifyMeCta({ section }) {
  const { t } = useTranslation();
  const href = `https://wa.me/${OFFICE_WHATSAPP}?text=${encodeURIComponent(t("properties.notifyMessage", { section }))}`;
  return (
    <p className="empty-state__cta">
      {t("properties.notifyLead")}{" "}
      <a href={href} target="_blank" rel="noreferrer" className="btn btn-primary btn-sm">
        {t("properties.notifyCta")}
      </a>
    </p>
  );
}

// Referencia estable para el default de `excludeTypes`: un `= []` inline en
// la firma de la función crea un arreglo nuevo en cada render, lo que
// invalidaba el useMemo de la consulta (fetchFilters) en cada pasada y disparaba un
// fetch en loop infinito en /naves-industriales y /terrenos (no se notaba
// en modo demo local porque el backend local resuelve casi instantáneo;
// contra Supabase real sí quedaba pegado en "Cargando...").
const NO_EXCLUDED_TYPES = [];

// `fixedType`: apartado de un solo tipo (naves industriales, terrenos, locales comerciales) — el
// filtro de Tipo no se muestra, ya está implícito en la sección, y el
// filtro de Operación tampoco (solo aplica en Propiedades, por ahora).
// `excludeTypes`: apartado general "/propiedades" — la lista de tipos
// seleccionables sale en vivo de property_types, menos los que ya tienen
// su propio apartado; un tipo nuevo que se agregue desde /admin/zonas cae
// aquí por default sin tocar código.
// `title`/`subtitle`: texto literal, tiene prioridad sobre `titleKey`/
// `subtitleKey` — lo usan las páginas de aterrizaje por ciudad (ZoneLanding),
// donde el título depende del nombre de la ciudad y no puede ser una llave
// fija de i18n.
// `headerExtra`: contenido opcional bajo el título (ZoneLanding pone ahí la
// franja de mercado de la ciudad).
// `zoneFilter`: nombre exacto de una zona/colonia («Torreón - Las Villas»), página de aterrizaje por colonia: va al
// servidor como el filtro de zona normal. `noindex`: la página no debe indexarse (colonia sin propiedades).
// `cityFilter`: filtro adicional por ciudad (ZoneLanding) aplicado en el
// cliente sobre zona+dirección. No puede resolverse en la consulta como el
// resto de los filtros porque el filtro de `zone` del backend exige
// coincidencia exacta contra el nombre de colonia (admin/zonas), no contra
// el nombre de la ciudad.
export default function Properties({
  fixedType,
  excludeTypes = NO_EXCLUDED_TYPES,
  titleKey = "properties.title",
  subtitleKey = "properties.subtitle",
  title,
  subtitle,
  // 566: descripción para Google y al compartir (sin ella se usa el subtítulo, que en varias páginas era muy corto).
  seoDescription,
  seoDescriptionKey,
  headerExtra,
  footerExtra,
  jsonLd,
  cityFilter,
  zoneFilter,
  noindex = false,
  rentOnly = false,
  // 876: operación fija de una página por tipo y ciudad.
  fixedOperation,
}) {
  const { t, i18n } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const { pathname } = useLocation();
  const navigationType = useNavigationType();
  const restoreScrollY = useRef(undefined);
  if (restoreScrollY.current === undefined) restoreScrollY.current = readSavedScroll(navigationType);
  const resultsTopRef = useRef(null);
  const [filters, setFilters] = useState({
    q: searchParams.get("q") || "",
    bounds: boundsFromParam(searchParams.get("area")),
    type: searchParams.get("tipo") || "",
    // Direcciones compartidas antes del cambio traen `?operacion=compra` (481): se leen como venta.
    operationType: normalizeOperation(searchParams.get("operacion")) || "",
    status: ["disponible", "todas"].includes(searchParams.get("estatus")) ? searchParams.get("estatus") : "",
    tipoNave: searchParams.get("navetipo") || "",
    zone: searchParams.get("zona") || "",
    minPrice: searchParams.get("min") || "",
    maxPrice: searchParams.get("max") || "",
    minArea: searchParams.get("minm2") || "",
    maxArea: searchParams.get("maxm2") || "",
    minBedrooms: searchParams.get("recamaras") || "",
    minBathrooms: searchParams.get("banos") || "",
    minParking: searchParams.get("estacionamiento") || "",
    amenities: searchParams.get("amenidades")?.split(",").filter(Boolean) || [],
    gated: searchParams.get("privada") === "1",
    dropped: searchParams.get("rebajadas") === "1",
    credit: CREDIT_TYPES.includes(searchParams.get("credito")) ? searchParams.get("credito") : "",
    ...rentFromParams(searchParams),
    sortBy: searchParams.get("orden") || "newest",
  });
  // Lo que devuelve el servidor cuando la lista pagina allá (vista de lista) y
  // el conjunto completo cuando hace falta (mapa, vista dividida, filtro por ciudad).
  const [pageData, setPageData] = useState({ data: EMPTY_LIST, total: 0 });
  const [allMatches, setAllMatches] = useState(null);
  const [page, setPage] = useState(() => Math.max(0, (Number.parseInt(searchParams.get("pagina"), 10) || 1) - 1));
  const [zones, loadZones] = useZoneNames();
  const [propertyTypes, setPropertyTypes] = useState([]);
  const [amenitiesCatalog, setAmenitiesCatalog] = useState([]);
  const [typesLoaded, setTypesLoaded] = useState(false);
  // «N nuevas desde tu última visita»: la fecha anterior se lee una vez por sección y se actualiza al salir, también si se cierra
  // la pestaña o la app pasa al fondo (632).
  const lastVisit = useMemo(() => readLastVisit(pathname), [pathname]);
  useEffect(() => {
    const save = () => writeLastVisit(pathname);
    const onHidden = () => document.visibilityState === "hidden" && save();
    window.addEventListener("pagehide", save);
    document.addEventListener("visibilitychange", onHidden);
    return () => {
      window.removeEventListener("pagehide", save);
      document.removeEventListener("visibilitychange", onHidden);
      save();
    };
  }, [pathname]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [view, setView] = useState(() => viewFromParam(searchParams.get("vista")));
  const [developments, setDevelopments] = useState([]);
  const [hoveredId, setHoveredId] = useState(null); // 664
  const [naveCount, setNaveCount] = useState(0);
  useEffect(() => {
    if (fixedType || rentOnly || cityFilter || zoneFilter) return undefined;
    let active = true;
    db.getTypeCounts()
      .then((counts) => active && setNaveCount(counts.nave_industrial || 0))
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [fixedType, rentOnly, cityFilter, zoneFilter]);
  const [searchText, setSearchText] = useState(() => searchParams.get("q") || "");
  const wide = useMediaQuery(SPLIT_MEDIA);
  const phone = useMediaQuery(PHONE_MEDIA);
  // La vista dividida no cabe en pantallas angostas: ahí se ve la lista.
  const effectiveView = view === "split" && !wide ? "list" : view;
  const needsFullSet = effectiveView !== "list";
  const filtersRef = useRef(filters);
  filtersRef.current = filters;

  // Cualquier cambio de filtro o de orden deja resultados viejos de otra
  // búsqueda en la página 2+; se regresa a la primera página para no
  // mostrar un vacío falso ("sin resultados") solo porque esa búsqueda
  // nueva no llega tan lejos.
  const goToFilters = (updater) => {
    setPage(0);
    setFilters(updater);
  };

  // «Buscar en esta zona» del mapa: el listado se queda con lo que hay a la vista.
  const searchThisArea = (bounds) => goToFilters((prev) => ({ ...prev, bounds }));

  useEffect(() => {
    // Torres publicadas: salen como una tarjeta cada una arriba del listado
    // general, no como un departamento por tarjeta (ver DevelopmentCard).
    db.getAmenities().then(setAmenitiesCatalog).catch(() => setAmenitiesCatalog([]));
  }, []);

  // 624: sin los tipos de la sección la consulta saldría vacía; se avisa y «Reintentar» los vuelve a pedir.
  const [typesFailed, setTypesFailed] = useState(false);
  useEffect(() => {
    setTypesFailed(false);
    db.getPropertyTypes()
      .then(setPropertyTypes)
      .catch(() => setTypesFailed(true))
      .finally(() => setTypesLoaded(true));
  }, [reloadKey]);

  // 663: las torres solo salen en el listado general; en las demás secciones ni se piden.
  useEffect(() => {
    if (fixedType || rentOnly || cityFilter || zoneFilter) return;
    db.getDevelopments({ publishedOnly: true }).then(setDevelopments).catch(() => setDevelopments([]));
  }, [fixedType, rentOnly, cityFilter, zoneFilter]);

  // Refleja los filtros en la URL en cada cambio — antes solo se leían al
  // cargar y nunca se volvían a escribir, así que "Volver" desde una ficha
  // reiniciaba la búsqueda. `replace: true` evita ensuciar el historial en
  // cada tecleo: cada ajuste de filtro pisa la misma entrada, y es esa
  // entrada (con el filtro ya actualizado) la que "Volver" restaura.
  useEffect(() => {
    const params = new URLSearchParams();
    if (filters.q) params.set("q", filters.q);
    if (filters.type) params.set("tipo", filters.type);
    if (filters.operationType) params.set("operacion", filters.operationType);
    if (filters.status) params.set("estatus", filters.status);
    if (filters.tipoNave) params.set("navetipo", filters.tipoNave);
    if (filters.zone) params.set("zona", filters.zone);
    if (filters.minPrice) params.set("min", filters.minPrice);
    if (filters.maxPrice) params.set("max", filters.maxPrice);
    if (filters.minArea) params.set("minm2", filters.minArea);
    if (filters.maxArea) params.set("maxm2", filters.maxArea);
    if (filters.minBedrooms) params.set("recamaras", filters.minBedrooms);
    if (filters.minBathrooms) params.set("banos", filters.minBathrooms);
    if (filters.minParking) params.set("estacionamiento", filters.minParking);
    if (filters.amenities.length) params.set("amenidades", filters.amenities.join(","));
    if (filters.gated) params.set("privada", "1");
    if (filters.dropped) params.set("rebajadas", "1");
    if (filters.credit) params.set("credito", filters.credit);
    rentToParams(filters, params, rentOnly);
    if (filters.sortBy && filters.sortBy !== "newest") params.set("orden", filters.sortBy);
    if (filters.bounds) params.set("area", boundsToParam(filters.bounds));
    // La página y la vista también viajan en la dirección: «Atrás» desde una
    // ficha regresa a la misma página, y la dirección se puede compartir.
    if (page > 0) params.set("pagina", String(page + 1));
    if (view !== "list") params.set("vista", VIEW_PARAMS[view]);
    // 604: el idioma de la dirección no es un filtro, pero tampoco se borra al filtrar.
    const lang = new URLSearchParams(window.location.search).get("lang");
    if (lang) params.set("lang", lang);
    // Si mientras el listado terminaba de montarse ya se fue a otra página (un clic en el menú), no se pisa esa navegación:
    // antes la regresaba a /propiedades. Y si la dirección ya dice eso mismo, no se reescribe.
    if (window.location.pathname !== pathname) return;
    if (sortedQuery(params) === sortedQuery(window.location.search)) return;
    setSearchParams(params, { replace: true });
  }, [filters, page, view, rentOnly, setSearchParams, pathname]);

  // Búsqueda de texto: se aplica sola poco después de dejar de escribir.
  useEffect(() => {
    const value = searchText.trim();
    const timer = setTimeout(() => {
      if (filtersRef.current.q === value) return;
      setPage(0);
      setFilters((prev) => ({ ...prev, q: value }));
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [searchText]);

  // Y al revés: si otro control cambia la búsqueda (un chip, «Limpiar»), el campo la sigue.
  useEffect(() => {
    setSearchText((current) => (current.trim() === filters.q ? current : filters.q));
  }, [filters.q]);

  // Apartado dedicado a un tipo desactivado desde /admin/zonas (Naves
  // Industriales/Terrenos hoy) — se muestra "Próximamente" en vez del
  // listado vacío, por si alguien llega directo a la URL sin pasar por el
  // menú (que ya lo oculta) o la tarjeta del inicio (que ya avisa).
  const sectionDisabled = fixedType && typesLoaded && propertyTypes.some((pt) => pt.key === fixedType && pt.active === false);

  const sectionTypes = useMemo(() => {
    if (fixedType) return [fixedType];
    return propertyTypes.filter((pt) => pt.active !== false).map((pt) => pt.key).filter((key) => !excludeTypes.includes(key)); // 289: sin tipos desactivados
  }, [fixedType, excludeTypes, propertyTypes]);

  // Con un solo tipo en la sección no tiene caso mostrar el filtro de Tipo.
  const typeOptions = fixedType ? [] : sectionTypes;

  // Sin ningún filtro puesto, un listado vacío no es "no hay nada con esos
  // filtros" sino "este apartado no tiene nada publicado" — decirle lo
  // primero a alguien que ni tocó los filtros confunde (pasaba en Terrenos).
  const hasActiveFilters =
    rentActiveCount(filters, rentOnly) > 0 ||
    Object.keys(EMPTY_FILTERS).some((key) =>
      key === "sortBy" || key in RENT_EMPTY ? false : Array.isArray(filters[key]) ? filters[key].length > 0 : Boolean(filters[key])
    );

  // Criterios de la alerta de búsqueda = los filtros que la persona tiene puestos.
  // En una página de ciudad o colonia la zona la pone la dirección, no un filtro: también se guarda en la alerta (621).
  const alertCriteria = useMemo(() => {
    const zone = zoneFilter || filters.zone || cityFilter || "";
    return filtersToCriteria({ ...filters, zone, ...(rentOnly ? { operationType: "renta" } : {}) }, { fixedType });
  }, [filters, fixedType, rentOnly, zoneFilter, cityFilter]);

  // Renta o venta: en Propiedades y también en Naves Industriales (muchas se rentan); Terrenos casi no se rentan, ahí no se ofrece.
  // Naves y locales comerciales se venden o se rentan: llevan el filtro de Operación.
  const showOperation = !rentOnly && !fixedOperation && (!fixedType || fixedType === "nave_industrial" || fixedType === "local_comercial");

  // Los filtros del listado → lo que se le pide a la base. Es una función para poder probar «¿y si quito este filtro?» (ver abajo).
  const buildQuery = useCallback(
    (f) => {
      // 630: con el mínimo más alto que el máximo se acomodan solos (antes: cero resultados y sin explicación).
      const [minPrice, maxPrice] = orderedRange(f.minPrice, f.maxPrice);
      const [minArea, maxArea] = orderedRange(f.minArea, f.maxArea);
      return {
      activeOnly: true,
      city: cityFilter || undefined,
      type: fixedType || f.type || undefined,
      types: fixedType || f.type ? undefined : sectionTypes,
      operation_type: fixedOperation || (rentOnly ? "renta" : showOperation ? f.operationType || undefined : undefined),
      ...rentQueryFilters(f, rentOnly),
      statuses: f.status === "todas" ? undefined : f.status === "disponible" ? ["disponible"] : ["disponible", "apartada"],
      tipo_nave: fixedType === "nave_industrial" ? f.tipoNave || undefined : undefined,
      zone: zoneFilter || f.zone || undefined,
      // Una colonia fija (página de aterrizaje) coincide exacto; lo que la persona escribe a mano, por parte del nombre.
      zoneExact: zoneFilter ? true : undefined,
      minPrice: minPrice ? Number(minPrice) : undefined,
      maxPrice: maxPrice ? Number(maxPrice) : undefined,
      minArea: minArea ? Number(minArea) : undefined,
      maxArea: maxArea ? Number(maxArea) : undefined,
      minBedrooms: f.minBedrooms ? Number(f.minBedrooms) : undefined,
      minBathrooms: f.minBathrooms ? Number(f.minBathrooms) : undefined,
      minParking: f.minParking ? Number(f.minParking) : undefined,
      amenities: f.amenities.length ? f.amenities : undefined,
      gated: f.gated ? true : undefined,
      dropped: f.dropped ? true : undefined,
      credit: f.credit || undefined,
      q: f.q || undefined,
      bounds: f.bounds || undefined,
      sortBy: f.sortBy,
      };
    },
    [fixedType, sectionTypes, zoneFilter, showOperation, rentOnly, cityFilter, fixedOperation]
  );
  // Cada tecla en precio, superficie o zona cambia `filters`; a la base solo se le pregunta cuando la persona hace una pausa. Lo
  // que llega solo (los tipos de la sección) no espera esa pausa: antes la consulta buena salía 300 ms tarde y mientras tanto se
  // veía «no hay propiedades», que luego brincaba al llegar la lista (CLS > 0.1 en /propiedades).
  const debouncedFilters = useDebouncedValue(filters, 300);
  const fetchFilters = useMemo(() => buildQuery(debouncedFilters), [buildQuery, debouncedFilters]);
  // Sin los tipos de la sección no hay consulta válida: con `types: []` las dos bases devuelven 0 y se mostraba el vacío.
  const typesReady = Boolean(fixedType) || typesLoaded;

  // Mapa, vista dividida y filtro por ciudad piden el conjunto completo (cada
  // propiedad es un pin; la ciudad se resuelve en el cliente, ver `cityFilter`).
  useEffect(() => {
    if (!needsFullSet || !typesReady) return undefined;
    let active = true;
    setLoading(true);
    setLoadFailed(false);
    db.getProperties(fetchFilters)
      .then((data) => {
        if (active) setAllMatches(data);
      })
      .catch((err) => {
        console.error("getProperties", err);
        if (active) setLoadFailed(true);
      })
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [needsFullSet, typesReady, fetchFilters, reloadKey]);

  // La lista normal pide su página directo al servidor. Mientras llega la nueva
  // se siguen mostrando los resultados anteriores (atenuados): no brinca la página.
  useEffect(() => {
    if (needsFullSet || !typesReady) return undefined;
    let active = true;
    setLoading(true);
    setLoadFailed(false);
    db.getProperties({ ...fetchFilters, page, pageSize: PAGE_SIZE })
      .then(({ data, total: count }) => {
        if (active) setPageData({ data, total: count });
      })
      .catch((err) => {
        // Antes la lista se quedaba con los resultados de la búsqueda anterior y sin aviso: parecía que el filtro no hacía nada.
        console.error("getProperties", err);
        if (active) setLoadFailed(true);
      })
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [needsFullSet, typesReady, fetchFilters, page, reloadKey]);

  const pins = needsFullSet ? allMatches || EMPTY_LIST : pageData.data;
  const total = needsFullSet ? pins.length : pageData.total;
  const properties = useMemo(
    () => (needsFullSet && effectiveView !== "map" ? pins.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE) : pins),
    [needsFullSet, effectiveView, pins, page]
  );
  const lastPage = Math.max(0, Math.ceil(total / PAGE_SIZE) - 1);
  // 518: las fichas que se ven, como lista de schema.org, junto con lo que mande la página (preguntas de la zona, migas).
  // En el mapa `properties` trae todos los pines; a Google le basta con la primera página.
  const pageLd = useMemo(() => {
    const origin = siteOrigin();
    const list = noindex ? null : itemListJsonLd(properties.slice(0, PAGE_SIZE).map((p) => ({ url: `${origin}${propertyPath(p)}`, name: p.title })));
    const all = [...[].concat(jsonLd || []), ...(list ? [list] : [])];
    return all.length ? all : undefined;
  }, [jsonLd, properties, noindex]);
  // 631: cuenta todo lo nuevo de la búsqueda, no solo las tarjetas de la página visible.
  const [newSinceVisit, setNewSinceVisit] = useState(0);
  useEffect(() => {
    if (!lastVisit || !typesReady) return undefined;
    let active = true;
    db.getProperties({ ...fetchFilters, createdAfter: lastVisit, page: 0, pageSize: 1 })
      .then(({ total: count }) => active && setNewSinceVisit(count))
      .catch(() => active && setNewSinceVisit(0));
    return () => {
      active = false;
    };
  }, [lastVisit, typesReady, fetchFilters]);

  // «Visítala mañana»: el primer horario libre de las tarjetas que se ven (una sola consulta por página).
  // Si la base aún no tiene la función, simplemente no salen etiquetas.
  const [nextSlots, setNextSlots] = useState({});
  const visibleIdsKey = properties.map((p) => p.id).join(",");
  useEffect(() => {
    if (!visibleIdsKey) return undefined;
    let active = true;
    db.getNextVisitSlots(visibleIdsKey.split(","))
      .then((list) => active && setNextSlots(indexNextSlots(list)))
      .catch(() => active && setNextSlots({}));
    return () => {
      active = false;
    };
  }, [visibleIdsKey]);

  // Una dirección con una página que ya no existe (menos resultados que antes) cae en la última.
  useEffect(() => {
    if (!loading && total > 0 && page > lastPage) setPage(lastPage);
  }, [loading, total, page, lastPage]);

  // Con «Atrás» desde una ficha: de vuelta a donde iba el listado, una vez que ya hay tarjetas.
  useEffect(() => {
    if (loading || properties.length === 0 || restoreScrollY.current == null) return;
    const y = restoreScrollY.current;
    restoreScrollY.current = null;
    try {
      sessionStorage.removeItem(SCROLL_KEY);
    } catch {
      /* sin almacenamiento */
    }
    requestAnimationFrame(() => window.scrollTo(0, y));
  }, [loading, properties.length]);

  // 634/635: cada página es un enlace (Google llega a ellas y se pueden abrir en otra pestaña), con sus números.
  const pageHref = (index) => {
    const params = new URLSearchParams(searchParams);
    if (index > 0) params.set("pagina", String(index + 1));
    else params.delete("pagina");
    const query = params.toString();
    return query ? `${pathname}?${query}` : pathname;
  };
  const goToPage = (index) => (event) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    setPage(index);
    resultsTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const pageLink = (index, label, className, extra = {}) => (
    <Link to={pageHref(index)} className={className} onClick={goToPage(index)} {...extra}>
      {label}
    </Link>
  );

  // 609: la lupa del encabezado llega aquí con el cursor ya en el buscador.
  const searchInputRef = useRef(null);
  const { state: locationState, key: locationKey } = useLocation();
  useEffect(() => {
    if (locationState?.focusSearch) searchInputRef.current?.focus();
  }, [locationState, locationKey]);

  const chips = useMemo(
    () =>
      buildActiveFilterChips(filters, {
        t,
        fixedType,
        rentOnly,
        typeLabel: (key) => propertyTypeLabel(t, key),
        amenityLabel: (key) => {
          const found = amenitiesCatalog.find((a) => a.key === key);
          return found ? amenityLabelFor(t, i18n.language, found) : key;
        },
      }),
    [filters, t, i18n.language, fixedType, rentOnly, amenitiesCatalog]
  );

  // 643: se recuerda la búsqueda que la persona deja puesta (no cada tecla).
  useEffect(() => {
    if (chips.length === 0) return undefined;
    const timer = setTimeout(() => {
      const params = new URLSearchParams(window.location.search);
      params.delete("pagina");
      addRecentSearch({ url: `${pathname}?${params}`, label: chips.map((chip) => chip.label).join(" · ") });
    }, 1500);
    return () => clearTimeout(timer);
  }, [chips, pathname]);

  const ignoredByAlert = useMemo(() => chips.filter((chip) => NOT_IN_ALERTS.includes(chip.key)).map((chip) => chip.label), [chips]);

  // Solo en el listado general, sin filtros ni mapa y en la primera página:
  // con una búsqueda activa las torres estorbarían a lo que la persona pidió.
  const showDevelopments = !fixedType && !rentOnly && !cityFilter && !zoneFilter && !hasActiveFilters && page === 0 && effectiveView === "list" && developments.length > 0;

  // Sin resultados: se prueba quitar cada filtro por separado y se sugiere el que más devuelve («sin el precio máximo hay 7»).
  const [relax, setRelax] = useState(null);
  useEffect(() => {
    if (loading || total > 0 || chips.length === 0) {
      setRelax(null);
      return undefined;
    }
    let active = true;
    Promise.all(
      chips.slice(0, 6).map(async (chip) => {
        const result = await db.getProperties({ ...buildQuery({ ...filters, ...chip.patch }), page: 0, pageSize: 1 });
        return { chip, count: result.total };
      })
    )
      .then((options) => {
        if (!active) return;
        const best = options.filter((o) => o.count > 0).sort((a, b) => b.count - a.count)[0];
        setRelax(best || null);
      })
      .catch(() => active && setRelax(null));
    return () => {
      active = false;
    };
  }, [loading, total, chips, filters, buildQuery]);

  // 875: con filtros de tipo, operación o zona, el título y el encabezado los dicen («Casas en renta en Lerdo»).
  const headingOperation = rentOnly ? "renta" : fixedOperation || filters.operationType;
  const filteredTitle =
    filters.type || filters.operationType || filters.zone
      ? listingHeading(t, {
          type: fixedType || filters.type,
          operation: headingOperation,
          place: filters.zone || (zoneFilter ? splitColonyZone(zoneFilter)?.colony || zoneFilter : cityFilter),
        })
      : "";
  const pageTitle = filteredTitle || title || t(titleKey);
  const pageSubtitle = subtitle || t(subtitleKey);
  const pageDescription = seoDescription || (seoDescriptionKey ? t(seoDescriptionKey) : pageSubtitle);

  if (sectionDisabled) {
    return (
      <>
        <Seo title={pageTitle} description={pageDescription} />
        <div className="container properties-page">
          <div className="section-heading m-section">
            <h1>{pageTitle}</h1>
          </div>
          <EmptyState illustration="calendar" title={t("emptyState.comingSoonTitle")} text={t("properties.comingSoon")}>
            <NotifyMeCta section={pageTitle} />
          </EmptyState>
        </div>
      </>
    );
  }

  return (
    <>
      <Seo title={pageTitle} description={pageDescription} noindex={noindex} jsonLd={pageLd} />

      <div className="container properties-page" onClickCapture={rememberScroll}>
        <div className="section-heading m-section">
          <h1>{pageTitle}</h1>
          <p>{pageSubtitle}</p>
        </div>

        {headerExtra}

        {/* 640: /propiedades no incluye las naves; se dice y se enlaza. */}
        {!fixedType && !rentOnly && !cityFilter && !zoneFilter && naveCount > 0 && (
          <p className="properties-page__naves">
            <Link to="/naves-industriales">{t("properties.navesElsewhere", { count: naveCount })}</Link>
          </p>
        )}

        <div className="properties-page__layout">
          <aside>
            <PropertyFilters
              countTypes={fixedType ? [fixedType] : sectionTypes}
              filters={filters}
              zones={zones}
              onNeedZones={loadZones}
              hideZone={Boolean(zoneFilter)}
              typeOptions={typeOptions}
              showOperation={showOperation}
              rentOnly={rentOnly}
              showNaveTipo={fixedType === "nave_industrial"}
              showHomeFilters={fixedType !== "terreno" && fixedType !== "local_comercial"}
              showParking={fixedType === "local_comercial"}
              onChange={goToFilters}
              onClear={() => goToFilters(EMPTY_FILTERS)}
            />
          </aside>

          <div className={`properties-page__results${loading ? " is-loading" : ""}`} ref={resultsTopRef} aria-busy={loading}>
            {/* 557: data-chat-avoid: la burbuja del chat se esconde mientras el buscador o la barra pasan por debajo de ella. */}
            <form
              className="properties-page__search"
              data-chat-avoid
              role="search"
              onSubmit={(e) => {
                e.preventDefault();
                setPage(0);
                setFilters((prev) => ({ ...prev, q: searchText.trim() }));
              }}
            >
              <label htmlFor="properties-search" className="visually-hidden">{t("properties.searchLabel")}</label>
              <input
                id="properties-search"
                ref={searchInputRef}
                type="search"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder={t(phone ? "properties.searchPlaceholderShort" : "properties.searchPlaceholder", { context: ["nave_industrial", "terreno", "local_comercial"].includes(fixedType) ? fixedType : undefined })}
                autoComplete="off"
                enterKeyHint="search"
                maxLength={80}
              />
            </form>

            {chips.length > 0 && (
              <ul className="properties-page__chips" data-chat-avoid aria-label={t("activeFilters.label")}>
                {chips.map((chip) => (
                  <li key={chip.key}>
                    <button
                      type="button"
                      className="filter-chip"
                      onClick={() => goToFilters((prev) => ({ ...prev, ...chip.patch }))}
                      aria-label={t("activeFilters.remove", { filter: chip.label })}
                    >
                      <span>{chip.label}</span>
                      <span aria-hidden="true">×</span>
                    </button>
                  </li>
                ))}
                {chips.length > 1 && (
                  <li>
                    <button type="button" className="filter-chip filter-chip--clear" onClick={() => goToFilters(EMPTY_FILTERS)}>
                      {t("activeFilters.clearAll")}
                    </button>
                  </li>
                )}
              </ul>
            )}

            {/* 553: en celular los filtros van plegados y las tarjetas (h3) quedaban justo debajo del h1. */}
            <h2 className="visually-hidden">{t("properties.resultsHeading")}</h2>
            <div className="properties-page__toolbar" data-chat-avoid>
              <span aria-live="polite">
                {t(total === 1 ? "properties.results_one" : "properties.results_other", { count: total })}
                {newSinceVisit > 0 && <strong className="properties-page__new"> · {t("properties.newSinceVisit", { count: newSinceVisit })}</strong>}
              </span>
              {/* 641: sin resultados no hay nada que ordenar ni que ver en el mapa. */}
              {(loading || total > 0 || loadFailed) && (
              <div className="properties-page__toolbar-actions">
                <select
                  aria-label={t("properties.sortBy")}
                  value={filters.sortBy}
                  onChange={(e) => goToFilters((prev) => ({ ...prev, sortBy: e.target.value }))}
                >
                  {SORT_OPTIONS.map((option) => (
                    <option key={option} value={option}>
                      {t(`properties.sort.${option}`)}
                    </option>
                  ))}
                </select>
                {/* 524: en celular dicen solo «Lista» y «Mapa». Sin aria-label: el nombre accesible debe contener el texto visible
                    (axe, label-content-name-mismatch: «Lista» no está en «Ver listado»). */}
                <div className="properties-page__view-toggle">
                  <button
                    type="button"
                    className={effectiveView === "list" ? "active" : ""}
                    aria-pressed={effectiveView === "list"}
                    onClick={() => setView("list")}
                  >
                    {t(phone ? "properties.listViewShort" : "properties.listView")}
                  </button>
                  <button
                    type="button"
                    className={effectiveView === "map" ? "active" : ""}
                    aria-pressed={effectiveView === "map"}
                    onClick={() => setView("map")}
                  >
                    {t(phone ? "properties.mapViewShort" : "properties.mapView")}
                  </button>
                  {wide && (
                    <button
                      type="button"
                      className={effectiveView === "split" ? "active" : ""}
                      aria-pressed={effectiveView === "split"}
                      title={t("properties.splitViewTitle")}
                      onClick={() => setView("split")}
                    >
                      {t("properties.splitView")}
                    </button>
                  )}
                </div>
              </div>
              )}
            </div>

            {(loadFailed || (typesFailed && !fixedType)) && !loading ? (
              <EmptyState illustration="signpost" title={t("loadError.title")} text={t("loadError.text")}>
                <button type="button" className="btn btn-primary" onClick={() => setReloadKey((n) => n + 1)}>
                  {t("loadError.retry")}
                </button>
              </EmptyState>
            ) : loading && properties.length === 0 ? (
              <LoadingState variant="cards" />
            ) : total === 0 ? (
              <EmptyState
                illustration="search"
                title={t(hasActiveFilters ? "emptyState.noResultsTitle" : "emptyState.emptySectionTitle")}
                text={t(hasActiveFilters ? "properties.noResults" : "properties.emptySection")}
              >
                {relax && (
                  <button type="button" className="btn btn-primary btn-sm" onClick={() => goToFilters((prev) => ({ ...prev, ...relax.chip.patch }))}>
                    {t("properties.relaxFilter", { filter: relax.chip.label, count: relax.count })}
                  </button>
                )}
                {hasActiveFilters && (
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => goToFilters(EMPTY_FILTERS)}>
                    {t("activeFilters.clearAll")}
                  </button>
                )}
                {/* 658: en /rentas el aviso de abajo ya invita a dejar datos; dos invitaciones seguidas estorban. */}
                {!rentOnly && <NotifyMeCta section={pageTitle} />}
              </EmptyState>
            ) : effectiveView === "map" ? (
              <Suspense fallback={<LoadingState variant="block" height={560} />}>
                <PropertyMap properties={pins} height={560} storageKey={pathname} onSearchArea={searchThisArea} areaActive={Boolean(filters.bounds)} />
              </Suspense>
            ) : (
              <div className={effectiveView === "split" ? "properties-split" : undefined}>
                <div className="properties-split__list">
                  <div
                    className="properties-grid"
                    onMouseOver={effectiveView === "split" ? (e) => setHoveredId(e.target.closest("[data-property-id]")?.dataset.propertyId || null) : undefined}
                    onMouseLeave={() => setHoveredId(null)}
                  >
                    {/* Sin Reveal: las tarjetas del listado arrancaban invisibles y al volver de una ficha (o al imprimir) salían vacías un momento. */}
                    {properties.map((property, index) => (
                      <Fragment key={property.id}>
                        {/* 549: las dos primeras tarjetas son las que se ven al abrir el listado (en teléfono y en computadora). */}
                        <PropertyCard property={property} nextVisitSlot={nextSlots[property.id]} priority={index < PRIORITY_CARDS} />
                        {/* 323: con muchos resultados el aviso va después de la primera tanda (casi nadie llega al final de 24 tarjetas). */}
                        {index === ALERT_AFTER - 1 && alertPlacement(properties.length) === "inline" && !loading && (
                          <div className="properties-grid__alert">
                            <AlertSignupCard mode="search" criteria={alertCriteria} matchCount={total} ignored={ignoredByAlert} />
                          </div>
                        )}
                      </Fragment>
                    ))}
                  </div>
                  {total > PAGE_SIZE && (
                    <nav className="properties-page__pagination" aria-label={t("properties.pagination")}>
                      {page > 0 ? (
                        pageLink(page - 1, t("properties.prevPage"), "btn btn-outline btn-sm", { rel: "prev" })
                      ) : (
                        <span className="btn btn-outline btn-sm is-disabled" aria-disabled="true">{t("properties.prevPage")}</span>
                      )}
                      {pageWindow(page, lastPage + 1).map((entry, index) =>
                        entry === null ? (
                          <span key={`gap-${index}`} aria-hidden="true">…</span>
                        ) : (
                          <Fragment key={entry}>
                            {pageLink(entry, entry + 1, `btn btn-sm properties-page__number ${entry === page ? "btn-primary" : "btn-outline"}`, {
                              "aria-label": t("properties.pageOf", { page: entry + 1, pages: lastPage + 1 }),
                              "aria-current": entry === page ? "page" : undefined,
                            })}
                          </Fragment>
                        )
                      )}
                      {page < lastPage ? (
                        pageLink(page + 1, t("properties.nextPage"), "btn btn-outline btn-sm", { rel: "next" })
                      ) : (
                        <span className="btn btn-outline btn-sm is-disabled" aria-disabled="true">{t("properties.nextPage")}</span>
                      )}
                    </nav>
                  )}
                </div>
                {effectiveView === "split" && (
                  <div className="properties-split__map">
                    <Suspense fallback={<LoadingState variant="block" height="100%" />}>
                      <PropertyMap properties={pins} height="100%" storageKey={pathname} highlightId={hoveredId} onSearchArea={searchThisArea} areaActive={Boolean(filters.bounds)} />
                    </Suspense>
                  </div>
                )}
              </div>
            )}
            {!loading && (effectiveView === "map" || alertPlacement(properties.length) === "end") && (
              <AlertSignupCard
                mode="search"
                criteria={alertCriteria}
                matchCount={total}
                ignored={ignoredByAlert}
              />
            )}
          </div>
        </div>
        {/* 267: la tira de torres y desarrollos ocupaba toda la primera pantalla; ahora va después de los resultados (filtros y lista primero). */}
        {showDevelopments && (
          <section className="properties-page__developments" aria-labelledby="developments-strip-title">
            <div className="properties-page__developments-head">
              <h3 id="developments-strip-title">{t("developments.stripTitle")}</h3>
              <p>{t("developments.stripSubtitle")}</p>
            </div>
            <div className="properties-page__developments-grid">
              {developments.map((development) => (
                <DevelopmentCard key={development.id} development={development} />
              ))}
            </div>
          </section>
        )}

        {footerExtra}
        <CompareBar />
      </div>
    </>
  );
}
