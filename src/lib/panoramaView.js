// @ts-check
// Matemática del visor de fotos 360° (auditoría 235): la vista es un par de ángulos (giro y cabeceo) y un campo de visión. No depende de
// WebGL ni del DOM para poder probarla; el sombreador de `Panorama360.jsx` hace exactamente la cuenta de `uvForPixel` (la copia en
// JavaScript sirve de referencia en las pruebas).

/** @typedef {{ yaw: number, pitch: number, fov: number }} PanoramaView */

export const FOV_MIN = 25; // grados: lo más cerca que se deja acercar
export const FOV_MAX = 100; // grados: lo más abierto
export const FOV_DEFAULT = 75;
export const PITCH_LIMIT = (Math.PI / 2) * 0.98; // no pasar de «mirar al cielo/al piso» (la imagen se voltearía)

const clamp = (/** @type {number} */ v, /** @type {number} */ min, /** @type {number} */ max) => Math.min(max, Math.max(min, v));
const TAU = Math.PI * 2;

/** @returns {PanoramaView} */
export const initialView = () => ({ yaw: 0, pitch: 0, fov: FOV_DEFAULT });

/**
 * Arrastrar «agarra» la imagen: mover el dedo a la derecha gira la vista a la izquierda. Un arrastre del ancho completo del visor
 * recorre justo el campo de visión, así que el movimiento se siente igual al acercar o alejar.
 * @param {PanoramaView} view
 * @param {number} dx píxeles hacia la derecha
 * @param {number} dy píxeles hacia abajo
 * @param {number} height alto del visor en píxeles
 * @returns {PanoramaView}
 */
export function dragView(view, dx, dy, height) {
  const perPixel = (view.fov * Math.PI) / 180 / Math.max(1, height);
  const yaw = (((view.yaw - dx * perPixel) % TAU) + TAU) % TAU;
  return { ...view, yaw: yaw > Math.PI ? yaw - TAU : yaw, pitch: clamp(view.pitch + dy * perPixel, -PITCH_LIMIT, PITCH_LIMIT) };
}

/**
 * Acercar o alejar (rueda del mouse o pellizco): `factor` > 1 aleja.
 * @param {PanoramaView} view
 * @param {number} factor
 * @returns {PanoramaView}
 */
export const zoomView = (view, factor) => ({ ...view, fov: clamp(view.fov * factor, FOV_MIN, FOV_MAX) });

/**
 * Qué punto de la foto (equirectangular, u de 0 a 1 de izquierda a derecha, v de 0 a 1 de abajo hacia arriba) se ve en un punto del
 * visor. `nx` y `ny` van de -1 (izquierda / abajo) a 1 (derecha / arriba); `aspect` es ancho / alto. Misma cuenta que el sombreador.
 * @param {PanoramaView} view
 * @param {number} aspect
 * @param {number} nx
 * @param {number} ny
 * @returns {{ u: number, v: number }}
 */
export function uvForPixel(view, aspect, nx, ny) {
  const tanHalf = Math.tan((view.fov * Math.PI) / 360); // el campo de visión es el vertical
  let x = nx * aspect * tanHalf;
  let y = ny * tanHalf;
  let z = -1;
  // Cabeceo (alrededor de x; positivo mira hacia arriba) y luego giro (alrededor de y; positivo mira hacia la derecha).
  const cp = Math.cos(view.pitch);
  const sp = Math.sin(view.pitch);
  [y, z] = [y * cp - z * sp, y * sp + z * cp];
  const cy = Math.cos(view.yaw);
  const sy = Math.sin(view.yaw);
  [x, z] = [x * cy - z * sy, x * sy + z * cy];
  const lon = Math.atan2(x, -z);
  const lat = Math.atan2(y, Math.hypot(x, z));
  return { u: lon / TAU + 0.5, v: lat / Math.PI + 0.5 };
}
