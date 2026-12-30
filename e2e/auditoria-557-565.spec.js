import { test, expect } from "./fixtures.js";

// Decimotercera tanda de la auditoría (557–565). En pruebas unitarias: la lista «ruta → archivos» que arma el build
// (scripts/routePreload.test.js), la página que se baja antes de pintar (src/lib/lazyRoute.test.jsx), las fotos de muestra en
// varios tamaños (src/lib/imageSizes.test.js) y los formatos de número reutilizados (src/lib/numberFormat.test.js).

const FICHA = "/propiedades/departamento-en-valle-del-guadiana-ACL-1005";
const ZONA = "/propiedades/zona/torreon";
const height = (locator) => locator.evaluate((el) => el.getBoundingClientRect().height);

// ¿La burbuja del chat, visible, queda encima de algo marcado con data-chat-avoid (buscador, chips o la barra «Lista / Mapa»)?
const burbujaTapa = (page) =>
  page.evaluate(() => {
    const burbuja = document.querySelector(".chat-widget__toggle");
    if (!burbuja || getComputedStyle(burbuja).visibility === "hidden" || getComputedStyle(burbuja).display === "none") return false;
    const b = burbuja.getBoundingClientRect();
    return [...document.querySelectorAll("[data-chat-avoid]")].some((el) => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.bottom > b.top && r.top < b.bottom && r.right > b.left && r.left < b.right;
    });
  });

