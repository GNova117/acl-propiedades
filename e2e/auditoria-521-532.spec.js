import { test, expect } from "./fixtures.js";

// Décima tanda de la auditoría (521–532, más lo que quedaba de la 518). En pruebas unitarias: textos para Google y WhatsApp
// (lib/developments.test.js, server/middlewareDevelopment.test.js), datos estructurados (lib/structuredData.test.js), precarga
// y respaldo de fuentes (scripts/fontPreload.test.js, scripts/fonts.test.js).

const PRIVADA = "/desarrollos/privada-los-encinos";

const medirCls = async (page) =>
  page.addInitScript(() => {
    window.__cls = 0;
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) if (!entry.hadRecentInput) window.__cls += entry.value;
    }).observe({ type: "layout-shift", buffered: true });
  });

test.describe("Auditoría 521–532", () => {
  test("la ficha de un desarrollo no salta al cargar (521) y el inicio tampoco (522)", async ({ page }) => {
    await medirCls(page);
    await page.goto(PRIVADA, { waitUntil: "networkidle" });
    await expect(page.locator(".dev-units .dev-unit").first()).toBeVisible();
    await page.waitForTimeout(400);
    expect(await page.evaluate(() => window.__cls)).toBeLessThan(0.1);
    await page.goto("/", { waitUntil: "networkidle" });
    await expect(page.locator(".property-card").first()).toBeVisible();
    await page.waitForTimeout(400);
    expect(await page.evaluate(() => window.__cls)).toBeLessThan(0.1);
  });

  test("las fuentes se precargan y tienen respaldo con sus medidas (522)", async ({ page, go }) => {
    await go("/");
    const precargas = await page.locator('link[rel="preload"][as="font"]').evaluateAll((links) => links.map((l) => l.getAttribute("href")));
    expect(precargas.some((href) => /inter-latin-wght-normal/.test(href))).toBe(true);
    expect(precargas.some((href) => /rajdhani-latin-700-normal/.test(href))).toBe(true);
    const cuerpo = await page.evaluate(() => getComputedStyle(document.body).fontFamily);
    expect(cuerpo).toMatch(/^Inter, "Inter Fallback"/);
  });

  test("«Enviar mensaje» del desarrollo ya no es blanco sobre blanco; WhatsApp sí es blanco sobre el azul (523)", async ({ page, go }) => {
    await go(PRIVADA);
    const whatsapp = page.locator(".dev-cta__inner .btn-primary");
    await expect(whatsapp).toHaveCSS("background-color", "rgb(255, 255, 255)");
    await expect(whatsapp.locator("svg")).toBeVisible();
    const enviar = page.locator(".dev-cta__form").getByRole("button", { name: "Enviar mensaje" });
    await expect(enviar).toBeVisible();
    await expect(enviar).not.toHaveCSS("background-color", "rgb(255, 255, 255)");
  });

  test("listado en celular: un solo «Filtros», sin «Limpiar» de más y la primera tarjeta más arriba (524)", async ({ page, go, isMobile }) => {
    test.skip(!isMobile, "solo celular");
    await go("/propiedades");
    await expect(page.locator(".property-card").first()).toBeVisible();
    await expect(page.locator(".property-filters__header h2")).toBeHidden();
    await expect(page.getByRole("button", { name: "Limpiar filtros" })).toBeHidden();
    // «Lista» y «Mapa»: el nombre accesible es el mismo texto visible (sin aria-label que no lo contenga).
    await expect(page.locator(".properties-page__view-toggle").getByRole("button", { name: "Lista", exact: true })).toBeVisible();
    await expect(page.locator(".properties-page__view-toggle").getByRole("button", { name: "Mapa", exact: true })).toBeVisible();
    await expect(page.locator("#properties-search")).toHaveAttribute("placeholder", "Colonia, calle o palabra clave");
    // El orden y Lista/Mapa en el mismo renglón que el conteo.
    const [conteo, orden] = await Promise.all([page.locator(".properties-page__toolbar > span").boundingBox(), page.locator(".properties-page__toolbar select").boundingBox()]);
    expect(Math.abs(conteo.y + conteo.height / 2 - (orden.y + orden.height / 2))).toBeLessThan(12);
    const tarjeta = await page.locator(".property-card").first().boundingBox();
    expect(tarjeta.y).toBeLessThan(520);
    // Con un filtro puesto, el botón dice cuántos y aparece «Limpiar filtros».
    await go("/propiedades?tipo=casa");
    await expect(page.locator(".property-filters__toggle-count")).toHaveText("1");
    await expect(page.getByRole("button", { name: "Limpiar filtros" })).toBeVisible();
  });

  test("el enlace de un lote abre su ficha y el título de la pestaña es el del lote (525)", async ({ page, go }) => {
    await go(`${PRIVADA}?lote=2-6`);
    await expect(page.getByRole("dialog")).toBeVisible();
    await expect(page).toHaveTitle(/^Lote 6 · Manzana 2 · Privada Los Encinos/);
    await page.keyboard.press("Escape");
    await expect(page).toHaveTitle(/^Privada Los Encinos — /);
  });

  test("datos estructurados: el desarrollo con precio y migas (526), el listado y la zona (518)", async ({ page, go }) => {
    const tipos = async () =>
      page.locator('script[type="application/ld+json"]').evaluateAll((scripts) => scripts.flatMap((s) => [].concat(JSON.parse(s.textContent)).map((x) => x["@type"])));
    await go(PRIVADA);
    await expect.poll(tipos).toEqual(expect.arrayContaining(["RealEstateListing", "BreadcrumbList"]));
    const descripcion = await page.locator('meta[name="description"]').getAttribute("content");
    expect(descripcion).toMatch(/^Privada Los Encinos: privada residencial en .+\. Casas y lotes desde \$[\d,]+; \d+ de \d+ lotes disponibles\./);
    await go("/propiedades");
    await expect.poll(tipos).toContain("ItemList");
    await go("/propiedades/zona/torreon");
    await expect.poll(tipos).toEqual(expect.arrayContaining(["BreadcrumbList", "ItemList"]));
    await go("/calculadora");
    await expect(page).toHaveTitle(/^Calculadora: ¿cuánto vale tu casa en Torreón\?/);
  });

  test("privada: barra de secciones fija que lleva a cada parte (527)", async ({ page, go, press }) => {
    await go(PRIVADA);
    const barra = page.getByRole("navigation", { name: "Secciones del desarrollo" });
    // 536: «Formas de pago» se sumó al principio (va antes que Modelos en la página).
    await expect(barra.getByRole("link")).toHaveText(["Formas de pago", "Modelos", "Plano", "Lotes", "Amenidades", "Contacto"]);
    await press(barra.getByRole("link", { name: "Lotes" }));
    // El desplazamiento es suave: se espera a que el título llegue arriba. Queda a la vista, debajo de la barra (no tapado).
    await expect.poll(async () => (await page.locator("#lotes h2").boundingBox()).y, { timeout: 5000 }).toBeLessThan(page.viewportSize().height / 2);
    await page.waitForTimeout(300);
    const [titulo, caja] = await Promise.all([page.locator("#lotes h2").boundingBox(), barra.boundingBox()]);
    expect(titulo.y).toBeGreaterThanOrEqual(caja.y + caja.height - 1);
    await expect(barra.getByRole("link", { name: "Lotes" })).toHaveAttribute("aria-current", "true");
    await expect(barra).toHaveCSS("position", "sticky");
  });

  test("privada en celular: los filtros de lotes van plegados (527)", async ({ page, go, press, isMobile }) => {
    test.skip(!isMobile, "solo celular");
    await go(PRIVADA);
    const filtros = page.locator(".dev-filters");
    await expect(page.locator("#lotes .dev-results-bar > span")).toHaveText("21 lotes");
    await expect(filtros).toBeHidden();
    await press(page.getByRole("button", { name: "Filtrar lotes" }));
    await expect(filtros).toBeVisible();
    await filtros.locator("select").first().selectOption({ label: "Solo terreno" });
    await press(page.getByRole("button", { name: "Ocultar filtros" }));
    await expect(filtros).toBeHidden();
    await expect(page.locator(".dev-filters__count")).toHaveText("1");
  });

  test("el saludo de temporada solo sale en el inicio; en lo demás, solo los adornos (529)", async ({ page, go }) => {
    await go("/?temporada=navidad");
    await expect(page.locator(".seasonal-garland__greeting")).toBeVisible();
    await go("/propiedades?temporada=navidad");
    await expect(page.locator(".seasonal-garland[data-season='navidad']")).toBeVisible();
    await expect(page.locator(".seasonal-garland__greeting")).toHaveCount(0);
    const alto = await page.locator(".seasonal-garland").evaluate((el) => el.getBoundingClientRect().height);
    expect(alto).toBeLessThanOrEqual(58);
  });

  test("en celular no hay letra de menos de 12 px en el inicio, el listado ni la privada (530)", async ({ page, go, isMobile }) => {
    test.skip(!isMobile, "solo celular");
    for (const ruta of ["/", "/propiedades", PRIVADA, "/comparar-creditos"]) {
      await go(ruta);
      await page.waitForTimeout(300);
      const diminutas = await page.evaluate(() => {
        const out = [];
        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        let node;
        while ((node = walker.nextNode())) {
          const el = node.parentElement;
          if (!node.data.trim() || !el || !el.getClientRects().length || getComputedStyle(el).visibility === "hidden") continue;
          const size = parseFloat(getComputedStyle(el).fontSize);
          if (size < 12) out.push(`${el.className} ${size}px «${node.data.trim().slice(0, 20)}»`);
        }
        return out;
      });
      expect(diminutas, ruta).toEqual([]);
    }
  });

  test("Mi espacio tiene su h1 y la Carta de derechos una descripción corta (531)", async ({ page, go }) => {
    await go("/mi-espacio");
    await expect(page.getByRole("heading", { level: 1, name: "Mi espacio" })).toBeVisible();
    await go("/carta-de-derechos");
    const descripcion = await page.locator('meta[name="description"]').getAttribute("content");
    expect(descripcion.length).toBeLessThanOrEqual(160);
  });

  test("calculadora en escritorio: el resultado al lado del formulario (532)", async ({ page, go, isMobile }) => {
    test.skip(isMobile, "solo escritorio");
    await go("/calculadora");
    const [formulario, resultado] = await Promise.all([page.locator(".calculator-card__form").boundingBox(), page.locator(".calculator-card__result").boundingBox()]);
    expect(resultado.x).toBeGreaterThan(formulario.x + formulario.width);
    expect(resultado.y).toBeLessThan(formulario.y + 40);
  });
});
