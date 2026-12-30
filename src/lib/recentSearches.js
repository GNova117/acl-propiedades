// 643: las últimas búsquedas del listado, guardadas solo en este navegador, para volver a ellas desde la portada.
const KEY = "acl_recent_searches";
export const MAX_RECENT_SEARCHES = 3;

export function readRecentSearches() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || "[]");
    return Array.isArray(saved) ? saved.filter((s) => typeof s?.url === "string" && s.url.startsWith("/") && typeof s.label === "string") : [];
  } catch {
    return [];
  }
}

export function addRecentSearch({ url, label }) {
  if (!url || !label) return;
  try {
    const rest = readRecentSearches().filter((s) => s.url !== url && s.label !== label);
    localStorage.setItem(KEY, JSON.stringify([{ url, label }, ...rest].slice(0, MAX_RECENT_SEARCHES)));
  } catch {
    /* sin almacenamiento */
  }
}
