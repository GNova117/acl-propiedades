// @ts-check
// Qué instrucciones de instalación le tocan a este dispositivo (página /admin/descargar). Los textos: crmApp.guides.<clave>.
export const GUIDES = /** @type {const} */ (["windows", "mac", "android", "ios"]);

// iPadOS se anuncia como Mac: se distingue porque tiene pantalla táctil.
/** @param {{ userAgent?: string, maxTouchPoints?: number }} [nav] */
export function isIos(nav = navigator) {
  const ua = nav.userAgent || "";
  return /iphone|ipad|ipod/i.test(ua) || (/Macintosh/.test(ua) && (nav.maxTouchPoints || 0) > 1);
}

/**
 * @param {{ userAgent?: string, maxTouchPoints?: number }} [nav]
 * @returns {(typeof GUIDES)[number]}
 */
export function guideFor(nav = navigator) {
  const ua = nav.userAgent || "";
  if (isIos(nav)) return "ios";
  if (/Android/i.test(ua)) return "android";
  if (/Macintosh/.test(ua)) return "mac";
  return "windows"; // y Linux / ChromeOS: los pasos de Chrome y Edge son los mismos
}

/** @param {string} guide */
export const isPhone = (guide) => guide === "ios" || guide === "android";
