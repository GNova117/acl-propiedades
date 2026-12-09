// 543: Google muestra unos 155–160 caracteres de la descripción y corta el resto a media frase. Las que vienen de textos
// largos (la descripción de una propiedad, textos que se editan en el panel) se recortan en la última palabra completa.
const MAX_DESCRIPTION = 158;
export function clipDescription(text) {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (clean.length <= MAX_DESCRIPTION) return clean;
  const cut = clean.slice(0, MAX_DESCRIPTION - 1);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > 100 ? cut.slice(0, lastSpace) : cut).replace(/[\s,;:.·—–-]+$/, "")}…`;
}
