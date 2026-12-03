// 412: qué propiedades vendidas ya cumplieron el plazo para archivarse. Misma regla que la función `ventas_por_archivar` de la base
// (migración 0134): la fecha es la de la venta registrada; sin venta registrada, la última vez que cambió la propiedad.
// Funciones puras (el modo demo las usa y una prueba las mantiene iguales al SQL).
const DAY = 86400000;

export function soldToArchive(properties, ventas, days, now = Date.now()) {
  const soldOn = new Map((ventas || []).map((v) => [v.property_id, v.fecha_venta]));
  const limit = new Date(now - days * DAY).toISOString().slice(0, 10);
  return (properties || []).filter((p) => {
    if (p.status !== "vendida" || !p.active || p.deleted_at) return false;
    const date = soldOn.get(p.id) || String(p.updated_at || p.created_at || "").slice(0, 10);
    return Boolean(date) && date < limit;
  });
}
