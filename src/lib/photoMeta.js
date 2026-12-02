// 256 y 468: descripción y espacio de cada foto de la propiedad («cocina», «fachada»…). Sirve para el texto alternativo de la galería
// (lectores de pantalla y buscadores) y para ordenar la galería por espacio. Se guarda en `properties.image_meta` (migración 0134) como
// { [clave de la foto]: { alt, space } }. La clave es una huella corta de la dirección de la foto: no repite la dirección entera (en el
// modo demo las fotos son datos en base64 de cientos de KB) y sobrevive a reordenar fotos.
export const PHOTO_SPACES = ["fachada", "sala", "comedor", "cocina", "recamara", "bano", "patio", "cochera", "vista_aerea", "plano", "otro"];
export const MAX_ALT = 160;

// Huella FNV-1a de 32 bits en hexadecimal: estable y barata incluso con una dirección de varios cientos de KB.
export function imageKey(url) {
  let hash = 0x811c9dc5;
  const text = String(url ?? "");
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}

const clean = (entry) => {
  const alt = String(entry?.alt ?? "").replace(/\s+/g, " ").trim().slice(0, MAX_ALT);
  const space = PHOTO_SPACES.includes(entry?.space) ? entry.space : "";
  return alt || space ? { ...(alt ? { alt } : {}), ...(space ? { space } : {}) } : null;
};

// Lo que se guarda: solo las fotos que siguen en la propiedad y que tienen algo capturado.
// images: las direcciones finales; meta: { [clave]: { alt, space } }
export function buildImageMeta(images, meta) {
  const out = {};
  for (const url of images || []) {
    const key = imageKey(url);
    const entry = clean(meta?.[key]);
    if (entry) out[key] = entry;
  }
  return out;
}

export const metaOf = (property, url) => property?.image_meta?.[imageKey(url)] || null;

// Texto alternativo de la foto número `index` (desde 0). Con descripción propia, esa; con espacio, «Cocina — Título»; si no, el de siempre.
// `spaceLabel(space)` da el nombre traducido del espacio.
export function photoAlt(property, index, { spaceLabel = (s) => s, fallback } = {}) {
  const url = property?.images?.[index];
  const entry = url ? metaOf(property, url) : null;
  if (entry?.alt) return entry.alt;
  if (entry?.space) return `${spaceLabel(entry.space)} — ${property.title}`;
  return fallback ?? `${property?.title ?? ""} - ${index + 1}`;
}

// Orden de la galería por espacio (fachada primero, la vista aérea y el plano después); lo que no tiene espacio va al final y
// el orden dentro de un mismo espacio se conserva.
export function sortBySpace(images, meta) {
  const rank = (url) => {
    const space = meta?.[imageKey(url)]?.space;
    const i = PHOTO_SPACES.indexOf(space);
    return i === -1 ? PHOTO_SPACES.length : i;
  };
  return (images || []).map((url, index) => ({ url, index })).sort((a, b) => rank(a.url) - rank(b.url) || a.index - b.index).map((x) => x.url);
}
