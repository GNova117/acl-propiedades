// «Solo mis propiedades» (461) para un asesor: lo que eligió se recuerda en este dispositivo; si nunca lo ha tocado, viene
// encendido cuando tiene propiedades asignadas (así abre con lo suyo, y no con una lista vacía si aún no tiene ninguna).
const keyFor = (advisorId) => `acl_props_only_mine:${advisorId}`;

// true / false si la persona ya eligió; null si nunca lo ha tocado (o no hay almacenamiento).
export function loadOnlyMine(advisorId) {
  if (!advisorId) return null;
  try {
    const raw = localStorage.getItem(keyFor(advisorId));
    return raw === "1" ? true : raw === "0" ? false : null;
  } catch {
    return null;
  }
}

export function saveOnlyMine(advisorId, value) {
  if (!advisorId) return;
  try {
    localStorage.setItem(keyFor(advisorId), value ? "1" : "0");
  } catch {
    /* sin almacenamiento: vale mientras la pantalla siga abierta */
  }
}

// Sin asesor vinculado (la oficina) el filtro no existe; con asesor, manda lo elegido y si no, «tiene propiedades».
export function effectiveOnlyMine({ advisorId, pref, ownCount }) {
  if (!advisorId) return false;
  return pref ?? ownCount > 0;
}
