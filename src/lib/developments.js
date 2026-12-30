// Desarrollos: un proyecto con muchas unidades que se vende como uno solo. Hay dos tipos:
// - «torre»: un edificio de departamentos. Cada depto trae número, piso, modelo, precio, estatus y vista.
// - «privada»: una privada o fraccionamiento residencial. Cada unidad es un lote (manzana + lote) con sus m² de terreno,
//   frente, fondo, orientación, si es esquina o da a área verde, y el modelo de casa que lleva — o ninguno: «solo terreno».
// Las fotos viven en el desarrollo y en cada modelo (tipología), no en cada unidad. Todo son funciones puras para poder
// probarlas sin DOM.

import { videoLink } from "./testimonialMedia.js";
import { urlSlug } from "./slug.js";
import { formatDeliveryDate } from "./format.js";
import { paymentFields, paymentPlansProblem } from "./paymentPlans.js";
import { numberFormat } from "./numberFormat.js";
export const UNIT_STATUSES = ["disponible", "apartada", "vendida"];
export const DEVELOPMENT_STAGES = ["preventa", "construccion", "entrega_inmediata"];
export const DEVELOPMENT_KINDS = ["torre", "privada"];
// Créditos que puede aceptar un desarrollo, en el orden en que se muestran («Acepta: Infonavit · Fovissste · …»).
export const DEVELOPMENT_CREDITS = ["infonavit", "fovissste", "bancario", "cofinavit"];
// Valor del filtro «Modelo» para ver solo los lotes sin casa. Las llaves de modelo salen de urlSlug (letras, números y
// guiones), así que nunca chocan con este guion bajo.
export const LAND_ONLY = "_terreno";

// Lo que no dice «privada» es torre: así las filas guardadas antes de que existiera el tipo siguen funcionando igual.
export function developmentKind(development) {
  return development?.kind === "privada" ? "privada" : "torre";
}

export const isPrivada = (development) => developmentKind(development) === "privada";

const STATUS_ALIASES = {
  disponible: "disponible",
  disponibles: "disponible",
  libre: "disponible",
  apartada: "apartada",
  apartado: "apartada",
  reservada: "apartada",
  reservado: "apartada",
  vendida: "vendida",
  vendido: "vendida",
};

const stripAccents = (text) => String(text ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "");
const norm = (text) => stripAccents(text).trim().toLowerCase();
// Encabezados de Excel: «M² terreno», «m2_terreno» y «Área verde» se leen igual que «m2 terreno» y «area verde».
const normHeader = (text) => norm(text).replace(/²/g, "2").replace(/[\s_-]+/g, " ");
const byNumber = (a, b) => String(a ?? "").localeCompare(String(b ?? ""), "es", { numeric: true });

export function normalizeUnitStatus(value) {
  return STATUS_ALIASES[norm(value)] || null;
}

// "$1,850,000.00" / "1.850.000" no se soportan a propósito (ambiguo); se
// aceptan comas como separador de miles, que es lo que exporta Excel en México.
export function parsePrice(value) {
  const cleaned = String(value ?? "").replace(/[$\s,]/g, "");
  if (!/^\d+(\.\d+)?$/.test(cleaned)) return null;
  const number = Number(cleaned);
  return number > 0 ? number : null;
}

const HEADER_ALIASES = {
  numero: "number",
  num: "number",
  depto: "number",
  departamento: "number",
  unidad: "number",
  piso: "floor",
  nivel: "floor",
  modelo: "model",
  tipo: "model",
  tipologia: "model",
  precio: "price",
  estatus: "status",
  estado: "status",
  vista: "view",
  orientacion: "view",
};

const DEFAULT_COLUMNS = ["number", "floor", "model", "price", "status", "view"];

const PRIVADA_HEADER_ALIASES = {
  manzana: "block",
  mz: "block",
  mza: "block",
  lote: "lot",
  lt: "lot",
  numero: "lot",
  num: "lot",
  modelo: "model",
  prototipo: "model",
  tipo: "model",
  precio: "price",
  estatus: "status",
  estado: "status",
  terreno: "land_m2",
  "m2 terreno": "land_m2",
  "terreno m2": "land_m2",
  "superficie terreno": "land_m2",
  superficie: "land_m2",
  m2: "land_m2",
  frente: "front_m",
  fondo: "depth_m",
  orientacion: "view",
  vista: "view",
  esquina: "corner",
  "area verde": "green_area",
  areaverde: "green_area",
  parque: "green_area",
  etapa: "section",
  seccion: "section",
  fase: "section",
  "plano x": "plan_x",
  "plano y": "plan_y",
  x: "plan_x",
  y: "plan_y",
};

const PRIVADA_DEFAULT_COLUMNS = ["block", "lot", "model", "land_m2", "price", "status", "view"];

// En la columna «modelo» de una privada, estas palabras (o la celda vacía) quieren decir «lote sin casa».
const LAND_WORDS = new Set(["", "-", "terreno", "solo terreno", "lote", "solo lote", "lote solo", "sin casa", "sin modelo"]);
const YES_WORDS = new Set(["si", "x", "1", "true", "verdadero", "yes", "esquina", "area verde"]);
const isYes = (value) => YES_WORDS.has(norm(value));

