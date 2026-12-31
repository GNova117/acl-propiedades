// 374 y 419: lo que un testimonio puede traer además del texto (migración 0138): origen, fecha, propiedad, enlace de video y foto.
// 444: antigüedad del precio por m² de una zona. Funciones puras (las usan los dos backends y las pantallas).
export const TESTIMONIAL_SOURCES = ["directo", "google", "whatsapp", "facebook", "instagram"];
export const TESTIMONIAL_EXTRA_KEYS = ["source", "testimonial_date", "property_id", "video_url", "photo_url", "consent_on", "featured", "sort_order"];

const FILE_EXTENSIONS = /\.(mp4|webm|ogg|mov|m4v)(\?.*)?$/i;
const KNOWN_HOSTS = { "youtube.com": "YouTube", "youtu.be": "YouTube", "vimeo.com": "Vimeo", "facebook.com": "Facebook", "fb.watch": "Facebook", "instagram.com": "Instagram", "tiktok.com": "TikTok" };

// El enlace del video: solo https. Un archivo de video se puede reproducir en la propia página; cualquier otro enlace (YouTube, Vimeo,
// Facebook…) se abre en su sitio, así el sitio no carga reproductores de terceros ni cambia su política de seguridad.
export function videoLink(url) {
  let parsed;
  try {
    parsed = new URL(String(url ?? "").trim());
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:") return null;
  if (FILE_EXTENSIONS.test(parsed.pathname + parsed.search)) return { kind: "file", url: parsed.href, host: parsed.hostname };
  const host = parsed.hostname.replace(/^(www|m)\./, "");
  const label = KNOWN_HOSTS[host] || host;
  return { kind: "link", url: parsed.href, host: label };
}

const isoDate = (value) => (/^\d{4}-\d{2}-\d{2}$/.test(String(value ?? "")) && Number.isFinite(Date.parse(value)) ? value : null);

// Lo que viene del formulario → lo que se guarda (sin la foto, que la sube cada backend).
export function testimonialExtras(data = {}) {
  return {
    source: TESTIMONIAL_SOURCES.includes(data.source) ? data.source : "directo",
    testimonial_date: isoDate(data.testimonial_date),
    property_id: String(data.property_id ?? "").trim() || null,
    video_url: videoLink(data.video_url)?.url ?? null,
    // 1174 y 1175: solo viajan si el formulario los trae.
    ...("consent_on" in data ? { consent_on: isoDate(data.consent_on) } : {}),
    ...("featured" in data ? { featured: Boolean(data.featured) } : {}),
    ...("sort_order" in data ? { sort_order: Math.max(0, Math.trunc(Number(data.sort_order)) || 0) } : {}),
  };
}

// ¿Se capturó algo de lo nuevo? (en una base sin las columnas, un testimonio sin nada nuevo se guarda sin ellas)
export const hasTestimonialExtras = (payload) =>
  (payload.source && payload.source !== "directo") || Boolean(payload.testimonial_date || payload.property_id || payload.video_url || payload.photo_url || payload.consent_on || payload.featured || payload.sort_order);
export const withoutTestimonialExtras = (payload) => Object.fromEntries(Object.entries(payload).filter(([key]) => !TESTIMONIAL_EXTRA_KEYS.includes(key)));
export async function saveTestimonialWithFallback(payload, run, isMissing) {
  const result = await run(payload);
  if (result.error && isMissing(result.error) && !hasTestimonialExtras(payload)) return run(withoutTestimonialExtras(payload));
  return result;
}

// «marzo de 2026» (mes y año); "" si no hay fecha.
export function monthYear(date, locale = "es-MX") {
  const at = Date.parse(`${date ?? ""}T12:00:00`);
  return Number.isFinite(at) ? new Date(at).toLocaleDateString(locale, { month: "long", year: "numeric" }) : "";
}

// 444: meses completos desde que se actualizó el precio por m² de una zona, y si ya pasó el plazo (6 meses por omisión).
export const STALE_PRICE_MONTHS = 6;
export function priceAgeMonths(updatedAt, now = Date.now()) {
  const at = new Date(updatedAt || "");
  if (Number.isNaN(at.getTime())) return null;
  const today = new Date(now);
  let months = (today.getFullYear() - at.getFullYear()) * 12 + (today.getMonth() - at.getMonth());
  if (today.getDate() < at.getDate()) months -= 1;
  return Math.max(0, months);
}
export const isPriceStale = (updatedAt, now = Date.now(), limit = STALE_PRICE_MONTHS) => (priceAgeMonths(updatedAt, now) ?? 0) >= limit;

// 1175: primero los destacados, luego por el orden elegido (menor primero) y al final los más nuevos.
export const sortTestimonials = (list) =>
  [...(list || [])].sort(
    (a, b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured)) || (Number(a.sort_order) || 0) - (Number(b.sort_order) || 0) || String(b.created_at).localeCompare(String(a.created_at))
  );
