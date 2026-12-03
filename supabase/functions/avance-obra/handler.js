// Avance de obra que ve el cliente por un enlace privado (/avance/<token>; auditoría 451, migración 0153). Las fotos viven en un
// bucket PRIVADO, así que esta función (service role) valida el enlace y devuelve URLs firmadas de corta duración. Comparte SOLO
// las fotos de avance con su nota y fecha, y el nombre del proyecto: nunca recibos, materiales, montos ni notas internas.
// La lógica está aquí, con las dependencias inyectadas, para probarla sin Deno.

export const TOKEN_RE = /^[0-9a-f]{32}$/;
export const SIGNED_URL_SECONDS = 3600;
export const MAX_ENTRIES = 200;

// Estado de un enlace: "ok" | "expired" | "revoked" | "missing".
export function linkState(link, now = Date.now()) {
  if (!link) return "missing";
  if (link.revoked_at) return "revoked";
  const expires = new Date(link.expires_at).getTime();
  if (!Number.isFinite(expires) || expires <= now) return "expired";
  return "ok";
}

// Lo único que sale de una entrada de la bitácora: fecha, nota y la ruta de la foto (que aquí mismo se cambia por una URL firmada).
export function shareableEntries(entries) {
  return (entries || [])
    .filter((e) => e && e.entry_type === "avance" && e.file_path)
    .sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)))
    .slice(-MAX_ENTRIES)
    .map((e) => ({ id: e.id, created_at: e.created_at, note: e.note || null, file_path: e.file_path }));
}

// → { status, body }. Dependencias: getLink(token) → fila o null; getProject(id) → { name } o null;
// getEntries(projectId) → entradas de la bitácora; sign(paths) → URLs firmadas en el mismo orden (null si una falla).
export async function handleAvance({ token } = {}, { getLink, getProject, getEntries, sign, now = Date.now() }) {
  const clean = String(token ?? "").trim();
  if (!TOKEN_RE.test(clean)) return { status: 400, body: { error: "invalid_token" } };
  const link = await getLink(clean);
  const state = linkState(link, now);
  // Enlace inexistente, vencido o revocado se contestan igual: no se revela cuál fue.
  if (state !== "ok") return { status: 404, body: { error: "not_found" } };
  const project = await getProject(link.remodel_project_id);
  if (!project) return { status: 404, body: { error: "not_found" } };

  const picked = shareableEntries(await getEntries(link.remodel_project_id));
  const urls = picked.length ? await sign(picked.map((e) => e.file_path)) : [];
  const entries = picked.map((e, i) => ({ id: e.id, created_at: e.created_at, note: e.note, url: urls[i] || null })).filter((e) => e.url);
  return {
    status: 200,
    body: { project: { name: project.name }, expires_at: link.expires_at, entries },
  };
}
