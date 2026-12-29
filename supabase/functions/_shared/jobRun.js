// 1217: anota cuándo funcionó por última vez cada envío programado (tabla job_runs), para que el panel lo diga. Anotar nunca
// puede tumbar un envío: si la tabla no existe todavía o la escritura falla, se ignora.

// ¿La respuesta cuenta como «funcionó»? Sin error, fuera de una vista previa y, si hubo envíos, al menos uno salió.
export function succeeded(status, body) {
  if (status < 200 || status >= 300) return false;
  if (!body || body.error || body.ok === false || body.html) return false;
  if (String(body.skipped || "").startsWith("fuera de horario")) return false; // de noche no se intenta nada
  const results = Object.values(body.results || {}).map(String);
  return results.includes("enviado") || !results.some((r) => /^(error|no se pudo)/.test(r));
}

async function recordRun(job) {
  const env = globalThis.Deno.env;
  const key = env.get("SUPABASE_SERVICE_ROLE_KEY");
  await fetch(`${env.get("SUPABASE_URL")}/rest/v1/job_runs`, {
    method: "POST",
    headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json", Prefer: "resolution=merge-duplicates" },
    body: JSON.stringify({ job, last_ok_at: new Date().toISOString() }),
  });
}

export function withRunLog(job, handler, record = recordRun) {
  return async (req) => {
    const res = await handler(req);
    try {
      if (succeeded(res.status, await res.clone().json())) await record(job);
    } catch {
      /* respuesta sin JSON o no se pudo anotar */
    }
    return res;
  };
}
