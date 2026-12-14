// 222: las fotos de stock (Unsplash) aceptan el ancho en la dirección (`w=900`). Con varias anchuras en `srcset` el teléfono baja
// la imagen chica y la laptop la grande, en vez de las dos la misma. Cualquier otra dirección (una foto propia subida desde el
// panel) no se toca: devuelve null y se usa como siempre.
const UNSPLASH = "images.unsplash.com";

export function unsplashSrcSet(url, widths = [480, 900]) {
  try {
    const parsed = new URL(url);
    if (parsed.hostname !== UNSPLASH || !parsed.searchParams.has("w")) return null;
    return widths
      .map((w) => {
        const copy = new URL(parsed.href);
        copy.searchParams.set("w", String(w));
        return `${copy.href} ${w}w`;
      })
      .join(", ");
  } catch {
    return null;
  }
}

// 559: una foto de muestra (Unsplash) en una tarjeta, la galería o una miniatura: el teléfono bajaba siempre la de 1000 px aunque
// se viera a 345 px (o a 96 px en las miniaturas). Se ofrecen anchos más chicos, sin pasar del ancho que ya traía la dirección
// (nunca se baja una foto más pesada que antes). null si no es una foto de Unsplash con ancho.
export const STOCK_WIDTHS = [320, 480, 640, 800];

export function stockSrcSet(url) {
  try {
    const parsed = new URL(url);
    const original = Number(parsed.searchParams.get("w"));
    if (parsed.hostname !== UNSPLASH || !Number.isFinite(original) || original <= 0) return null;
    return unsplashSrcSet(url, [...STOCK_WIDTHS.filter((w) => w < original), original]);
  } catch {
    return null;
  }
}
