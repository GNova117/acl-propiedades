// 1203: el navegador avisa aquí cuando bloquea algo por las reglas de seguridad (CSP). Solo se anota en los registros de
// Vercel (Logs, buscar «csp-report»): sin base de datos ni datos de quien visita.
const MAX_BYTES = 8 * 1024;

async function readBody(req) {
  if (typeof req.body === "string") return req.body.slice(0, MAX_BYTES);
  if (req.body && typeof req.body === "object" && !Buffer.isBuffer(req.body)) return JSON.stringify(req.body).slice(0, MAX_BYTES);
  if (Buffer.isBuffer(req.body)) return req.body.subarray(0, MAX_BYTES).toString("utf8");
  let out = "";
  for await (const chunk of req) {
    out += chunk;
    if (out.length >= MAX_BYTES) break;
  }
  return out.slice(0, MAX_BYTES);
}

// Sin la consulta ni los códigos de las direcciones privadas (/firmar/<código>, /documentos/<código>…).
const clean = (value) =>
  String(value || "")
    .split(/[?#]/)[0]
    .replace(/\/(firmar|documentos|informe|avance|visita|opinion|seleccion|registro)\/[^/]+/, "/$1/…")
    .replace(/[\r\n]+/g, " ")
    .slice(0, 200);

export function summarizeReport(text) {
  try {
    const report = JSON.parse(text)?.["csp-report"];
    if (!report) return null;
    return { directive: clean(report["effective-directive"] || report["violated-directive"]), blocked: clean(report["blocked-uri"]), page: clean(report["document-uri"]), mode: clean(report.disposition) };
  } catch {
    return null;
  }
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.status(405).send("Method not allowed");
    return;
  }
  const summary = summarizeReport(await readBody(req));
  if (summary) console.warn("csp-report", JSON.stringify(summary));
  res.status(204).end();
}
