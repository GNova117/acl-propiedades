// Lo que hace la función `expediente-compartido` (auditoría 1122), sin Deno ni Supabase para poder probarlo.
export const TOKEN_RE = /^[a-f0-9]{64}$/;
export const SIGNED_URL_SECONDS = 600;

export async function handleShare({ token, code } = {}, { open, getClient, getDocuments, sign }) {
  const clean = String(token ?? "").trim();
  const digits = String(code ?? "").trim();
  if (!TOKEN_RE.test(clean) || !/^\d{6}$/.test(digits)) return { status: 400, body: { error: "invalid_request" } };
  const result = await open(clean, digits);
  if (!result || result.error) {
    const error = result?.error || "not_found";
    return { status: error === "not_found" ? 404 : 403, body: { error } };
  }
  const client = await getClient(result.client_id);
  // Un cliente enviado a la papelera deja de compartirse.
  if (!client || client.deleted_at) return { status: 404, body: { error: "not_found" } };
  const docs = await getDocuments(result.client_id);
  const urls = docs.length ? await sign(docs.map((d) => d.file_path)) : [];
  const documents = docs.map((d, i) => ({ id: d.id, doc_type: d.doc_type, captured_at: d.captured_at, url: urls[i] || null })).filter((d) => d.url);
  return { status: 200, body: { client: { name: client.name }, expires_at: result.expires_at, documents } };
}
