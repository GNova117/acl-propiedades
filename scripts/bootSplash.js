// 538: pantalla de arranque dentro del HTML. Sin esto, en un celular con 4G lenta la pantalla se quedaba en blanco ~4 s:
// nada se pintaba hasta que bajaba y corría el JavaScript (~250 KB). Ahora el logo (el mismo de la pantalla de marca,
// components/LoadingScreen.jsx) se ve en cuanto llegan el HTML y el CSS, y main.jsx lo quita al montar la app; si toca la
// pantalla de marca, esta queda justo debajo con el mismo aspecto y el cambio no se nota.
// Los estilos están en components/LoadingScreen.css (van en el CSS inicial). Lleva su propia clase (no .loading-screen): un
// instante conviven las dos pantallas y no deben confundirse. Solo en el build: en desarrollo el CSS llega
// por JS y el logo se vería sin estilo.
import { ACL_LOGO_ACCENT_PATH, ACL_LOGO_BASE_PATH } from "../src/lib/aclLogoPaths.js";

export const BOOT_SPLASH_ID = "boot-splash";

export function bootSplashHtml() {
  return (
    `<div id="${BOOT_SPLASH_ID}" class="boot-splash" aria-hidden="true">` +
    `<div class="boot-splash__content">` +
    `<svg viewBox="0 0 1414 849" class="acl-logo acl-logo--lg acl-logo--color" focusable="false">` +
    `<path class="acl-logo__accent" fill-rule="evenodd" d="${ACL_LOGO_ACCENT_PATH}"/>` +
    `<path class="acl-logo__base" fill-rule="evenodd" d="${ACL_LOGO_BASE_PATH}"/>` +
    `</svg></div></div>` +
    // Sin JavaScript la app nunca arranca: se quita para que se lea el aviso de <noscript>.
    `<noscript><style>#${BOOT_SPLASH_ID}{display:none}</style></noscript>`
  );
}

export function injectBootSplash(html) {
  const root = '<div id="root"></div>';
  if (!html.includes(root)) throw new Error(`index.html: no se encontró ${root} para poner la pantalla de arranque`);
  return html.replace(root, `${root}\n    ${bootSplashHtml()}`);
}

export function bootSplashPlugin() {
  return {
    name: "acl-boot-splash",
    apply: "build",
    transformIndexHtml: { order: "pre", handler: injectBootSplash },
  };
}
