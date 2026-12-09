import { lazy } from "react";
import { ensurePagesLocale } from "./index";

// 548: una página pública que se baja aparte. Además de su código espera los textos de «páginas» (los que no viajan en la carga
// inicial; ver scripts/localeSplitLib.js), así nunca se pinta con una llave cruda. Las dos descargas van en paralelo.
// scripts/localeSplitLib.js reconoce las páginas por esta forma exacta en App.jsx: `lazyPage(() => import("…"))`.
export function lazyPage(factory) {
  return lazy(() => Promise.all([factory(), ensurePagesLocale()]).then(([module]) => module));
}
