// Los filtros con los que se dejó una lista del panel, para regresar a ella igual después de guardar (952).
const key = (path) => `acl:list-query:${path}`;

export function saveListQuery(path, query) {
  try {
    sessionStorage.setItem(key(path), query);
  } catch {
    // Sin almacenamiento (modo privado): se regresa a la lista sin filtros.
  }
}

export function lastListQuery(path) {
  try {
    const query = sessionStorage.getItem(key(path));
    return query ? `?${query}` : "";
  } catch {
    return "";
  }
}