function splitLine(line) {
  const delimiter = line.includes("\t") ? "\t" : line.includes(";") ? ";" : ",";
  // Con coma como delimitador, los precios con coma ("1,850,000") van entre
  // comillas, que es como los exporta Excel.
  if (delimiter === ",") {
    const cells = [];
    let current = "";
    let quoted = false;
    for (const char of line) {
      if (char === '"') quoted = !quoted;
      else if (char === "," && !quoted) {
        cells.push(current);
        current = "";
      } else current += char;
    }
    cells.push(current);
    return cells.map((cell) => cell.trim());
  }
  return line.split(delimiter).map((cell) => cell.trim());
}

// Convierte texto pegado desde Excel/CSV en departamentos. Primera fila con
// encabezados (número, piso, modelo, precio, estatus, vista) o, sin ellos, ese
// mismo orden de columnas. Devuelve las filas buenas y la lista de errores
// por fila (con su número de línea) para que el admin corrija sin adivinar.
//
// En una privada (`kind` = "privada") las columnas son manzana, lote, modelo, terreno (m²), precio, estatus, orientación
// — más frente, fondo, esquina y área verde si vienen con encabezado. Ver parsePrivadaRow.
export function parseUnitsCsv(text, models = [], kind = "torre") {
  const lines = String(text ?? "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const units = [];
  const errors = [];
  if (lines.length === 0) return { units, errors };

  const privada = kind === "privada";
  const aliases = privada ? PRIVADA_HEADER_ALIASES : HEADER_ALIASES;
  let columns = privada ? PRIVADA_DEFAULT_COLUMNS : DEFAULT_COLUMNS;
  let firstDataLine = 0;
  const firstCells = splitLine(lines[0]).map((cell) => aliases[normHeader(cell)] || null);
  if (firstCells.filter(Boolean).length >= 2) {
    columns = firstCells;
    firstDataLine = 1;
  }

  const modelKeys = new Map();
  for (const model of models) {
    modelKeys.set(norm(model.key), model.key);
    modelKeys.set(norm(model.name), model.key);
  }
  // Números ya leídos; en una privada, con la etapa de cada lote (para explicar un número repetido).
  const seen = new Map();

  if (privada) {
    for (let i = firstDataLine; i < lines.length; i += 1) {
      const cells = splitLine(lines[i]);
      const row = {};
      columns.forEach((column, index) => {
        if (column) row[column] = cells[index] ?? "";
      });
      const result = parsePrivadaRow(row, modelKeys, seen);
      if (result.error) errors.push({ line: i + 1, message: result.error });
      else units.push(result.unit);
    }
    return { units, errors };
  }

  for (let i = firstDataLine; i < lines.length; i += 1) {
    const lineNumber = i + 1;
    const cells = splitLine(lines[i]);
    const row = {};
    columns.forEach((column, index) => {
      if (column) row[column] = cells[index] ?? "";
    });

    const number = String(row.number ?? "").trim();
    if (!number) {
      errors.push({ line: lineNumber, message: "Falta el número de departamento." });
      continue;
    }
    if (seen.has(norm(number))) {
      errors.push({ line: lineNumber, message: `El departamento ${number} está repetido.` });
      continue;
    }
    const floor = Number.parseInt(row.floor, 10);
    if (!Number.isInteger(floor)) {
      errors.push({ line: lineNumber, message: `Departamento ${number}: el piso no es un número.` });
      continue;
    }
    const model = modelKeys.get(norm(row.model));
    if (!model) {
      errors.push({ line: lineNumber, message: `Departamento ${number}: el modelo "${row.model ?? ""}" no existe.` });
      continue;
    }
    const price = parsePrice(row.price);
    if (price == null) {
      errors.push({ line: lineNumber, message: `Departamento ${number}: el precio no es válido.` });
      continue;
    }
    const status = row.status ? normalizeUnitStatus(row.status) : "disponible";
    if (!status) {
      errors.push({ line: lineNumber, message: `Departamento ${number}: el estatus "${row.status}" no existe.` });
      continue;
    }
    seen.set(norm(number), "");
    units.push({ number, floor, model, price, status, view: String(row.view ?? "").trim() });
  }
  return { units, errors };
}

// Llave de un lote dentro de su privada: «3-12» (manzana 3, lote 12) o solo «12» si la privada no usa manzanas. Es la que
// va en ?lote= y la que usan el plano y la tabla del panel, igual que el número de depto en una torre.
export function lotId(block, lot) {
  const b = String(block ?? "").trim();
  const l = String(lot ?? "").trim();
  return b ? `${b}-${l}` : l;
}

const optionalNumber = (value) => {
  if (value == null || String(value).trim() === "") return { value: null };
  const number = parsePrice(value);
  return number == null ? { invalid: true } : { value: number };
};

function parsePrivadaRow(row, modelKeys, seen) {
  const lot = String(row.lot ?? "").trim();
  if (!lot) return { error: "Falta el número de lote." };
  const block = String(row.block ?? "").trim();
  const number = lotId(block, lot);
  const label = block ? `Manzana ${block}, lote ${lot}` : `Lote ${lot}`;
  const section = String(row.section ?? "").trim();
  if (seen.has(norm(number))) {
    // Manzana y lote identifican al lote en toda la privada: si cada etapa vuelve a empezar en la manzana 1, se dice cómo
    // distinguirlas en vez de solo «repetido».
    const earlier = seen.get(norm(number));
    const hint = section && earlier !== section ? ` Si cada etapa empieza otra vez en la manzana 1, escribe la manzana con su etapa (por ejemplo «E2-${block || 1}»).` : "";
    return { error: `${label}: está repetido.${hint}` };
  }
  const rawModel = String(row.model ?? "").trim();
  let model = "";
  if (!LAND_WORDS.has(norm(rawModel))) {
    model = modelKeys.get(norm(rawModel));
    if (!model) return { error: `${label}: el modelo "${rawModel}" no existe.` };
  }
  const price = parsePrice(row.price);
  if (price == null) return { error: `${label}: el precio no es válido.` };
  const status = row.status ? normalizeUnitStatus(row.status) : "disponible";
  if (!status) return { error: `${label}: el estatus "${row.status}" no existe.` };
  const land = optionalNumber(row.land_m2);
  if (land.invalid) return { error: `${label}: los m² de terreno no son válidos.` };
  if (!model && land.value == null) return { error: `${label}: un lote sin casa necesita sus m² de terreno.` };
  const front = optionalNumber(row.front_m);
  const depth = optionalNumber(row.depth_m);
  if (front.invalid || depth.invalid) return { error: `${label}: el frente o el fondo no son válidos.` };
  const place = parsePlanCells(row.plan_x, row.plan_y);
  if (place.invalid) return { error: `${label}: la posición en el plano no es válida (plano_x y plano_y van de 0 a 100).` };
  seen.set(norm(number), section);
  return {
    unit: {
      number,
      block,
      lot,
      model,
      price,
      status,
      land_m2: land.value,
      front_m: front.value,
      depth_m: depth.value,
      view: String(row.view ?? "").trim(),
      corner: isYes(row.corner),
      green_area: isYes(row.green_area),
      ...(section ? { section } : {}),
      ...place.position,
    },
  };
}

// ── Plano de lotificación ──
// Una privada puede traer la imagen del plano que da la constructora (`site_plan`) y cada lote su lugar sobre ella:
// `plan_x` y `plan_y` en % del ancho y del alto de la imagen (0 a 100, con dos decimales). Así el punto queda en su lugar
// a cualquier tamaño de pantalla. Un lote sin lugar no sale en el plano, pero sí en la vista por manzana.
const roundPercent = (value) => Math.round(value * 100) / 100;

export function clampPlanPercent(value) {
  return roundPercent(Math.min(100, Math.max(0, Number(value) || 0)));
}

export function planPosition(unit) {
  if (!unit || blankCell(unit.plan_x) || blankCell(unit.plan_y)) return null;
  const x = Number(unit.plan_x);
  const y = Number(unit.plan_y);
  if (![x, y].every((v) => Number.isFinite(v) && v >= 0 && v <= 100)) return null;
  return { plan_x: roundPercent(x), plan_y: roundPercent(y) };
}

// ¿Hay plano que mostrar? La imagen y al menos un lote ubicado en ella.
export function hasSitePlan(development) {
  return isPrivada(development) && Boolean(development?.site_plan) && (development.units || []).some((u) => planPosition(u));
}

// Al volver a pegar la lista de lotes, cada lote que ya estaba ubicado en el plano conserva su lugar (salvo que la lista
// nueva traiga su propio plano_x/plano_y), para no tener que ubicar otra vez los 40 lotes por cambiar un precio.
export function keepPlanPositions(units, previous = []) {
  const placed = new Map();
  for (const unit of previous) {
    const position = planPosition(unit);
    if (position) placed.set(unit.number, position);
  }
  return units.map((unit) => (planPosition(unit) || !placed.has(unit.number) ? unit : { ...unit, ...placed.get(unit.number) }));
}

function blankCell(value) {
  return value == null || String(value).trim() === "";
}

// plano_x / plano_y de la lista pegada: los dos o ninguno; acepta «12.5», «12,5» o «12.5%».
function parsePlanCells(rawX, rawY) {
  if (blankCell(rawX) && blankCell(rawY)) return { position: {} };
  const read = (value) => {
    const cleaned = String(value ?? "").replace(/[\s%]/g, "").replace(",", ".");
    return /^\d+(\.\d+)?$/.test(cleaned) ? Number(cleaned) : NaN;
  };
  const position = planPosition({ plan_x: read(rawX), plan_y: read(rawY) });
  return position ? { position } : { invalid: true };
}

export function unitsToCsv(units, models = [], kind = "torre") {
  const modelName = new Map(models.map((m) => [m.key, m.name]));
  const quote = (cell) => (String(cell).includes(",") ? `"${cell}"` : cell);
  if (kind === "privada") {
    // Las columnas del plano solo salen si algún lote ya está ubicado: así la lista que se descarga, se edita y se vuelve
    // a pegar no pierde el plano.
    const withPlan = units.some((u) => planPosition(u));
    const withSection = units.some((u) => u.section);
    const header = `manzana,lote,modelo,terreno,frente,fondo,precio,estatus,orientacion,esquina,area_verde${withSection ? ",etapa" : ""}${withPlan ? ",plano_x,plano_y" : ""}`;
    const rows = units.map((u) =>
      [
        u.block || "",
        u.lot,
        u.model ? modelName.get(u.model) || u.model : "terreno",
        u.land_m2 ?? "",
        u.front_m ?? "",
        u.depth_m ?? "",
        u.price,
        u.status,
        u.view || "",
        u.corner ? "si" : "",
        u.green_area ? "si" : "",
        ...(withSection ? [u.section || ""] : []),
        ...(withPlan ? [planPosition(u)?.plan_x ?? "", planPosition(u)?.plan_y ?? ""] : []),
      ]
        .map(quote)
        .join(",")
    );
    return [header, ...rows].join("\n");
  }
  const header = "numero,piso,modelo,precio,estatus,vista";
  const rows = units.map((u) => [u.number, u.floor, modelName.get(u.model) || u.model, u.price, u.status, u.view || ""].map(quote).join(","));
  return [header, ...rows].join("\n");
}

// Unidad + los datos de su modelo (m², recámaras, fotos…). El modelo
// manda en todo lo físico; la unidad solo pone lo que la distingue. En una
// privada, `area_m2` es lo construido (del modelo) y `land_m2` el terreno (del
// lote); un lote sin modelo es «solo terreno» (`land_only`).
export function resolveUnit(development, unit) {
  const model = (development.models || []).find((m) => m.key === unit.model) || null;
  const privada = isPrivada(development);
  return {
    ...unit,
    model_name: model?.name || (privada && !unit.model ? "" : unit.model),
    land_only: privada && !model,
    area_m2: model?.area_m2 ?? null,
    bedrooms: model?.bedrooms ?? null,
    bathrooms: model?.bathrooms ?? null,
    parking: model?.parking ?? null,
    levels: model?.levels ?? null,
    images: model?.images || [],
    plan_image: model?.plan_image || "",
    // Para estimateMonthlyPayment, que espera la forma de una propiedad (en un terreno no aplica la mensualidad).
    type: privada ? (model ? "casa" : "terreno") : "departamento",
  };
}

export function developmentStats(development) {
  const units = development.units || [];
  const models = development.models || [];
  const available = units.filter((u) => u.status === "disponible");
  const prices = available.map((u) => u.price);
  const usedModels = models.filter((m) => units.some((u) => u.model === m.key));
  const areas = usedModels.map((m) => Number(m.area_m2)).filter((n) => n > 0);
  const bedrooms = usedModels.map((m) => m.bedrooms).filter((n) => n != null).map(Number);
  const floors = units.map((u) => u.floor).filter((n) => Number.isFinite(n));
  const lands = units.map((u) => Number(u.land_m2)).filter((n) => n > 0);
  return {
    total: units.length,
    available: available.length,
    reserved: units.filter((u) => u.status === "apartada").length,
    sold: units.filter((u) => u.status === "vendida").length,
    fromPrice: prices.length ? Math.min(...prices) : null,
    toPrice: prices.length ? Math.max(...prices) : null,
    minArea: areas.length ? Math.min(...areas) : null,
    maxArea: areas.length ? Math.max(...areas) : null,
    minBedrooms: bedrooms.length ? Math.min(...bedrooms) : null,
    maxBedrooms: bedrooms.length ? Math.max(...bedrooms) : null,
    floors: floors.length ? Math.max(...floors) : 0,
    minLand: lands.length ? Math.min(...lands) : null,
    maxLand: lands.length ? Math.max(...lands) : null,
    landOnly: isPrivada(development) ? units.filter((u) => !u.model).length : 0,
  };
}

// Por modelo: cuántos quedan y desde cuánto — para las tarjetas de modelos.
export function modelStats(development) {
  return (development.models || []).map((model) => {
    const units = (development.units || []).filter((u) => u.model === model.key);
    const available = units.filter((u) => u.status === "disponible");
    return {
      model,
      total: units.length,
      available: available.length,
      fromPrice: available.length ? Math.min(...available.map((u) => u.price)) : null,
    };
  });
}

// Pisos de arriba hacia abajo, como se ve el edificio; dentro de cada piso,
// los departamentos por número.
export function groupUnitsByFloor(units) {
  const byFloor = new Map();
  for (const unit of units) {
    if (!byFloor.has(unit.floor)) byFloor.set(unit.floor, []);
    byFloor.get(unit.floor).push(unit);
  }
  return [...byFloor.entries()]
    .sort((a, b) => b[0] - a[0])
    .map(([floor, list]) => ({
      floor,
      units: list.slice().sort((a, b) => byNumber(a.number, b.number)),
    }));
}

// Privadas: una fila por manzana (1, 2, 3… en orden) y, dentro, los lotes por número. Los lotes sin manzana quedan en una
// fila con `block` vacío (privadas chicas que solo numeran lotes).
export function groupUnitsByBlock(units) {
  const byBlock = new Map();
  for (const unit of units) {
    const block = String(unit.block ?? "").trim();
    if (!byBlock.has(block)) byBlock.set(block, []);
    byBlock.get(block).push(unit);
  }
  return [...byBlock.entries()]
    .sort((a, b) => byNumber(a[0], b[0]))
    .map(([block, list]) => ({
      block,
      units: list.slice().sort((a, b) => byNumber(a.lot ?? a.number, b.lot ?? b.number)),
    }));
}

// Las manzanas de una privada agrupadas por etapa («Etapa 1», «Etapa 2»…), en orden. Una manzana pertenece a una sola
// etapa (el CSV no deja repetirla), así que basta con la etapa de su primer lote. Sin etapas sale un solo grupo con
// section "".
export function groupBlocksBySection(units) {
  const bySection = new Map();
  for (const group of groupUnitsByBlock(units)) {
    const section = String(group.units[0]?.section ?? "").trim();
    if (!bySection.has(section)) bySection.set(section, []);
    bySection.get(section).push(group);
  }
  return [...bySection.entries()].sort((a, b) => byNumber(a[0], b[0])).map(([section, blocks]) => ({ section, blocks }));
}

export const EMPTY_UNIT_FILTERS = {
  model: "",
  bedrooms: "",
  status: "disponible",
  floorFrom: "",
  block: "",
  section: "",
  minLand: "",
  premium: false,
  maxPrice: "",
  sortBy: "floor_desc",
};

export const UNIT_SORT_OPTIONS = {
  torre: ["floor_desc", "floor_asc", "price_asc", "price_desc"],
  privada: ["lot_asc", "price_asc", "price_desc", "land_desc"],
};

// Filtros vacíos según el tipo: en una privada se ordena por manzana y lote, no por piso.
export function emptyUnitFilters(kind = "torre") {
  return { ...EMPTY_UNIT_FILTERS, sortBy: UNIT_SORT_OPTIONS[kind === "privada" ? "privada" : "torre"][0] };
}

const byLot = (a, b) => byNumber(a.section, b.section) || byNumber(a.block, b.block) || byNumber(a.lot ?? a.number, b.lot ?? b.number);

const UNIT_SORTERS = {
  floor_desc: (a, b) => b.floor - a.floor || byNumber(a.number, b.number),
  floor_asc: (a, b) => a.floor - b.floor || byNumber(a.number, b.number),
  lot_asc: byLot,
  price_asc: (a, b) => a.price - b.price,
  price_desc: (a, b) => b.price - a.price,
  land_desc: (a, b) => (Number(b.land_m2) || 0) - (Number(a.land_m2) || 0) || byLot(a, b),
};

const blank = (value) => value === "" || value == null;

export function filterUnits(development, filters = EMPTY_UNIT_FILTERS) {
  const resolved = (development.units || []).map((unit) => resolveUnit(development, unit));
  const sorter = UNIT_SORTERS[filters.sortBy] || (isPrivada(development) ? UNIT_SORTERS.lot_asc : UNIT_SORTERS.floor_desc);
  return resolved
    .filter((u) => !filters.model || (filters.model === LAND_ONLY ? u.land_only : u.model === filters.model))
    .filter((u) => !filters.status || u.status === filters.status)
    .filter((u) => blank(filters.bedrooms) || (u.bedrooms ?? -Infinity) >= Number(filters.bedrooms))
    .filter((u) => blank(filters.floorFrom) || u.floor >= Number(filters.floorFrom))
    .filter((u) => blank(filters.block) || String(u.block ?? "") === String(filters.block))
    .filter((u) => blank(filters.section) || String(u.section ?? "") === String(filters.section))
    .filter((u) => blank(filters.minLand) || (Number(u.land_m2) || 0) >= Number(filters.minLand))
    .filter((u) => !filters.premium || u.corner || u.green_area)
    .filter((u) => !filters.maxPrice || u.price <= Number(filters.maxPrice))
    .sort(sorter);
}

// Amenidades típicas que el panel ofrece agregar con un clic. Van en español porque son texto que se publica tal cual.
export const AMENITY_SUGGESTIONS = {
  privada: [
    "Acceso controlado con caseta 24 h",
    "Barda perimetral",
    "Áreas verdes",
    "Casa club",
    "Alberca",
    "Juegos infantiles",
    "Asadores",
    "Gimnasio",
    "Cancha deportiva",
    "Andador",
  ],
  torre: [
    "Elevador",
    "Seguridad 24 h",
    "Estacionamiento techado",
    "Gimnasio",
    "Roof garden",
    "Alberca",
    "Salón de eventos",
    "Área de lavado",
  ],
};

// Las sugerencias que aún no están en la lista de amenidades (sin importar mayúsculas ni acentos).
export function pendingAmenitySuggestions(kind, amenitiesText) {
  const present = new Set(String(amenitiesText || "").split("\n").map(norm).filter(Boolean));
  const list = AMENITY_SUGGESTIONS[kind === "privada" ? "privada" : "torre"];
  return list.filter((amenity) => !present.has(norm(amenity)));
}

// Agrega una amenidad al final del texto (una por renglón), sin dejar renglones vacíos de por medio.
export function appendAmenity(amenitiesText, amenity) {
  const lines = String(amenitiesText || "").split("\n");
  while (lines.length > 0 && lines[lines.length - 1].trim() === "") lines.pop();
  return [...lines, amenity].join("\n");
}

// Créditos que acepta un desarrollo, en orden y sin valores desconocidos.
export function acceptedCredits(development) {
  const accepted = development?.accepted_credits || [];
  return DEVELOPMENT_CREDITS.filter((credit) => accepted.includes(credit));
}

// Etapas o secciones de una privada («Etapa 1», «Etapa 2»…), en orden, para el filtro «Etapa» y para agrupar el plano por
// manzana. Vacío si la privada no usa etapas.
export function developmentSections(development) {
  const sections = new Set((development?.units || []).map((u) => String(u.section ?? "").trim()).filter(Boolean));
  return [...sections].sort((a, b) => byNumber(a, b));
}

// Dónde está un lote, en palabras: «manzana 3, Etapa 2» (para textos de WhatsApp y etiquetas).
function lotPlace(unit) {
  return [unit.block ? `manzana ${unit.block}` : null, unit.section || null].filter(Boolean).join(", ");
}

// Manzanas de una privada, en orden, para el filtro «Manzana»; con `section`, solo las de esa etapa.
export function developmentBlocks(development, section = "") {
  return groupBlocksBySection(development.units || [])
    .filter((group) => !section || group.section === section)
    .flatMap((group) => group.blocks.map((b) => b.block))
    .filter(Boolean);
}

export function unitLabel(development, unit) {
  if (isPrivada(development)) {
    const place = lotPlace(unit);
    return `${development.name} · Lote ${unit.lot ?? unit.number}${place ? ` (${place})` : ""}`;
  }
  return `${development.name} · Depto. ${unit.number}`;
}

// Mensaje de WhatsApp ya escrito: menciona la torre, el depto y el modelo (o
// la privada, la manzana, el lote y el modelo) para que quien conteste sepa de
// qué se trata sin preguntar. `url` es opcional.
// `planName` (opcional): la forma de pago que la persona estaba viendo en la ficha.
export function unitWhatsappText(development, unit, url, planName) {
  let line;
  if (isPrivada(development)) {
    const where = `el lote ${unit.lot ?? unit.number}${unit.block ? ` de la manzana ${unit.block}` : ""}${unit.section ? `, ${unit.section}` : ""}`;
    const what = unit.model ? `modelo ${unit.model_name || unit.model}` : "solo terreno";
    line = `Hola, me interesa ${where} (${what}) de ${development.name}.`;
  } else {
    line = `Hola, me interesa el departamento ${unit.number} (piso ${unit.floor}, modelo ${unit.model_name || unit.model}) de ${development.name}.`;
  }
  const lines = [line];
  if (planName) lines.push(`Me interesa la forma de pago «${planName}».`);
  if (url) lines.push(url);
  return lines.join("\n");
}

export function developmentWhatsappText(development, url) {
  const lines = [
    isPrivada(development)
      ? `Hola, quiero información de las casas y lotes de ${development.name}.`
      : `Hola, quiero información de los departamentos de ${development.name}.`,
  ];
  if (url) lines.push(url);
  return lines.join("\n");
}

// ── Textos para buscadores y vistas previas de enlaces (525, 526) ──
// En español: los usa middleware.js, que arma la vista previa de WhatsApp o Facebook en el servidor y no tiene i18n. La página
// arma los mismos textos con sus traducciones (Development.jsx).

const SEO_MAX = 160;
const pesos = (n) => numberFormat("es-MX", { style: "currency", currency: "MXN", maximumFractionDigits: 0 }).format(Number(n) || 0);

// Agrega frases mientras quepan en ~160 caracteres (lo que muestra Google); la primera siempre va.
export function fitSeoText(parts, max = SEO_MAX) {
  let text = "";
  for (const part of parts.filter(Boolean)) {
    const next = text ? `${text} ${part}` : part;
    if (text && next.length > max) break;
    text = next;
  }
  return text;
}

// «Privada Los Encinos: privada residencial en Torreón. Casas y lotes desde $1,135,000; 21 de 40 lotes disponibles. Entrega: junio 2027.»
// Antes la descripción era solo el lema (60–70 caracteres) y la vista previa decía «Departamentos en desarrollo» también en una privada.
// ¿Queda algún lote SIN casa a la venta? Solo entonces se anuncia «Casas y lotes» (un terreno vendido no se ofrece).
export const sellsLand = (development) => isPrivada(development) && (development.units || []).some((u) => !u.model && u.status === "disponible");

export function developmentSeoDescription(development) {
  const privada = isPrivada(development);
  const stats = developmentStats(development);
  const zone = String(development.zone || "").trim();
  const what = privada ? "privada residencial" : "torre de departamentos";
  const intro = `${development.name}: ${what}${zone ? ` en ${zone}` : ""}.`;
  let offer = null;
  if (stats.fromPrice != null) {
    const goods = privada ? (sellsLand(development) ? "Casas y lotes" : "Casas") : "Departamentos";
    const units = privada ? "lotes" : "departamentos";
    offer = `${goods} desde ${pesos(stats.fromPrice)}; ${stats.available} de ${stats.total} ${units} disponibles.`;
  }
  const delivery = development.delivery_date ? `Entrega: ${formatDeliveryDate(development.delivery_date)}.` : null;
  const tagline = String(development.tagline || "").trim();
  return fitSeoText([intro, offer, delivery, tagline && /[.!?]$/.test(tagline) ? tagline : tagline ? `${tagline}.` : null]);
}

// Unidad de la dirección (?lote=2-6 en una privada, ?depto=801 en una torre; se acepta también el del otro tipo). null si no está.
export function unitFromParams(development, params) {
  const number = params.get(isPrivada(development) ? "lote" : "depto") || params.get(isPrivada(development) ? "depto" : "lote");
  if (!number) return null;
  const raw = (development.units || []).find((u) => u.number === number);
  return raw ? resolveUnit(development, raw) : null;
}

// Título y descripción de UNA unidad, para el enlace que se comparte por WhatsApp: «Lote 6, manzana 2 · Privada Los Encinos» y
// «Modelo Roble · 126 m² de terreno · 148 m² construidos · 3 recámaras · Disponible: $3,040,000».
export function unitSeoText(development, unit) {
  const privada = isPrivada(development);
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const name = privada
    ? `Lote ${unit.lot ?? unit.number}${unit.block ? `, manzana ${unit.block}` : ""}`
    : `Depto. ${unit.number}${unit.floor != null ? `, piso ${unit.floor}` : ""}`;
  // Los modelos se suelen llamar ya «Modelo Roble»: no se repite la palabra.
  const model = unit.model_name ? (/^modelo\b/i.test(unit.model_name) ? unit.model_name : `Modelo ${unit.model_name}`) : null;
  const details = [
    privada && unit.land_only ? "Solo terreno" : model,
    privada && unit.land_m2 != null ? `${unit.land_m2} m² de terreno` : null,
    unit.area_m2 != null ? `${unit.area_m2} m²${privada ? " construidos" : ""}` : null,
    unit.bedrooms != null ? plural(Number(unit.bedrooms), "recámara", "recámaras") : null,
    unit.status === "disponible" ? `Disponible: ${pesos(unit.price)}` : unit.status === "apartada" ? "Apartado" : "Vendido",
  ].filter(Boolean);
  const where = String(development.zone || "").trim();
  return {
    title: `${name} · ${development.name}`,
    description: fitSeoText([`${details.join(" · ")}.`, where ? `${development.name}, ${where}.` : null]),
  };
}

// Validación del formulario del admin: devuelve un objeto campo → mensaje
// (vacío si todo está bien). Los textos son llaves de i18n.
export function validateDevelopment(data) {
  const errors = {};
  if (!String(data.name ?? "").trim()) errors.name = "required";
  if (!String(data.developer_name ?? "").trim()) errors.developer_name = "required";
  if (!String(data.zone ?? "").trim()) errors.zone = "required";
  if (!blank(data.maintenance_fee) && !(Number(data.maintenance_fee) >= 0)) errors.maintenance_fee = "maintenanceInvalid";
  const paymentProblem = paymentPlansProblem(data);
  if (paymentProblem) errors.payment_plans = paymentProblem;
  const keys = new Set();
  for (const model of data.models || []) {
    if (!String(model.name ?? "").trim() || !String(model.key ?? "").trim()) {
      errors.models = "modelIncomplete";
      break;
    }
    if (keys.has(model.key)) {
      errors.models = "modelDuplicate";
      break;
    }
    keys.add(model.key);
  }
  // En una privada un lote sin modelo es «solo terreno»; en una torre todo depto necesita su modelo.
  const landAllowed = data.kind === "privada";
  const unitModelMissing = (data.units || []).some((u) => !(landAllowed && !u.model) && !keys.has(u.model));
  if (unitModelMissing) errors.units = "unitModelMissing";
  return errors;
}

// Slug de URL con guiones ("Torre Aurora" → "torre-aurora"); mismo criterio que el resto (lib/slug.js).
export function developmentSlug(name) {
  return urlSlug(name) || "desarrollo";
}

// Llave técnica de un modelo a partir de su nombre ("Modelo B" → "modelo-b").
export function modelKeyFromName(name) {
  return developmentSlug(name);
}

// Sube las fotos nuevas del formulario y las junta con las que ya existían.
// `upload(files)` lo pone cada backend (data URLs en modo demo, Storage en
// Supabase) y devuelve las URLs en el mismo orden; así la lógica de qué foto
// va dónde vive aquí una sola vez.
export async function resolveDevelopmentMedia(data, upload) {
  const one = async (file, existing) => (file ? (await upload([file]))[0] : existing || "");
  const hero_image = await one(data.heroFile, data.existingHero);
  const developer_logo = await one(data.logoFile, data.existingLogo);
  const images = [...(data.existingImages || []), ...(await upload(data.imageFiles || []))];
  const models = {};
  for (const model of data.models || []) {
    models[model.key] = {
      images: [...(model.existingImages || []), ...(await upload(model.imageFiles || []))],
      plan_image: await one(model.planFile, model.existingPlan),
    };
  }
  const site_plan = await one(data.sitePlanFile, data.existingSitePlan);
  return { hero_image: hero_image || images[0] || "", developer_logo, images, models, site_plan };
}

const numOrNull = (value) => (value === "" || value == null || Number.isNaN(Number(value)) ? null : Number(value));

// Lo que se guarda en la tabla/almacén: textos recortados, números como
// números y las fotos ya resueltas. Sin slug ni id — eso lo pone el backend.
export function buildDevelopmentPayload(data, media) {
  const kind = DEVELOPMENT_KINDS.includes(data.kind) ? data.kind : "torre";
  const privada = kind === "privada";
  return {
    kind,
    name: data.name.trim(),
    tagline: data.tagline?.trim() || null,
    description: data.description?.trim() || null,
    zone: data.zone.trim(),
    address: data.address?.trim() || null,
    lat: numOrNull(data.lat),
    lng: numOrNull(data.lng),
    stage: DEVELOPMENT_STAGES.includes(data.stage) ? data.stage : "preventa",
    delivery_date: data.delivery_date?.trim() || null,
    developer_name: data.developer_name.trim(),
    developer_logo: media.developer_logo || null,
    hero_image: media.hero_image || null,
    images: media.images,
    amenities: (data.amenities || []).map((a) => String(a).trim()).filter(Boolean),
    models: (data.models || []).map((model) => ({
      key: model.key,
      name: model.name.trim(),
      area_m2: numOrNull(model.area_m2),
      bedrooms: numOrNull(model.bedrooms),
      bathrooms: numOrNull(model.bathrooms),
      parking: numOrNull(model.parking),
      ...(privada ? { levels: numOrNull(model.levels) } : {}),
      description: model.description?.trim() || null,
      images: media.models[model.key]?.images || [],
      plan_image: media.models[model.key]?.plan_image || null,
    })),
    units: (data.units || []).map((u) =>
      privada
        ? {
            number: lotId(u.block, u.lot ?? u.number),
            block: String(u.block ?? "").trim(),
            lot: String(u.lot ?? u.number).trim(),
            model: u.model || "",
            price: Number(u.price),
            status: u.status,
            land_m2: numOrNull(u.land_m2),
            front_m: numOrNull(u.front_m),
            depth_m: numOrNull(u.depth_m),
            view: u.view || "",
            corner: Boolean(u.corner),
            green_area: Boolean(u.green_area),
            ...(String(u.section ?? "").trim() ? { section: String(u.section).trim() } : {}),
            ...planPosition(u),
          }
        : {
            number: String(u.number),
            floor: Number(u.floor),
            model: u.model,
            price: Number(u.price),
            status: u.status,
            view: u.view || "",
          }
    ),
    // El plano de lotificación solo existe en una privada; una torre lo guarda vacío.
    site_plan: (privada && media.site_plan) || null,
    // Cuota de mantenimiento mensual (torre o privada) y créditos que acepta, en el orden de DEVELOPMENT_CREDITS.
    maintenance_fee: numOrNull(data.maintenance_fee) != null && Number(data.maintenance_fee) > 0 ? Number(data.maintenance_fee) : null,
    accepted_credits: DEVELOPMENT_CREDITS.filter((credit) => (data.accepted_credits || []).includes(credit)),
    ...paymentFields(data),
    disclaimer: data.disclaimer?.trim() || null,
    published: Boolean(data.published),
  };
}

// 973: video, recorrido virtual y folleto (migración 0173). Solo enlaces https; se abren en su propio sitio.
export const DEVELOPMENT_LINKS = ["video_url", "tour_url", "brochure_url"];
export const developmentLinks = (data) => Object.fromEntries(DEVELOPMENT_LINKS.map((key) => [key, videoLink(data[key])?.url ?? null]));

// 974: datos para guardar una copia en borrador de un desarrollo: mismas fotos y modelos, unidades otra vez disponibles.
export function developmentCopy(development, name) {
  return {
    ...development,
    name,
    published: false,
    existingHero: development.hero_image || "",
    existingLogo: development.developer_logo || "",
    existingImages: development.images || [],
    existingSitePlan: development.site_plan || "",
    models: (development.models || []).map((m) => ({ ...m, existingImages: m.images || [], existingPlan: m.plan_image || "" })),
    units: (development.units || []).map((u) => ({ ...u, status: "disponible" })),
  };
}
