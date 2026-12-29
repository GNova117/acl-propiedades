// 884: texto propio de cada colonia, guardado en los ajustes del sitio como { "Ciudad - Colonia": "párrafo" }.
export const COLONY_TEXTS_KEY = "colony_texts";
export const COLONY_TEXT_MAX = 1200;

export const colonyTextOf = (value, zone) => {
  const text = value?.[zone];
  return typeof text === "string" ? text.trim().slice(0, COLONY_TEXT_MAX) : "";
};

// Los demás textos se conservan; uno vacío se borra.
export function withColonyText(value, zone, text) {
  const next = { ...(value || {}) };
  const clean = String(text || "").trim().slice(0, COLONY_TEXT_MAX);
  if (clean) next[zone] = clean;
  else delete next[zone];
  return next;
}
