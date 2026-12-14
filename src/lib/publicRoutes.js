import { createRoutesFromChildren, matchRoutes } from "react-router-dom";

// 558: las rutas públicas que registró App.jsx (sus <Route> con <PublicLayout>), para saber qué página se abrió antes de pintar.
let routes = [];

export function registerPublicRoutes(children) {
  routes = createRoutesFromChildren(children);
}

// El componente de la página pública que corresponde a la dirección: el que va dentro de <PublicLayout>. null si no es una de
// ellas (p. ej. /admin o un enlace privado) o si no se puede bajar antes (no viene de lazyRoute/lazyPage).
export function publicPageFor(pathname) {
  const match = matchRoutes(routes, pathname)?.at(-1);
  const page = match?.route.element?.props?.children?.type;
  return typeof page?.preload === "function" ? page : null;
}

// Baja el código (y los textos) de esa página. Nunca falla: si no se pudo, la página lo vuelve a intentar al pintarse.
export function preloadRoute(pathname) {
  const page = publicPageFor(pathname);
  if (!page) return Promise.resolve();
  return page.preload().then(
    () => undefined,
    () => undefined,
  );
}
