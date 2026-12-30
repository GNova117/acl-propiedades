// 695: posición del mapa de un listado, para volver a ella al regresar de una ficha. Vale media hora y por dirección.
const KEY = "acl_map_view";
const MAX_AGE_MS = 30 * 60_000;

export function saveMapView(key, view, now = Date.now()) {
  if (!key) return;
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ key, at: now, ...view }));
  } catch {
    /* sin almacenamiento */
  }
}

export function readMapView(key, now = Date.now()) {
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY) || "null");
    if (!saved || saved.key !== key || now - saved.at > MAX_AGE_MS) return null;
    return Array.isArray(saved.center) && saved.center.every(Number.isFinite) ? { center: saved.center, zoom: saved.zoom, ids: saved.ids } : null;
  } catch {
    return null;
  }
}
