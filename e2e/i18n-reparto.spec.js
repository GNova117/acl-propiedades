import { readFileSync } from "node:fs";
import { test, expect } from "./fixtures.js";
import { PANEL, PUBLICAS } from "./rutas.js";

// Las traducciones van repartidas (núcleo para el sitio, panel aparte). Esta revisión recorre las pantallas públicas y las del panel,
// en español y en inglés, y falla si en alguna sale una LLAVE CRUDA («admin.propertyForm.title») en vez de su texto: lo que pasaría si
// una pantalla pública usara un texto que quedó en el paquete del panel, o si el panel se pintara antes de bajar sus textos.

const flatKeys = (value, prefix = "", out = new Set()) => {
  for (const [key, child] of Object.entries(value)) {
    const path = prefix ? `${prefix}.${key}` : key;
    const base = path.replace(/_(zero|one|two|few|many|other)$/, "");
    out.add(base);
    if (child && typeof child === "object" && !Array.isArray(child)) flatKeys(child, path, out);
  }
  return out;
};
const ALL_KEYS = flatKeys(JSON.parse(readFileSync(new URL("../src/i18n/locales/es.json", import.meta.url), "utf8")));

const llavesCrudas = async (page) => {
  const texto = await page.evaluate(() => document.body.innerText);
  return [...new Set((texto.match(/[A-Za-z][A-Za-z0-9]*(?:\.[A-Za-z0-9_]+)+/g) || []).filter((token) => ALL_KEYS.has(token)))];
};

const esperarPantalla = async (page) => {
  await expect(page.locator("main, .admin-main, #root").first()).toBeVisible();
  await page.waitForLoadState("networkidle").catch(() => {});
};

for (const idioma of ["es", "en"]) {
  test.describe(`Traducciones repartidas · ${idioma === "es" ? "español" : "inglés"}`, () => {
    test.beforeEach(async ({ page, isMobile }) => {
      // El inglés es lo mismo en teléfono: se revisa solo en escritorio para no repetir 60 pantallas.
      test.skip(idioma === "en" && isMobile, "inglés solo en escritorio");
      await page.addInitScript((lang) => localStorage.setItem("acl_language", lang), idioma);
    });

    for (const ruta of PUBLICAS) {
      test(`pantalla pública ${ruta} sin llaves crudas`, async ({ page, go }) => {
        await go(ruta);
        await esperarPantalla(page);
        expect(await llavesCrudas(page), `llaves sin traducir en ${ruta}`).toEqual([]);
      });
    }

    for (const ruta of PANEL) {
      test(`panel ${ruta} sin llaves crudas`, async ({ page, go, seedAdminSession }) => {
        await seedAdminSession();
        await go(ruta);
        await esperarPantalla(page);
        expect(await llavesCrudas(page), `llaves sin traducir en ${ruta}`).toEqual([]);
      });
    }
  });
}

test("el sitio público no baja los textos del panel; entrar al panel sí los baja", async ({ page, go, seedAdminSession }) => {
  const pedidos = [];
  page.on("request", (request) => pedidos.push(request.url()));
  await go("/propiedades");
  await esperarPantalla(page);
  expect(pedidos.filter((url) => /\.admin-[A-Za-z0-9_-]+\.js/.test(url)), "el sitio público no debe pedir los textos del panel").toEqual([]);
  await seedAdminSession();
  await go("/admin/propiedades");
  await esperarPantalla(page);
  expect(pedidos.filter((url) => /es\.admin-[A-Za-z0-9_-]+\.js/.test(url)).length, "el panel sí baja sus textos").toBeGreaterThan(0);
});

test("548 · el inicio no baja los textos de las demás páginas; abrir una página pública sí", async ({ page, go }) => {
  const pedidos = [];
  page.on("request", (request) => pedidos.push(request.url()));
  await go("/");
  await esperarPantalla(page);
  expect(pedidos.filter((url) => /\.pages-[A-Za-z0-9_-]+\.js/.test(url)), "el inicio solo usa el núcleo").toEqual([]);
  await go("/aviso-de-privacidad");
  await esperarPantalla(page);
  expect(pedidos.filter((url) => /es\.pages-[A-Za-z0-9_-]+\.js/.test(url)).length, "una página pública sí baja sus textos").toBeGreaterThan(0);
  expect(await llavesCrudas(page)).toEqual([]);
});
