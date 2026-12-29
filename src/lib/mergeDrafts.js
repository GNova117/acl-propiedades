// Precios que se escriben en varias filas y se guardan de una en una (Zonas y precios, mano de obra): al volver a leer los
// datos se conserva lo escrito y sin guardar (1053, 1054). `base` es lo que se leyó la vez anterior: una fila que sigue igual
// que en `base` no se tocó y toma el valor nuevo.
const key = (value) =>
  value && typeof value === "object"
    ? JSON.stringify(Object.keys(value).sort().map((k) => [k, String(value[k] ?? "")]))
    : String(value ?? "");

export function mergeDrafts(drafts, base, fresh) {
  return Object.fromEntries(
    Object.entries(fresh).map(([id, value]) => {
      const draft = drafts[id];
      const edited = draft !== undefined && key(draft) !== key(base[id]);
      return [id, edited ? draft : value];
    }),
  );
}
