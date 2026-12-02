// 311: preguntas y respuestas propias de cada propiedad (¿se acepta crédito?, ¿cuánto es el mantenimiento?). La ficha ya arma
// preguntas con los datos capturados; estas las suma al final. Se guardan como [{ q, a }] (hasta 10) en `properties.faqs`.
export const MAX_FAQS = 10;
export const MAX_FAQ_QUESTION = 200;
export const MAX_FAQ_ANSWER = 1000;

const clip = (value, max) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);

// Lo que viene del formulario → lo que se guarda: sin filas incompletas (pregunta o respuesta vacías), recortado y con tope.
export function cleanFaqs(list) {
  if (!Array.isArray(list)) return [];
  return list
    .map((item) => ({ q: clip(item?.q, MAX_FAQ_QUESTION), a: clip(item?.a, MAX_FAQ_ANSWER) }))
    .filter((item) => item.q && item.a)
    .slice(0, MAX_FAQS);
}

// ¿Hay algo capturado? (para no mandar la columna si la base aún no la tiene y no se escribió nada)
export const hasFaqs = (list) => cleanFaqs(list).length > 0;

// Las que arma la ficha ([pregunta, respuesta]) más las propias, sin repetir una pregunta que ya está y con tope en 12 en total.
export function mergeFaqs(auto, custom, { max = 12 } = {}) {
  const seen = new Set((auto || []).map(([q]) => String(q).trim().toLowerCase()));
  const extra = cleanFaqs(custom)
    .filter((item) => !seen.has(item.q.toLowerCase()))
    .map((item) => [item.q, item.a]);
  return [...(auto || []), ...extra].slice(0, max);
}
