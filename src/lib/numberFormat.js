// 560: armar un `Intl.NumberFormat` cuesta bastante más que usarlo (en un celular, ~0.3 ms cada uno). La página de una privada
// armaba 326 al abrir —uno por cada precio, superficie o porcentaje— y eso se sentía como 50–90 ms de pantalla congelada.
// Aquí se arma una sola vez por idioma y opciones, y se reutiliza.
const cache = new Map();

export function numberFormat(locale, options) {
  const key = options ? `${locale}|${JSON.stringify(options)}` : locale;
  let formatter = cache.get(key);
  if (!formatter) {
    formatter = new Intl.NumberFormat(locale, options);
    cache.set(key, formatter);
  }
  return formatter;
}
