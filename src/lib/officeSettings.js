// Datos del negocio editables (auditoría 456, `site_settings` clave `office`): teléfono, correo, dirección, Facebook y horario.
// Aquí vive lo puro: validar lo que se escribe en el panel, leer lo guardado sin que un dato dañado rompa el sitio y aplicarlo sobre
// `OFFICE` (office.js) y el horario (officeHours.js). Los valores de fábrica siguen en esos dos archivos.
import { OFFICE_DEFAULTS, setOfficeOverrides } from "./office.js";
import { DEFAULT_OFFICE_DAYS, DEFAULT_OFFICE_SHIFTS, setOfficeSchedule } from "./officeHours.js";

export const OFFICE_SETTING_KEY = "office";
export const MAX_OFFICE_SHIFTS = 3;
export const OFFICE_LIMITS = Object.freeze({ email: 120, addressShort: 100, streetAddress: 140, facebook: 200 });

// «871 000 0000», «+52 871-000-0000», «52 1 871…» → los 10 dígitos, o null si no alcanzan.
export function normalizePhone(input) {
  let digits = String(input ?? "").replace(/\D/g, "");
  if (digits.length === 13 && digits.startsWith("521")) digits = digits.slice(3);
  else if (digits.length === 12 && digits.startsWith("52")) digits = digits.slice(2);
  return /^\d{10}$/.test(digits) ? digits : null;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// Solo https y de Facebook (el enlace va en el pie y en los datos para Google): evita «javascript:» y enlaces a otro lado.
export function normalizeFacebook(input) {
  const raw = String(input ?? "").trim();
  if (!raw) return "";
  if (raw.length > OFFICE_LIMITS.facebook) return null;
  try {
    const url = new URL(raw);
    const host = url.hostname.toLowerCase();
    const ok = url.protocol === "https:" && (host === "facebook.com" || host.endsWith(".facebook.com") || host === "fb.com" || host.endsWith(".fb.com") || host === "fb.me");
    return ok ? url.toString() : null;
  } catch {
    return null;
  }
}

export const SOCIAL_HOSTS = Object.freeze({ instagram: ["instagram.com"], tiktok: ["tiktok.com"], youtube: ["youtube.com", "youtu.be"] });

// Igual que Facebook: solo https y del sitio de esa red. "" = no se muestra; null = no es válido.
export function normalizeSocial(network, input) {
  const raw = String(input ?? "").trim();
  if (!raw) return "";
  if (raw.length > OFFICE_LIMITS.facebook) return null;
  try {
    const url = new URL(raw);
    const host = url.hostname.toLowerCase();
    const ok = url.protocol === "https:" && SOCIAL_HOSTS[network].some((h) => host === h || host.endsWith(`.${h}`));
    return ok ? url.toString() : null;
  } catch {
    return null;
  }
}

// "08:00" → 480 (o null).
export function clockToMinutes(value) {
  const m = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(String(value ?? "").trim());
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}
export const minutesToClock = (minutes) => `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

// Días: enteros 0–6 sin repetir, ordenados; al menos uno.
export function normalizeDays(days) {
  if (!Array.isArray(days)) return null;
  const list = [...new Set(days.map(Number))];
  if (!list.length || list.some((d) => !Number.isInteger(d) || d < 0 || d > 6)) return null;
  return list.sort((a, b) => a - b);
}

// Turnos [["08:00","14:00"], …] → [[480, 840], …] ordenados, de 1 a 3, cada uno con inicio < fin y sin encimarse. null si algo falla.
export function normalizeShifts(shifts) {
  if (!Array.isArray(shifts) || shifts.length < 1 || shifts.length > MAX_OFFICE_SHIFTS) return null;
  const out = [];
  for (const pair of shifts) {
    if (!Array.isArray(pair) || pair.length !== 2) return null;
    const from = clockToMinutes(pair[0]);
    const to = clockToMinutes(pair[1]);
    if (from === null || to === null || from >= to) return null;
    out.push([from, to]);
  }
  out.sort((a, b) => a[0] - b[0]);
  for (let i = 1; i < out.length; i += 1) if (out[i][0] < out[i - 1][1]) return null;
  return out;
}

export const MAX_CLOSED_DATES = 40;

// Fechas «AAAA-MM-DD» que existen, sin repetir y en orden; lo demás se descarta.
export function normalizeClosed(dates) {
  const list = Array.isArray(dates) ? dates : [];
  const real = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d)) && new Date(`${d}T00:00:00Z`).toISOString().startsWith(d);
  return [...new Set(list.map(String).filter(real))].sort().slice(0, MAX_CLOSED_DATES);
}

const text = (value, max) => {
  const s = String(value ?? "").replace(/\s+/g, " ").trim();
  return s && s.length <= max ? s : null;
};

// Lo que se escribe en el panel (`input`) → { ok, errors: { campo: código }, value }. `value` es lo que se guarda.
export function validateOfficeSettings(input) {
  const src = input && typeof input === "object" ? input : {};
  const errors = {};
  const phone = normalizePhone(src.phone);
  if (!phone) errors.phone = "phone";
  const email = String(src.email ?? "").trim();
  if (!EMAIL.test(email) || email.length > OFFICE_LIMITS.email) errors.email = "email";
  const addressShort = text(src.addressShort, OFFICE_LIMITS.addressShort);
  if (!addressShort) errors.addressShort = "address";
  const streetAddress = text(src.streetAddress, OFFICE_LIMITS.streetAddress);
  if (!streetAddress) errors.streetAddress = "address";
  const postalCode = String(src.postalCode ?? "").trim();
  if (!/^\d{5}$/.test(postalCode)) errors.postalCode = "postalCode";
  const facebook = normalizeFacebook(src.facebook);
  if (facebook === null) errors.facebook = "facebook";
  // Las demás redes son opcionales: solo se guardan las que se escribieron.
  const social = {};
  for (const network of Object.keys(SOCIAL_HOSTS)) {
    const link = normalizeSocial(network, src[network]);
    if (link === null) errors[network] = "social";
    else if (link) social[network] = link;
  }
  const days = normalizeDays(src.days);
  if (!days) errors.days = "days";
  const shifts = normalizeShifts(src.shifts);
  if (!shifts) errors.shifts = "shifts";
  // 1153: un día con horario distinto se guarda como un turno propio; vacío = el horario general.
  const dayShifts = {};
  for (const [day, pair] of Object.entries(src.dayShifts || {})) {
    if (!days?.includes(Number(day)) || (!pair?.[0] && !pair?.[1])) continue;
    const own = normalizeShifts([pair]);
    if (!own) errors.dayShifts = "shifts";
    else dayShifts[day] = own.map(([from, to]) => [minutesToClock(from), minutesToClock(to)]);
  }
  const closed = normalizeClosed(src.closed);
  if (Object.keys(errors).length) return { ok: false, errors, value: null };
  return {
    ok: true,
    errors: {},
    value: { phone, email, addressShort, streetAddress, postalCode, facebook, days, shifts: shifts.map(([from, to]) => [minutesToClock(from), minutesToClock(to)]), ...social, ...(Object.keys(dayShifts).length ? { dayShifts } : {}), ...(closed.length ? { closed } : {}) },
  };
}

// Lo guardado → lo aprovechable. Cada dato se revisa solo: uno dañado se ignora (queda el de fábrica) y no tumba a los demás.
export function normalizeOfficeSettings(stored) {
  const s = stored && typeof stored === "object" ? stored : {};
  const out = {};
  const phone = normalizePhone(s.phone);
  if (phone) out.phone = phone;
  const email = String(s.email ?? "").trim();
  if (EMAIL.test(email) && email.length <= OFFICE_LIMITS.email) out.email = email;
  const addressShort = text(s.addressShort, OFFICE_LIMITS.addressShort);
  if (addressShort) out.addressShort = addressShort;
  const streetAddress = text(s.streetAddress, OFFICE_LIMITS.streetAddress);
  if (streetAddress) out.streetAddress = streetAddress;
  if (/^\d{5}$/.test(String(s.postalCode ?? "").trim())) out.postalCode = String(s.postalCode).trim();
  const facebook = normalizeFacebook(s.facebook);
  if (facebook !== null && "facebook" in s) out.facebook = facebook;
  for (const network of Object.keys(SOCIAL_HOSTS)) {
    const link = normalizeSocial(network, s[network]);
    if (link) out[network] = link;
  }
  const days = normalizeDays(s.days);
  const shifts = normalizeShifts(s.shifts);
  if (days && shifts) {
    out.days = days;
    out.shifts = shifts;
  }
  const dayShifts = {};
  for (const [day, pairs] of Object.entries(s.dayShifts || {})) {
    const own = /^[0-6]$/.test(day) ? normalizeShifts(pairs) : null;
    if (own) dayShifts[day] = own;
  }
  if (Object.keys(dayShifts).length) out.dayShifts = dayShifts;
  const closed = normalizeClosed(s.closed);
  if (closed.length) out.closed = closed;
  return out;
}

// Pone lo guardado sobre el sitio. `null`/`{}` = valores de fábrica.
export function applyOfficeSettings(stored) {
  const v = normalizeOfficeSettings(stored);
  setOfficeSchedule(v.days, v.shifts, v.dayShifts, v.closed);
  setOfficeOverrides(v);
  return v;
}

// Lo que muestra el formulario: lo vigente (guardado o de fábrica) en el formato de los campos.
export function officeFormValues(stored) {
  const v = normalizeOfficeSettings(stored);
  const phone = v.phone || OFFICE_DEFAULTS.phoneTel.slice(3);
  return {
    phone,
    email: v.email ?? OFFICE_DEFAULTS.email,
    addressShort: v.addressShort ?? OFFICE_DEFAULTS.addressShort,
    streetAddress: v.streetAddress ?? OFFICE_DEFAULTS.streetAddress,
    postalCode: v.postalCode ?? OFFICE_DEFAULTS.postalCode,
    facebook: "facebook" in v ? v.facebook : OFFICE_DEFAULTS.facebook,
    instagram: v.instagram ?? "",
    tiktok: v.tiktok ?? "",
    youtube: v.youtube ?? "",
    days: v.days ?? [...DEFAULT_OFFICE_DAYS],
    shifts: (v.shifts ?? DEFAULT_OFFICE_SHIFTS).map(([from, to]) => [minutesToClock(from), minutesToClock(to)]),
    dayShifts: Object.fromEntries(Object.entries(v.dayShifts ?? {}).map(([day, [[from, to]]]) => [day, [minutesToClock(from), minutesToClock(to)]])),
    closed: v.closed ?? [],
  };
}
