// Casas abiertas («open house», auditoría 371): fechas con horario que se publican en la ficha y en el inicio mientras no
// hayan pasado. Funciones puras: las usan el panel, la ficha pública, el inicio y el modo demo (que replica las reglas de
// la migración 0150).

export const MAX_OPEN_HOUSE_HOURS = 12;
export const MAX_OPEN_HOUSE_NOTES = 200;
export const HOME_OPEN_HOUSES = 3;

const time = (value) => {
  const ms = new Date(value).getTime();
  return Number.isNaN(ms) ? null : ms;
};

// Códigos de error (el panel los traduce): "" = sin problema. `now` solo se usa para no permitir fechas ya pasadas.
export function validateOpenHouse({ starts_at, ends_at, notes } = {}, now = Date.now()) {
  const start = time(starts_at);
  const end = time(ends_at);
  if (start == null) return "start_required";
  if (end == null) return "end_required";
  if (end <= start) return "end_before_start";
  if (end - start > MAX_OPEN_HOUSE_HOURS * 3600e3) return "too_long";
  if (end < now) return "past";
  if (String(notes || "").trim().length > MAX_OPEN_HOUSE_NOTES) return "notes_long";
  return "";
}

// Lo que sigue por venir (o en curso), la más próxima primero.
export function upcomingOpenHouses(list, now = Date.now()) {
  return (list || [])
    .filter((oh) => {
      const end = time(oh?.ends_at);
      return end != null && end >= now;
    })
    .sort((a, b) => time(a.starts_at) - time(b.starts_at));
}

export const openHouseInProgress = (oh, now = Date.now()) => time(oh?.starts_at) <= now && time(oh?.ends_at) >= now;

// «sábado, 14 de diciembre · 10:00 – 14:00». Termina otro día (raro, máx. 12 h): se escribe la fecha de cierre también.
export function formatOpenHouse(oh, locale = "es-MX") {
  const start = new Date(oh.starts_at);
  const end = new Date(oh.ends_at);
  const day = (d) => d.toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long" });
  const hour = (d) => d.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit", hour12: false });
  const sameDay = start.toDateString() === end.toDateString();
  return sameDay ? `${day(start)} · ${hour(start)} – ${hour(end)}` : `${day(start)} ${hour(start)} – ${day(end)} ${hour(end)}`;
}

// Enlace para agregarla al calendario de Google (no hace falta cuenta nuestra ni archivo).
export function googleCalendarUrl(oh, { title = "", location = "" } = {}) {
  const stamp = (value) => new Date(value).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: title,
    dates: `${stamp(oh.starts_at)}/${stamp(oh.ends_at)}`,
    location,
    details: oh.notes || "",
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

// <input type="datetime-local"> ↔ ISO (en la zona horaria del navegador).
const pad = (n) => String(n).padStart(2, "0");
export function toLocalInput(value) {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
export function fromLocalInput(value) {
  if (!value) return "";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? "" : d.toISOString();
}

// Para el modo demo: los campos que se guardan.
export function openHouseFields(data) {
  return {
    property_id: data.property_id,
    starts_at: new Date(data.starts_at).toISOString(),
    ends_at: new Date(data.ends_at).toISOString(),
    notes: String(data.notes || "").trim() || null,
  };
}
