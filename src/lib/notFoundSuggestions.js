import { capPerType } from "./propertyBadges";

// 619: qué sugerir en la página 404. Si la dirección habla de un tipo («/terrenos-en-lerdo», «/nave/…»), de ese; si no, variado.
const HINTS = [
  [/terreno|lote/, (p) => p.type === "terreno"],
  [/nave|bodega|industrial/, (p) => p.type === "nave_industrial"],
  [/local|comercial|oficina/, (p) => p.type === "local_comercial"],
  [/depa|departamento/, (p) => p.type === "departamento"],
  [/casa/, (p) => p.type === "casa"],
  [/renta/, (p) => p.operation_type === "renta"],
];

export function suggestForPath(pool, pathname, limit = 3) {
  const list = (pool || []).filter((p) => p.status === "disponible");
  const hint = HINTS.find(([re]) => re.test(String(pathname || "").toLowerCase()));
  const matching = hint ? list.filter(hint[1]) : [];
  return (matching.length ? matching : capPerType(list, 1)).slice(0, limit);
}
