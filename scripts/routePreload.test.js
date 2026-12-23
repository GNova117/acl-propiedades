import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import vm from "node:vm";
import { describe, expect, it } from "vitest";
import { pathPattern, publicRoutes, routePreloadFileName, routePreloadScript } from "./routePreload.js";

const APP = readFileSync(resolve(__dirname, "../src/App.jsx"), "utf8");

describe("rutas públicas de App.jsx (558)", () => {
  const routes = publicRoutes(APP);
  const find = (module) => routes.find((route) => route.module === module);

  it("lee las páginas principales con sus rutas", () => {
    expect(find("./pages/Home")).toEqual({ module: "./pages/Home", pagesLocale: false, paths: ["/"] });
    expect(find("./pages/PropertyDetail").paths).toEqual(["/propiedades/:id"]);
    expect(find("./pages/Properties").paths).toEqual(["/propiedades", "/rentas", "/naves-industriales", "/terrenos", "/locales-comerciales"]);
    expect(find("./pages/ZoneLanding").paths).toHaveLength(2);
    expect(find("./pages/Development").pagesLocale).toBe(true);
    expect(routes.length).toBeGreaterThanOrEqual(20);
  });

  it("no adivina la 404 («*» también atrapa /admin y los enlaces privados)", () => {
    expect(routes.some((route) => route.paths.includes("*"))).toBe(false);
  });

  it("convierte cada ruta en una expresión como las de React Router", () => {
    expect(pathPattern("/")).toBe("^/$");
    const detail = new RegExp(pathPattern("/propiedades/:id"));
    expect(detail.test("/propiedades/casa-ACL-1001")).toBe(true);
    expect(detail.test("/propiedades/casa-ACL-1001/")).toBe(true);
    expect(detail.test("/propiedades/zona/torreon")).toBe(false);
    expect(new RegExp(pathPattern("/blog")).test("/blog-x")).toBe(false);
  });
});

describe("script que pide el código de la página que se abrió (558)", () => {
  const SRC = "/repo/src";
  const chunk = (fileName, facade, imports = [], css = [], extra = {}) => ({
    type: "chunk",
    fileName,
    facadeModuleId: facade,
    imports,
    viteMetadata: { importedCss: new Set(css) },
    ...extra,
  });
  const bundle = {
    "assets/index.js": chunk("assets/index.js", "/repo/src/main.jsx", ["assets/react.js"], ["assets/index.css"], { isEntry: true }),
    "assets/react.js": chunk("assets/react.js", null),
    "assets/Home.js": chunk("assets/Home.js", "/repo/src/pages/Home.jsx", ["assets/react.js", "assets/cards.js"], ["assets/Home.css"]),
    "assets/cards.js": chunk("assets/cards.js", null, [], ["assets/cards.css"]),
    "assets/PropertyDetail.js": chunk("assets/PropertyDetail.js", "/repo/src/pages/PropertyDetail.jsx", ["assets/cards.js"], ["assets/PropertyDetail.css"]),
    "assets/es.pages.js": chunk("assets/es.pages.js", "/repo/src/i18n/locales/generated/es.pages.json"),
    "assets/en.pages.js": chunk("assets/en.pages.js", "/repo/src/i18n/locales/generated/en.pages.json"),
  };
  const routes = [
    { module: "./pages/Home", paths: ["/"], pagesLocale: false },
    { module: "./pages/PropertyDetail", paths: ["/propiedades/:id"], pagesLocale: true },
  ];
  const source = routePreloadScript(bundle, routes, { srcDir: SRC, base: "/" });

  // Corre el script como en el navegador y devuelve los <link> que agregó.
  const run = (pathname, { search = "", saved = null } = {}) => {
    const links = [];
    const document = { head: { appendChild: (link) => links.push(link) }, createElement: () => ({}) };
    const localStorage = { getItem: () => saved };
    vm.runInNewContext(source, { document, localStorage, location: { pathname, search }, URLSearchParams });
    return links.map((link) => `${link.rel}${link.as ? `:${link.as}` : ""} ${link.href}`);
  };

  it("en la ficha pide su código, lo que importa, sus estilos y los textos de las páginas; nada de lo que ya pide index.html", () => {
    expect(run("/propiedades/casa-ACL-1001")).toEqual([
      "modulepreload /assets/PropertyDetail.js",
      "preload:style /assets/PropertyDetail.css",
      "modulepreload /assets/cards.js",
      "preload:style /assets/cards.css",
      "modulepreload /assets/es.pages.js",
    ]);
  });

  it("en el inicio pide el código del inicio, sin los textos de las páginas", () => {
    const links = run("/");
    expect(links).toContain("modulepreload /assets/Home.js");
    expect(links).toContain("preload:style /assets/Home.css");
    expect(links.join(" ")).not.toMatch(/react\.js|index\.|pages\.js/);
  });

  it("con prioridad baja, para no retrasar el código inicial ni las traducciones", () => {
    const links = [];
    const document = { head: { appendChild: (link) => links.push(link) }, createElement: () => ({}) };
    vm.runInNewContext(source, { document, localStorage: { getItem: () => null }, location: { pathname: "/propiedades/x", search: "" }, URLSearchParams });
    expect(links.length).toBeGreaterThan(0);
    for (const link of links) expect(link).toMatchObject({ fetchPriority: "low", crossOrigin: "" });
  });

  it("en inglés pide también los textos en inglés", () => {
    expect(run("/propiedades/x", { search: "?lang=en" })).toContain("modulepreload /assets/en.pages.js");
    expect(run("/propiedades/x", { saved: "en" })).toContain("modulepreload /assets/en.pages.js");
    expect(run("/propiedades/x")).not.toContain("modulepreload /assets/en.pages.js");
  });

  it("en una dirección que no es pública (el panel, un enlace privado) no pide nada", () => {
    expect(run("/admin/propiedades")).toEqual([]);
    expect(run("/firmar/abc")).toEqual([]);
  });

  it("el nombre del archivo cambia con su contenido", () => {
    expect(routePreloadFileName(source)).toMatch(/^assets\/route-preload-[0-9a-f]{10}\.js$/);
    expect(routePreloadFileName(`${source} `)).not.toBe(routePreloadFileName(source));
  });
});