test.describe("Auditoría 557–565", () => {
  test("celular chico: la burbuja del chat no tapa «Mapa» ni el buscador, y reaparece al bajar (557)", async ({ page, go, isMobile }) => {
    test.skip(!isMobile, "solo celular");
    await page.setViewportSize({ width: 375, height: 667 });
    for (const path of ["/propiedades", "/rentas", ZONA]) {
      await go(path);
      const mapa = page.locator(".properties-page__view-toggle button").nth(1);
      // 641: sin resultados (en la demo, /rentas) no hay botones de orden ni de «Lista / Mapa» que tapar.
      const sinResultados = path === "/rentas";
      if (sinResultados) await expect(page.getByRole("search")).toBeVisible();
      else await expect(mapa).toBeVisible();
      // La pantalla con el logo (1.5 s la primera vez) tapa todo mientras está.
      await expect(page.locator(".loading-screen")).toHaveCount(0);
      await expect.poll(() => burbujaTapa(page)).toBe(false);
      if (sinResultados) continue;
      // El toque en el centro de «Mapa» llega al botón, no a la burbuja.
      const llega = await mapa.evaluate((el) => {
        const r = el.getBoundingClientRect();
        return el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
      });
      expect(llega, path).toBe(true);
    }
    // Más abajo, con el listado bajo la burbuja, vuelve a verse.
    await go("/propiedades");
    await page.evaluate(() => window.scrollTo(0, document.querySelector(".properties-page__toolbar").getBoundingClientRect().bottom + window.scrollY + 300));
    await expect(page.locator(".chat-widget__toggle")).toBeVisible();
    await expect(page.locator(".chat-widget__toggle")).not.toHaveClass(/chat-widget__toggle--tucked/);
  });

  test("entrar directo a una página: su código se pide desde el HTML y nunca se ve «cargando»; el inicio ya no viaja con todas (558)", async ({ page, go, request }) => {
    // Solo cuenta el «cargando» de la ruta (el de <Suspense>, fuera de #main-content); el de la ficha mientras llegan los datos
    // de la propiedad va dentro de la página y es otra cosa.
    await page.addInitScript(() => {
      window.__cargando = 0;
      new MutationObserver(() => {
        if ([...document.querySelectorAll(".loading-state")].some((el) => !el.closest("#main-content"))) window.__cargando += 1;
      }).observe(document, { childList: true, subtree: true });
    });
    const pedidos = [];
    page.on("request", (r) => pedidos.push(new URL(r.url()).pathname));

    for (const [path, listo] of [
      [FICHA, ".property-detail h1"],
      ["/", ".hero h1"],
      ["/propiedades", ".properties-grid .property-card"],
    ]) {
      pedidos.length = 0;
      await go(path);
      await expect(page.locator(listo).first()).toBeVisible();
      expect(await page.evaluate(() => window.__cargando), path).toBe(0);
      expect(pedidos.some((p) => /^\/assets\/route-preload-[0-9a-f]+\.js$/.test(p)), path).toBe(true);
    }

    // Los estilos del inicio ya no van en el HTML que comparten todas las páginas.
    const html = await (await request.get(FICHA)).text();
    expect(html).toMatch(/<script async src="\/assets\/route-preload-[0-9a-f]+\.js">/);
    expect(html).not.toMatch(/<link[^>]+href="\/assets\/Home-[\w-]+\.css"/);
  });

  test("fotos de muestra: las tarjetas ofrecen varios tamaños (559)", async ({ page, go }) => {
    await go("/propiedades");
    const foto = page.locator(".properties-grid .property-card").first().locator("img").first();
    const srcset = await foto.getAttribute("srcset");
    test.skip(!srcset && !(await foto.getAttribute("src"))?.includes("images.unsplash.com"), "la demostración no usa fotos de muestra");
    expect(srcset).toContain("320w");
    expect(srcset).toContain("480w");
    await expect(foto).toHaveAttribute("sizes", /100vw/);
  });

  test("controles de al menos 24 px de alto: aviso por WhatsApp o correo, mensualidad, simulador, créditos de la privada (561)", async ({ page, go }) => {
    await go(FICHA);
    const opcion = page.locator(".alert-signup__method label").first();
    await opcion.scrollIntoViewIfNeeded();
    expect(await height(opcion)).toBeGreaterThanOrEqual(24);
    const barra = page.locator(".mortgage-calc__control input[type=range]").first();
    expect(await height(barra)).toBeGreaterThanOrEqual(24);

    await go("/simulador-credito");
    // 737: la calculadora de la subcuenta va plegada.
    await page.getByRole("heading", { name: /subcuenta/i }).click();
    const casilla = page.locator(".ssv-calc-table__row input").first();
    await expect(casilla).toBeVisible();
    expect(await height(casilla)).toBeGreaterThanOrEqual(24);

    await go("/desarrollos/privada-los-encinos");
    const enlace = page.locator(".dev-terms__link").first();
    if (await enlace.count()) expect(await height(enlace)).toBeGreaterThanOrEqual(24);
  });

  test("preguntas frecuentes de la zona: tarjetas como las de la ficha, fáciles de tocar (562)", async ({ page, go, press }) => {
    await go(ZONA);
    const pregunta = page.locator(".zone-faq .faq-item").first();
    await pregunta.scrollIntoViewIfNeeded();
    await expect(pregunta).toBeVisible();
    expect(await pregunta.evaluate((el) => getComputedStyle(el).borderTopStyle)).toBe("solid");
    expect(await height(pregunta.locator("summary"))).toBeGreaterThanOrEqual(44);
    await press(pregunta.locator("summary"));
    await expect(pregunta.locator("p")).toBeVisible();

    await go(FICHA);
    await expect(page.locator(".property-detail__faq .faq-item").first()).toBeAttached();
  });

  test("ficha: «¿A cuánto queda…?» y «Calcula tu mensualidad» ya no van pegadas (563)", async ({ page, go }) => {
    await go(FICHA);
    const calc = page.locator(".mortgage-calc");
    await calc.scrollIntoViewIfNeeded();
    const separacion = await calc.evaluate((el) => {
      const antes = document.querySelector(".travel-time");
      return antes ? el.getBoundingClientRect().top - antes.getBoundingClientRect().bottom : null;
    });
    test.skip(separacion === null, "esta propiedad no muestra el cálculo de distancia");
    expect(separacion).toBeGreaterThanOrEqual(12);
  });

  test("zona en celular: las cifras van de dos en dos (564)", async ({ page, go, isMobile }) => {
    test.skip(!isMobile, "solo celular");
    await go(ZONA);
    const cifras = page.locator(".zone-stats:not(.zone-stats--loading) li");
    await expect(cifras.first()).toBeVisible();
    test.skip((await cifras.count()) < 2, "la zona tiene una sola cifra");
    const [a, b] = await Promise.all([cifras.nth(0).boundingBox(), cifras.nth(1).boundingBox()]);
    expect(Math.abs(a.y - b.y)).toBeLessThan(2);
    expect(b.x).toBeGreaterThan(a.x + a.width - 1);
  });

  test("calculadora: título de 60 caracteres o menos (565)", async ({ page, go }) => {
    await go("/calculadora");
    await expect(page).toHaveTitle(/^¿Cuánto vale tu casa en Torreón\?/);
    expect((await page.title()).length).toBeLessThanOrEqual(60);
  });
});
