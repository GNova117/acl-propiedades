// Resumen diario por correo (auditoría 1159). Funciones puras: se prueban con vitest y las usa index.ts en Deno.
// Solo lleva CUENTAS, nunca nombres ni datos de clientes: el correo puede quedarse en cualquier bandeja y cada quien ve el
// detalle en el panel, con sus permisos.
import { renderEmail } from "../_shared/emailLayout.js";

export const EMAIL_DIGEST_ID = "email_digest";

export const wantsDigest = (prefRows) => (prefRows || []).filter((r) => (r.muted || []).includes(EMAIL_DIGEST_ID)).map((r) => String(r.email || "").trim().toLowerCase()).filter(Boolean);

// `sections`: apartados del rol. `advisorId`: ficha de asesor ligada al acceso (o null). `rows`: lo leído de la base.
export function countsFor({ sections = [], advisorId = null }, { messages = [], prospects = [], intakes = [], followUps = [], appointments = [] }) {
  const has = (s) => sections.includes(s);
  const mine = (r) => Boolean(advisorId) && r.advisor_id === advisorId;
  return [
    { id: "messages", n: has("mensajes") ? messages.length : 0, label: "mensajes nuevos" },
    { id: "prospects", n: has("prospectos") ? prospects.length : 0, label: "prospectos nuevos" },
    { id: "intakes", n: has("clientes") ? intakes.length : 0, label: "registros de clientes recibidos" },
    { id: "followups", n: followUps.filter(mine).length, label: "seguimientos tuyos para hoy o atrasados" },
    { id: "appointments", n: appointments.filter(mine).length, label: "citas tuyas para hoy" },
  ].filter((c) => c.n > 0);
}

export function digestEmail(counts, siteUrl) {
  return {
    subject: "Tu resumen del día en ACL Propiedades",
    html: renderEmail({
      heading: "Tu resumen del día",
      details: counts.map((c) => [c.label, String(c.n)]),
      buttons: [{ label: "Abrir el panel", href: `${String(siteUrl || "").replace(/\/+$/, "")}/admin`, primary: true }],
      footnote: "Llega porque lo encendiste en «Mis avisos». Ahí mismo puedes apagarlo.",
    }),
    text: counts.map((c) => `${c.n} ${c.label}`).join("\n"),
  };
}
