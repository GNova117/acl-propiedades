// La API de Supabase devuelve como mucho 1000 filas por consulta, sin avisar que faltan. `fetchAllRows` pide por páginas hasta
// traerlas todas (lo mismo que `fetchAll` del sitio, src/lib/backend/supabase/shared.js).
// `buildQuery` devuelve la consulta lista, con un orden que no empate (terminar en `.order("id")`); se llama una vez por página.
// Si una página falla, lanza el error: una lista a medias es peor que no correr (p. ej. repetiría avisos ya enviados).
export const PAGE_SIZE = 1000;

export async function fetchAllRows(buildQuery) {
  const rows = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await buildQuery().range(from, from + PAGE_SIZE - 1);
    if (error) throw new Error(error.message || String(error));
    rows.push(...(data || []));
    if (!data || data.length < PAGE_SIZE) return rows;
  }
}
