// Preferencias de avisos del equipo (auditoría 464, migración 0151). Funciones puras: las usan enviar-push y los dos resúmenes
// diarios de WhatsApp (en Deno) y la pantalla «Mis avisos» (los ids se repiten en src/lib/notificationPrefs.js; una prueba vigila
// que no se desfasen). Se guarda lo que la persona SILENCIA: sin fila, recibe todo.

export const NOTIFICATION_KINDS = ["push_messages", "push_prospects", "push_intake", "digest_agenda", "digest_followups"];

// Qué aviso es un push: el trigger puede mandar `kind` explícito; si no, se reconoce por la ruta a la que lleva (así los
// triggers que ya están en la base no hay que cambiarlos).
export function pushKindOf(payload) {
  if (payload?.kind && NOTIFICATION_KINDS.includes(payload.kind)) return payload.kind;
  const url = String(payload?.url || "");
  if (url.startsWith("/admin/mensajes")) return "push_messages";
  if (url.startsWith("/admin/prospectos")) return "push_prospects";
  if (url.startsWith("/admin/clientes")) return "push_intake";
  return null; // un aviso sin tipo conocido no se puede silenciar: se manda como siempre
}

const lower = (email) => String(email || "").trim().toLowerCase();

// Quita las filas (suscripciones u otras con `email`) de quien silenció `kind`. `rows` de notification_preferences: [{ email, muted }].
export function withoutMuted(items, prefRows, kind) {
  if (!kind) return items;
  const muted = new Set((prefRows || []).filter((r) => (r.muted || []).includes(kind)).map((r) => lower(r.email)));
  if (muted.size === 0) return items;
  return items.filter((item) => !muted.has(lower(item.email)));
}

// Asesores (ids) cuyo login silenció `kind`: los resúmenes diarios van por asesor, no por correo. `access`: filas de admin_access
// ({ email, advisor_id }).
export function advisorsMuting(prefRows, access, kind) {
  const muted = new Set((prefRows || []).filter((r) => (r.muted || []).includes(kind)).map((r) => lower(r.email)));
  return new Set((access || []).filter((a) => a.advisor_id && muted.has(lower(a.email))).map((a) => a.advisor_id));
}

// Con la service role: los asesores cuyo login silenció `kind`. Sin la migración 0151 (tabla inexistente) o ante cualquier error
// devuelve un conjunto vacío: el resumen sale como siempre en lugar de dejar de salir.
export async function mutedAdvisorIds(supabase, kind) {
  try {
    const { data: prefs, error } = await supabase.from("notification_preferences").select("email, muted").contains("muted", [kind]);
    if (error || !prefs || prefs.length === 0) return new Set();
    const { data: access, error: accessError } = await supabase.from("admin_access").select("email, advisor_id").in("email", prefs.map((p) => p.email));
    if (accessError) return new Set();
    return advisorsMuting(prefs, access, kind);
  } catch {
    return new Set();
  }
}

// 1158: «No molestar de 9 p. m. a 8 a. m.» (hora de Monterrey). Se guarda como una marca más en `muted`.
export const QUIET_ID = "quiet_night";
export const isQuietHour = (now = new Date()) => {
  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hourCycle: "h23", timeZone: "America/Monterrey" }).format(now));
  return hour >= 21 || hour < 8;
};
// Fuera de ese horario no quita a nadie; dentro, quita a quien lo pidió.
export const withoutQuiet = (items, prefRows, now = new Date()) => (isQuietHour(now) ? withoutMuted(items, prefRows, QUIET_ID) : items);
