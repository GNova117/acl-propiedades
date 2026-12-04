// 429: mensajes que llevan demasiado tiempo sin atender. Un mensaje «nuevo» pasa de las 2 horas y ya merece un recordatorio.
export const UNATTENDED_HOURS = 2;

// Las alertas de búsqueda y los avisos de visita ya reservada o cambiada no son algo que haya que contestar.
const NOT_TRACKED_CHANNELS = ["alerta", "visita", "visita_cambio"];

export const isTracked = (message) => (message?.status || "nuevo") === "nuevo" && !NOT_TRACKED_CHANNELS.includes(message?.channel);

export function messageAgeHours(message, now = Date.now()) {
  const at = new Date(message?.created_at).getTime();
  return Number.isFinite(at) ? Math.max(0, (now - at) / 3600000) : 0;
}

export const isMessageUnattended = (message, now = Date.now()) => isTracked(message) && messageAgeHours(message, now) >= UNATTENDED_HOURS;

// «3 h» / «2 días»: hace cuánto está sin atender (para el aviso).
export function unattendedAge(message, now = Date.now()) {
  const hours = messageAgeHours(message, now);
  if (hours >= 48) return { unit: "days", count: Math.floor(hours / 24) };
  return { unit: "hours", count: Math.max(1, Math.floor(hours)) };
}

export const unattendedMessages = (messages, now = Date.now()) => (messages || []).filter((m) => isMessageUnattended(m, now));
