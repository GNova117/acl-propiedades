import { lazyRoute } from "../lib/lazyRoute";
import { ensurePagesLocale } from "./index";

// 548: una página pública que se baja aparte. Además de su código espera los textos de «páginas» (los que no viajan en la carga
// inicial; ver scripts/localeSplitLib.js), así nunca se pinta con una llave cruda. Las dos descargas van en paralelo.
// scripts/localeSplitLib.js reconoce las páginas por esta forma exacta en App.jsx: `lazyPage(() => import("…"))`.
// 558: se puede bajar antes de pintarla (`Pagina.preload()`, ver lib/lazyRoute.js y preloadRoute en App.jsx).
export function lazyPage(factory) {
  return lazyRoute(() => Promise.all([factory(), ensurePagesLocale()]).then(([module]) => module));
}
