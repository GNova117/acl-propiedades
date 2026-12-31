// 1157: aviso temporal del sitio (`site_settings`, clave `notice`). Funciones puras.
export const NOTICE_SETTING_KEY = "notice";
export const NOTICE_MAX = 160;

const day = (value) => (/^\d{4}-\d{2}-\d{2}$/.test(String(value)) ? String(value) : null);
const line = (value) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, NOTICE_MAX);

// → { text, textEn, from, to } o null si le falta algo.
export function normalizeNotice(stored) {
  const text = line(stored?.text);
  const from = day(stored?.from);
  const to = day(stored?.to);
  return text && from && to && from <= to ? { text, textEn: line(stored?.textEn), from, to } : null;
}

// Lo que se muestra hoy, en el idioma de la pantalla, o "".
export function noticeFor(stored, today, language = "es") {
  const notice = normalizeNotice(stored);
  if (!notice || today < notice.from || today > notice.to) return "";
  return (language.startsWith("en") && notice.textEn) || notice.text;
}
