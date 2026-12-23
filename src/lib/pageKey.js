// 566: qué «página» se está viendo en el sitio público. Casi siempre es la ruta (pathname), pero una redirección que solo
// corrige la dirección (la ficha abierta por /propiedades/<id> o por un código pasa a /propiedades/<titulo>-ACL-12) guarda en
// su estado la ruta con la que se abrió. Con eso el marco público (PublicLayout) no vuelve a montar la página: antes la ficha
// se pedía dos veces, igual que sus similares y las amenidades, y la visita se contaba doble (Analytics y «vistas recientes»).
export function pageKeyOf(location) {
  const key = location?.state && typeof location.state === "object" ? location.state.pageKey : null;
  return typeof key === "string" && key ? key : location?.pathname || "";
}

// El estado que lleva esa redirección: el que ya traía (de qué listado vino, etc.) más la página con la que se abrió.
export function samePageState(location) {
  const state = location?.state && typeof location.state === "object" ? location.state : {};
  return { ...state, pageKey: pageKeyOf(location) };
}
