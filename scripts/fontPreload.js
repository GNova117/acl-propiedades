// 522: precarga de las dos fuentes que se ven al abrir cualquier página (Inter para el texto y Rajdhani 700 para los
// títulos). Sin esto el navegador las pide hasta que el JS ya pintó la página, y el cambio de letra recorre el texto.
// Los archivos llevan huella en el nombre (assets/inter-latin-wght-normal-AbC123.woff2), así que se buscan en el paquete.
export const PRELOAD_FONTS = [/inter-latin-wght-normal-[\w-]+\.woff2$/, /rajdhani-latin-700-normal-[\w-]+\.woff2$/];

export function fontPreloadTags(fileNames, base = "/") {
  return PRELOAD_FONTS.map((pattern) => fileNames.find((name) => pattern.test(name)))
    .filter(Boolean)
    .map((name) => ({ tag: "link", attrs: { rel: "preload", href: `${base}${name}`, as: "font", type: "font/woff2", crossorigin: "" }, injectTo: "head" }));
}

export function fontPreloadPlugin() {
  let base = "/";
  return {
    name: "acl-font-preload",
    apply: "build",
    configResolved(config) {
      base = config.base;
    },
    transformIndexHtml: {
      order: "post",
      handler(html, ctx) {
        return fontPreloadTags(Object.keys(ctx.bundle || {}), base);
      },
    },
  };
}
