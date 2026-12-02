// 454 y 412: papelera y archivo de propiedades (migración 0132). Una propiedad en la papelera (`deleted_at`) o archivada (`archived_at`)
// queda inactiva, así que el público no la ve; el panel las separa del listado normal y permite restaurarlas.
// Funciones puras para que el modo demo y Supabase usen la misma regla.

export const isTrashed = (property) => Boolean(property?.deleted_at);
export const isArchived = (property) => Boolean(property?.archived_at) && !property?.deleted_at;

// → "papelera" | "archivada" | "normal"
export const propertyShelf = (property) => (isTrashed(property) ? "papelera" : isArchived(property) ? "archivada" : "normal");

// Lo que se guarda al mandar a la papelera, restaurar o archivar (el modo demo y Supabase escriben lo mismo).
export const trashPatch = (now = new Date()) => ({ active: false, deleted_at: now.toISOString() });
// Restaurar vuelve la propiedad como inactiva (borrador): quien la restaura decide cuándo publicarla.
export const restorePatch = () => ({ active: false, deleted_at: null, archived_at: null });
export const archivePatch = (now = new Date()) => ({ active: false, archived_at: now.toISOString() });

// ¿Cuántos días lleva en la papelera? (para decir «borrada hace 12 días»)
export function daysInTrash(property, now = Date.now()) {
  const at = Date.parse(property?.deleted_at || "");
  return Number.isFinite(at) ? Math.max(0, Math.floor((now - at) / 86400000)) : null;
}

// Qué ve cada pantalla: el listado normal oculta lo que está en la papelera; «papelera» muestra solo eso.
export function visibleInShelf(property, shelf = "normal") {
  if (shelf === "papelera") return isTrashed(property);
  if (shelf === "archivadas") return isArchived(property);
  return !isTrashed(property);
}
