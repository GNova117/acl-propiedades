import AxeBuilder from "@axe-core/playwright";
import { test, expect } from "./fixtures.js";

// Decimocuarta tanda de la auditoría (566–581). En pruebas unitarias: las lecturas iguales que comparten una sola petición
// (src/lib/sharedReads.test.js) y el aviso en tiempo real que las olvida (src/lib/liveUpdates.test.js), el nombre propio de cada
// tabla con desplazamiento (src/lib/scrollableRegions.test.js) y las descripciones para Google, iguales en la página y en la
// vista previa al compartir (src/lib/siteCopy.test.js).

const height = (locator) => locator.evaluate((el) => el.getBoundingClientRect().height);
const fontPx = (locator) => locator.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));

// Suma de los desplazamientos de diseño (CLS) desde que se abre la página.
async function medirDesplazamientos(page) {
  await page.addInitScript(() => {
    window.__cls = 0;
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) if (!entry.hadRecentInput) window.__cls += entry.value;
    }).observe({ type: "layout-shift", buffered: true });
  });
}

test.describe("Auditoría 566–581", () => {
  test("arranque: el HTML pide la entrada, las librerías y el cargador de Rolldown, nada más (566)", async ({ request }) => {
    const html = await (await request.get("/")).text();
    const modulos = [...html.matchAll(/<script type="module"[^>]*src="([^"]+)"|<link rel="modulepreload"[^>]*href="([^"]+)"/g)].map((m) => m[1] || m[2]);
    // Antes eran ~45 archivos (muchos de menos de 1 kB) solo para arrancar.
    expect(modulos.length, modulos.join(", ")).toBeLessThanOrEqual(3);
    expect(modulos.some((src) => /\/assets\/vendor-[\w-]+\.js$/.test(src)), "las librerías van en su propio archivo").toBe(true);
    // Y un solo archivo de estilos para la carga inicial.
    expect([...html.matchAll(/<link rel="stylesheet"[^>]*href="\/assets\//g)].length).toBe(1);
  });

  test("la ficha abierta por una dirección vieja se corrige sin volver a montarse ni pedirse (569)", async ({ page, go }) => {
    await page.addInitScript(() => {
      window.__montajes = 0;
      new MutationObserver((cambios) => {
        for (const cambio of cambios) for (const nodo of cambio.addedNodes) if (nodo.id === "main-content") window.__montajes += 1;
      }).observe(document, { childList: true, subtree: true });
    });
    await go("/propiedades/prop-1");
    await expect(page).toHaveURL(/\/propiedades\/casa-en-residencial-senderos-ACL-1001$/);
    await expect(page.getByRole("heading", { level: 1, name: "Casa en Residencial Senderos" })).toBeVisible();
    // Antes la redirección cambiaba la clave del marco: la página se montaba otra vez y volvía a pedir la propiedad, sus
    // similares y las amenidades, y la visita se contaba doble.
    expect(await page.evaluate(() => window.__montajes)).toBe(1);
    // «Atrás» desde otra página regresa a la ficha ya con su dirección legible.
    await go("/contacto");
    await page.goBack();
    await expect(page).toHaveURL(/casa-en-residencial-senderos-ACL-1001$/);
    await expect(page.getByRole("heading", { level: 1, name: "Casa en Residencial Senderos" })).toBeVisible();
  });

  test("panel: «Pendientes de hoy», las cifras, el resumen de visitas, los ajustes y el menú no brincan al cargar (570–574)", async ({ page, go, seedAdminSession }) => {
    await seedAdminSession();
    await medirDesplazamientos(page);
    // Antes: 0.27 / 0.66 (panel), 0.22 / 0.49 (visitas) y 0.24 / 0.27 (ajustes del sitio) en escritorio / teléfono.
    for (const [ruta, listo] of [
      ["/admin", ".pending-today__title"],
      ["/admin/visitas", ".visits-filters"],
      ["/admin/sitio", "[data-testid='site-texts']"],
    ]) {
      await go(ruta);
      await expect(page.locator(listo)).toBeVisible();
      await page.waitForTimeout(500);
      const cls = await page.evaluate(() => window.__cls);
      expect(cls, `${ruta}: desplazamiento de diseño`).toBeLessThan(0.1);
    }
  });

  test("páginas públicas cortas: el pie empieza fuera de la vista y no brinca al llegar los datos (575)", async ({ page, go }) => {
    for (const ruta of ["/favoritos", "/blog", "/comparar"]) {
      await go(ruta);
      await expect(page.locator("#main-content h1")).toBeVisible();
      const { pie, alto, principal } = await page.evaluate(() => ({
        pie: document.querySelector("footer.site-footer").getBoundingClientRect().top,
        alto: window.innerHeight,
        principal: document.querySelector("#main-content").getBoundingClientRect().height,
      }));
      expect(principal, `${ruta}: el contenido ocupa al menos una pantalla`).toBeGreaterThanOrEqual(alto - 1);
      expect(pie, `${ruta}: el pie queda abajo de la pantalla`).toBeGreaterThanOrEqual(alto - 1);
    }
  });

  test("panel: un solo título principal por pantalla y encabezados sin saltos; cada tabla con desplazamiento con su nombre (576–578)", async ({ page, go, seedAdminSession }) => {
    test.setTimeout(90_000);
    await seedAdminSession();
    for (const ruta of [
      "/admin/zonas",
      "/admin/materiales",
      "/admin/roles",
      "/admin/construccion",
      "/admin/desarrollos",
      "/admin/blog",
      "/admin/clientes/nuevo",
      "/admin/mensajes/plantillas",
      "/admin/credito-infonavit",
      "/admin/documentos-legales",
      "/admin/sitio",
      "/admin/visitas",
      "/admin/reportes",
    ]) {
      await go(ruta);
      await expect(page.locator(".admin-layout__content h1"), ruta).toHaveCount(1);
      // Las tablas se marcan como zona con nombre un cuadro después de pintarse.
      await page.waitForTimeout(300);
      const { violations } = await new AxeBuilder({ page }).withRules(["page-has-heading-one", "heading-order", "landmark-unique"]).analyze();
      expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`), ruta).toEqual([]);
    }
  });

  test("panel: textos de 12 px como mínimo y controles de 24 px para tocarlos (579, 580)", async ({ page, go, seedAdminSession, isMobile }) => {
    await seedAdminSession();

    await go("/admin/mi-dia");
    const chip = page.locator(".prospect-chip").first();
    await expect(chip).toBeVisible();
    expect(await fontPx(chip)).toBeGreaterThanOrEqual(12);

    await go("/admin/desarrollos/dev-privada-los-encinos");
    const lote = page.locator(".dev-plan-editor__lot").first();
    await expect(lote).toBeVisible();
    expect(await fontPx(lote)).toBeGreaterThanOrEqual(12);
    const quitarFoto = page.locator(".image-uploader__remove").first();
    await expect(quitarFoto).toBeVisible();
    expect(await height(quitarFoto)).toBeGreaterThanOrEqual(24);

    await go("/admin/roles");
    const listas = page.locator(".admin-table select");
    await expect(listas.first()).toBeVisible();
    for (const lista of await listas.all()) expect(await height(lista)).toBeGreaterThanOrEqual(24);

    await go("/admin/ayuda");
    const buscador = page.locator(".admin-layout__content input[type=search]");
    expect(await height(buscador)).toBeGreaterThanOrEqual(24);
    const secciones = page.locator(".admin-layout__content summary");
    await expect(secciones.first()).toBeVisible();
    for (const seccion of (await secciones.all()).slice(0, 5)) expect(await height(seccion)).toBeGreaterThanOrEqual(24);

    await go("/admin/zonas");
    expect(await height(page.locator(".admin-zones-toolbar__search"))).toBeGreaterThanOrEqual(24);

    if (!isMobile) {
      await go("/admin/agenda");
      const dia = page.locator(".agenda-calendar__day-btn").first();
      await expect(dia).toBeVisible();
      expect(await height(dia)).toBeGreaterThanOrEqual(24);
    }
  });

  test("descripciones para Google: propias y de 120 a 160 caracteres en el listado, terrenos, locales, zonas, contacto y la guía (581)", async ({ page, go }) => {
    for (const [ruta, empieza] of [
      ["/propiedades", "Casas, departamentos y terrenos en venta y renta en Torreón, Gómez Palacio, Lerdo, Matamoros, Francisco I. Madero y San Pedro."],
      ["/terrenos", "Terrenos en Torreón, Gómez Palacio, Lerdo, Matamoros, Francisco I. Madero y San Pedro"],
      ["/locales-comerciales", "Locales comerciales en venta y renta en La Comarca Lagunera"],
      ["/propiedades/zona/torreon", "Casas, departamentos y terrenos en venta y renta en Torreón:"],
      ["/propiedades/zona/torreon/las-villas", "Casas, departamentos y terrenos en venta y renta en la colonia Las Villas, Torreón:"],
      ["/contacto", "Escríbenos, llámanos o mándanos WhatsApp"],
      ["/guia-del-comprador", "Presupuesto, créditos, documentos y el paso a paso"],
    ]) {
      await go(ruta);
      const descripcion = page.locator('meta[name="description"]');
      await expect(descripcion, ruta).toHaveAttribute("content", new RegExp(`^${empieza.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`));
      const texto = await descripcion.getAttribute("content");
      expect(texto.length, ruta).toBeGreaterThanOrEqual(120);
      expect(texto.length, ruta).toBeLessThanOrEqual(160);
    }
  });
});
