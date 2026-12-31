// Preferencias de avisos por usuario (auditoría 464, migración 0151). Se guarda lo que la persona silencia: sin nada guardado
// recibe todos los avisos, como antes. Los ids son los mismos que usan las funciones de avisos
// (supabase/functions/_shared/notificationPrefs.js; una prueba vigila que coincidan).

export const NOTIFICATION_KINDS = [
  { id: "push_messages", channel: "push" },
  { id: "push_prospects", channel: "push" },
  { id: "push_intake", channel: "push" },
  { id: "digest_agenda", channel: "whatsapp" },
  { id: "digest_followups", channel: "whatsapp" },
];

// 1158: marca aparte (no es un tipo de aviso): si está, de 9 p. m. a 8 a. m. no llegan avisos al teléfono.
export const QUIET_ID = "quiet_night";
// 1159: también es una marca aparte, al revés que los avisos: si está, SÍ se manda el resumen diario por correo.
export const EMAIL_DIGEST_ID = "email_digest";
const FLAGS = [QUIET_ID, EMAIL_DIGEST_ID];
const KNOWN = new Set(NOTIFICATION_KINDS.map((k) => k.id));

// Solo ids conocidos y sin repetir (lo guardado puede venir de una versión más nueva o vieja).
export const cleanMuted = (muted) => [...new Set((Array.isArray(muted) ? muted : []).filter((id) => KNOWN.has(id) || FLAGS.includes(id)))];

export const isEnabled = (muted, id) => !cleanMuted(muted).includes(id);

// Enciende o apaga un aviso y devuelve la lista nueva de silenciados.
export function setEnabled(muted, id, enabled) {
  if (!KNOWN.has(id)) return cleanMuted(muted);
  const rest = cleanMuted(muted).filter((x) => x !== id);
  return enabled ? rest : [...rest, id];
}

export const mutedCount = (muted) => cleanMuted(muted).filter((id) => !FLAGS.includes(id)).length;

export const hasQuietNight = (muted) => cleanMuted(muted).includes(QUIET_ID);
export const setQuietNight = (muted, on) => {
  const rest = cleanMuted(muted).filter((id) => id !== QUIET_ID);
  return on ? [...rest, QUIET_ID] : rest;
};

export const hasEmailDigest = (muted) => cleanMuted(muted).includes(EMAIL_DIGEST_ID);
export const setEmailDigest = (muted, on) => {
  const rest = cleanMuted(muted).filter((id) => id !== EMAIL_DIGEST_ID);
  return on ? [...rest, EMAIL_DIGEST_ID] : rest;
};
