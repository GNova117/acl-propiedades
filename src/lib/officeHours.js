// Horario de la oficina (Torreón, hora del centro de México). De fábrica: lunes a viernes 8:00–14:00 y 16:00–18:00; se puede cambiar
// desde /admin/sitio → «Datos del negocio» (auditoría 456). «Abierto ahora» se calcula con la hora de Torreón aunque el visitante esté
// en otra zona.
export const OFFICE_TIMEZONE = "America/Monterrey";

export const DEFAULT_OFFICE_DAYS = Object.freeze([1, 2, 3, 4, 5]); // 0 = domingo … 6 = sábado
export const DEFAULT_OFFICE_SHIFTS = Object.freeze([
  Object.freeze([8 * 60, 14 * 60]),
  Object.freeze([16 * 60, 18 * 60]),
]);

// Vigentes (se cambian en su lugar para que quien los importó los vea): días abiertos y turnos en minutos desde la medianoche.
export const OFFICE_DAYS = [...DEFAULT_OFFICE_DAYS];
export const OFFICE_SHIFTS = DEFAULT_OFFICE_SHIFTS.map((shift) => [...shift]);

// 1153 y 1154: horario propio de un día ({ 6: [[540, 780]] }) y fechas cerradas para toda la oficina («2027-01-01»).
export const OFFICE_DAY_SHIFTS = {};
export const OFFICE_CLOSED = [];

// Cambia el horario vigente. `days`/`shifts` ya validados (ver officeSettings.js); sin ellos vuelve al de fábrica.
export function setOfficeSchedule(days, shifts, dayShifts, closed) {
  for (const key of Object.keys(OFFICE_DAY_SHIFTS)) delete OFFICE_DAY_SHIFTS[key];
  Object.assign(OFFICE_DAY_SHIFTS, dayShifts || {});
  OFFICE_CLOSED.splice(0, OFFICE_CLOSED.length, ...(closed || []));
  const nextDays = Array.isArray(days) && days.length ? days : DEFAULT_OFFICE_DAYS;
  const nextShifts = Array.isArray(shifts) && shifts.length ? shifts : DEFAULT_OFFICE_SHIFTS;
  OFFICE_DAYS.splice(0, OFFICE_DAYS.length, ...nextDays);
  OFFICE_SHIFTS.splice(0, OFFICE_SHIFTS.length, ...nextShifts.map((shift) => [shift[0], shift[1]]));
}

// → { weekday: 0-6 (0 = domingo), minutes: minutos desde la medianoche } en la zona de la oficina.
export function officeClock(date = new Date(), timeZone = OFFICE_TIMEZONE) {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone, weekday: "short", hour: "numeric", minute: "numeric", hour12: false }).formatToParts(date);
  const get = (type) => parts.find((p) => p.type === type)?.value;
  const weekday = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(get("weekday"));
  return { weekday, minutes: (Number(get("hour")) % 24) * 60 + Number(get("minute")) };
}

// La fecha de hoy en la oficina, «AAAA-MM-DD».
export const officeDay = (date = new Date(), timeZone = OFFICE_TIMEZONE) => new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);

export function isOfficeOpen(date = new Date()) {
  const { weekday, minutes } = officeClock(date);
  if (!OFFICE_DAYS.includes(weekday) || OFFICE_CLOSED.includes(officeDay(date))) return false;
  return (OFFICE_DAY_SHIFTS[weekday] || OFFICE_SHIFTS).some(([from, to]) => minutes >= from && minutes < to);
}

// «8:00 AM» (así se ha mostrado siempre en Contacto, en español y en inglés).
export function formatClock(minutes) {
  const h = Math.floor(minutes / 60);
  const m = String(minutes % 60).padStart(2, "0");
  return `${((h + 11) % 12) + 1}:${m} ${h < 12 ? "AM" : "PM"}`;
}

const WEEKDAY_BASE = Date.UTC(2024, 0, 7); // un domingo

// Nombre del día en el idioma dado, con mayúscula inicial («Lunes»).
export function weekdayName(weekday, locale = "es") {
  const name = new Intl.DateTimeFormat(locale, { weekday: "long", timeZone: "UTC" }).format(new Date(WEEKDAY_BASE + weekday * 86400000));
  return name.charAt(0).toLocaleUpperCase(locale) + name.slice(1);
}

// Los días abiertos como texto: «Lunes a viernes» (rango seguido de 3 o más), «Lunes, miércoles y viernes» o «Sábado».
// En español solo el primer día lleva mayúscula; en inglés todos («Monday to Friday»). `range(from, to)` arma «X a Y» en el
// idioma de la pantalla.
export function describeOfficeDays(days, locale, range) {
  const sorted = [...new Set(days)].sort((a, b) => a - b);
  if (sorted.length === 0) return "";
  const consecutive = sorted.every((d, i) => i === 0 || d === sorted[i - 1] + 1);
  const label = (d, first) => (first || locale === "en" ? weekdayName(d, locale) : weekdayName(d, locale).toLocaleLowerCase(locale));
  if (consecutive && sorted.length >= 3) return range(label(sorted[0], true), label(sorted[sorted.length - 1], false));
  return new Intl.ListFormat(locale, { style: "long", type: "conjunction" }).format(sorted.map((d, i) => label(d, i === 0)));
}

// 555: todo el horario en un renglón → { days: «Lunes a viernes», hours: «8:00 AM – 2:00 PM y 4:00 PM – 6:00 PM» }. Antes era un
// renglón por turno y los días se repetían («Lunes a viernes: …» dos veces seguidas).
export function officeHoursSummary(locale, range, days = OFFICE_DAYS, shifts = OFFICE_SHIFTS) {
  // Cada turno va con espacios de no separación: el renglón se parte entre turnos, nunca entre «4:00» y «PM».
  const ranges = shifts.map(([from, to]) => `${formatClock(from)} – ${formatClock(to)}`.replace(/ /g, "\u00a0"));
  return { days: describeOfficeDays(days, locale, range), hours: new Intl.ListFormat(locale, { style: "long", type: "conjunction" }).format(ranges) };
}
