// 558: cada página pública pide su propio código desde el primer momento.
//
// Antes, quien abría una ficha desde Google o WhatsApp esperaba a que bajara y corriera todo el código inicial (~210 KB) y
// recién entonces el navegador pedía el de la ficha y sus textos: en un celular con 4G eso eran varias idas y vueltas de más
// antes de ver la foto. Ahora, al compilar, se arma una lista «ruta → archivos» con las rutas públicas de src/App.jsx, y un
// script chico (assets/route-preload-<huella>.js, `async` en el <head>) agrega al llegar los <link rel="modulepreload"> de la
// página que se abrió. Así su código baja en paralelo con el resto.
//
// Con prioridad baja (`fetchpriority="low"`): con una conexión lenta, si compite de igual a igual con el código inicial y las
// traducciones, retrasa el arranque (~0.4 s con 4G lenta) y con él la pantalla de marca. Con prioridad baja usa lo que sobra de
// la conexión: el arranque llega igual de pronto y la página casi a la vez.
//
// La política de seguridad del sitio (vercel.json) no deja correr scripts escritos dentro del HTML: por eso va en un archivo.
// Las rutas se leen de App.jsx con la misma forma exacta que ya usa scripts/localeSplitLib.js:
//   const Pagina = lazyPage(() => import("./pages/Pagina"));   (o lazyRoute(...) para el inicio)
//   <Route path="/ruta" element={<PublicLayout><Pagina … />
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const LAZY_RE = /const\s+(\w+)\s*=\s*(lazyPage|lazyRoute|lazy)\(\s*\(\)\s*=>\s*import\(\s*["']([^"']+)["']\s*\)\s*\)/g;
const ROUTE_RE = /<Route\s+path="([^"]+)"\s+element=\{\s*<PublicLayout>\s*<(\w+)/g;

// [{ module: "./pages/PropertyDetail", paths: ["/propiedades/:id"], pagesLocale: true }, …] en el orden de App.jsx.
export function publicRoutes(appSource) {
  const pages = new Map();
  for (const [, name, kind, module] of appSource.matchAll(LAZY_RE)) pages.set(name, { module, pagesLocale: kind === "lazyPage" });
  const byModule = new Map();
  for (const [, path, name] of appSource.matchAll(ROUTE_RE)) {
    const page = pages.get(name);
    // «*» (la página 404) atrapa también /admin y los enlaces privados: no se adivina.
    if (!page || path === "*") continue;
    if (!byModule.has(page.module)) byModule.set(page.module, { ...page, paths: [] });
    byModule.get(page.module).paths.push(path);
  }
  return [...byModule.values()];
}

const escapeRe = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// "/propiedades/:id" → "^/propiedades/[^/]+/?$" (con o sin diagonal final, como React Router).
export function pathPattern(path) {
  if (path === "/") return "^/$";
  const body = path
    .split("/")
    .map((part) => (part.startsWith(":") ? "[^/]+" : escapeRe(part)))
    .join("/");
  return `^${body}/?$`;
}

const stripExt = (id) => id.replace(/\.[cm]?[jt]sx?$/, "");

// Los archivos que necesita un fragmento: él, lo que importa de forma estática (todo el árbol) y sus estilos.
function chunkFiles(chunk, chunksByFile, exclude) {
  const files = [];
  const seen = new Set();
  const visit = (item) => {
    if (!item || seen.has(item.fileName)) return;
    seen.add(item.fileName);
    if (!exclude.has(item.fileName)) files.push(item.fileName);
    for (const css of item.viteMetadata?.importedCss || []) if (!exclude.has(css) && !files.includes(css)) files.push(css);
    for (const file of item.imports || []) visit(chunksByFile.get(file));
  };
  visit(chunk);
  return files;
}

