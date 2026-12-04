// 428: contactos bloqueados (spam). Las mismas reglas que la base (normalize_contact_email / normalize_contact_phone en la migración 0141):
// el correo se compara en minúsculas y el teléfono por sus últimos 10 dígitos (menos de 7 dígitos no cuenta como teléfono).
export const normalizeEmail = (value) => String(value ?? "").trim().toLowerCase();

export function normalizePhone(value) {
  const digits = String(value ?? "").replace(/\D/g, "");
  return digits.length >= 7 ? digits.slice(-10) : "";
}

// Lo que se bloquea al marcar un mensaje como spam: su correo y su teléfono (los que tenga).
export function blockTargets(message) {
  const targets = [];
  const email = normalizeEmail(message?.email);
  const phone = normalizePhone(message?.phone);
  if (email) targets.push({ kind: "email", value: email });
  if (phone) targets.push({ kind: "phone", value: phone });
  return targets;
}

// ¿Este mensaje viene de un contacto bloqueado? `blocked`: filas de blocked_contacts ({ kind, value }).
export function isBlockedContact(message, blocked) {
  const targets = blockTargets(message);
  return (blocked || []).some((b) => targets.some((t) => t.kind === b.kind && t.value === b.value));
}

export const isSpam = (message) => message?.status === "spam";

// De los objetivos de un mensaje, los que todavía no están bloqueados.
export const newBlockTargets = (message, blocked) =>
  blockTargets(message).filter((t) => !(blocked || []).some((b) => b.kind === t.kind && b.value === t.value));