// El contenido del script, a partir del paquete ya armado (`bundle` de Rollup) y las rutas de App.jsx.
export function routePreloadScript(bundle, routes, { srcDir, base = "/" }) {
  const chunks = Object.values(bundle).filter((item) => item.type === "chunk");
  const chunksByFile = new Map(chunks.map((chunk) => [chunk.fileName, chunk]));
  const entry = chunks.find((chunk) => chunk.isEntry);
  if (!entry) return null;
  // Lo que ya pide index.html (el código inicial y sus estilos) no se repite.
  const initial = new Set();
  const markInitial = (item) => {
    if (!item || initial.has(item.fileName)) return;
    initial.add(item.fileName);
    for (const css of item.viteMetadata?.importedCss || []) initial.add(css);
    for (const file of item.imports || []) markInitial(chunksByFile.get(file));
  };
  markInitial(entry);

  const byModule = (absolute) => chunks.find((chunk) => chunk.facadeModuleId && stripExt(chunk.facadeModuleId) === stripExt(absolute));
  const localeChunk = (code) => chunks.find((chunk) => chunk.facadeModuleId?.endsWith(`/locales/generated/${code}.pages.json`));

  const files = [];
  const indexOf = (file) => {
    let index = files.indexOf(file);
    if (index === -1) index = files.push(file) - 1;
    return index;
  };
  const table = [];
  for (const route of routes) {
    const chunk = byModule(resolve(srcDir, route.module));
    if (!chunk) continue;
    const needed = chunkFiles(chunk, chunksByFile, initial).map(indexOf);
    table.push([route.paths.map(pathPattern).join("|"), needed, route.pagesLocale ? 1 : 0]);
  }
  if (table.length === 0) return null;
  const locales = ["es", "en"].map((code) => {
    const chunk = localeChunk(code);
    return chunk ? chunkFiles(chunk, chunksByFile, initial).map(indexOf) : [];
  });

  // Español siempre (es el idioma de respaldo); inglés si se pidió con ?lang=en o quedó guardado (ver src/i18n/index.js).
  return `(function(){try{
var b=${JSON.stringify(base)},f=${JSON.stringify(files)},r=${JSON.stringify(table)},es=${JSON.stringify(locales[0])},en=${JSON.stringify(locales[1])};
var p=location.pathname,h=document.head,done={};
function add(i){if(done[i])return;done[i]=1;var u=b+f[i],l=document.createElement("link");if(/\\.css$/.test(u)){l.rel="preload";l.as="style"}else{l.rel="modulepreload"}l.crossOrigin="";l.fetchPriority="low";l.href=u;h.appendChild(l)}
var lang="";try{lang=new URLSearchParams(location.search).get("lang")||localStorage.getItem("acl_language")||""}catch(e){}
for(var i=0;i<r.length;i++){if(new RegExp(r[i][0]).test(p)){r[i][1].forEach(add);if(r[i][2]){es.forEach(add);if(/^en/.test(lang))en.forEach(add)}break}}
}catch(e){}})();
`;
}

export function routePreloadFileName(source) {
  return `assets/route-preload-${createHash("sha256").update(source).digest("hex").slice(0, 10)}.js`;
}

export function routePreloadPlugin() {
  let base = "/";
  let srcDir = "src";
  let routes = [];
  let built = null;
  const build = (bundle) => {
    const source = routePreloadScript(bundle, routes, { srcDir, base });
    return source ? { source, fileName: routePreloadFileName(source) } : null;
  };
  return {
    name: "acl-route-preload",
    apply: "build",
    configResolved(config) {
      base = config.base;
      srcDir = resolve(config.root, "src");
      routes = publicRoutes(readFileSync(resolve(srcDir, "App.jsx"), "utf8"));
    },
    transformIndexHtml: {
      order: "post",
      handler(_html, ctx) {
        // Se arma aquí, con el paquete ya terminado (las dependencias de cada fragmento ya están completas), y se guarda para
        // escribir el archivo al final: así el nombre del HTML y el del archivo siempre coinciden.
        built = ctx.bundle ? build(ctx.bundle) : null;
        if (!built) return [];
        // `async`: no detiene la lectura del HTML ni espera a nada; corre en cuanto llega.
        return [{ tag: "script", attrs: { async: true, src: `${base}${built.fileName}` }, injectTo: "head-prepend" }];
      },
    },
    generateBundle: {
      order: "post",
      handler() {
        if (built) this.emitFile({ type: "asset", fileName: built.fileName, source: built.source });
      },
    },
  };
}
