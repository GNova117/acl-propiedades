import { test, expect } from "./fixtures.js";

// Novena tanda de la auditoría (507–520). Lo demás de esta tanda ya tiene su prueba junto a la anterior: 509 en public.spec.js,
// 513 en auditoria-a-y-b.spec.js, 520 en auditoria-301-506.spec.js; 511, 512, 516 y 519 en pruebas unitarias.

test.describe("Auditoría 507–520", () => {
  test("ficha: WhatsApp, Llamar y «que me llamen» van en la barra lateral, junto a «Agendar visita» (507)", async ({ page, go, isMobile }) => {
    await go("/propiedades/prop-1");
    const lateral = page.locator(".property-detail__sidebar");
    await expect(lateral.locator(".schedule-visit-card")).toBeVisible();
    const tarjeta = lateral.locator(".contact-request-card");
    await expect(tarjeta.getByRole("link", { name: "WhatsApp" })).toHaveAttribute("href", /^https:\/\/wa\.me\/\d+\?text=/);
    await expect(tarjeta.getByRole("link", { name: /Llamar a la oficina/ })).toHaveAttribute("href", /^tel:\+52\d{10}$/);
    await expect(tarjeta.locator("input[name=phone]")).toBeVisible();
    // En escritorio la barra lateral acompaña al bajar (fija) y, si mide más que la pantalla, se desplaza por dentro.
    if (!isMobile) {
      await expect(lateral).toHaveCSS("position", "sticky");
      const cabe = await lateral.evaluate((el) => el.getBoundingClientRect().height <= window.innerHeight);
      expect(cabe).toBe(true);
    }
  });

  test("ficha en escritorio: el título usa el ancho, «Propiedades similares» llena la fila y las secciones tienen aire (514)", async ({ page, go, isMobile }) => {
    test.skip(isMobile, "solo escritorio");
    await go("/propiedades/departamento-en-centro-de-torreon-ACL-1004");
    const renglones = await page.locator(".property-detail h1").evaluate((h) => Math.round(h.getBoundingClientRect().height / parseFloat(getComputedStyle(h).lineHeight)));
    expect(renglones).toBeLessThanOrEqual(2);
    const similares = page.locator(".property-detail__similar");
    await expect(similares.locator("h2")).toHaveText("Propiedades similares que podrían interesarte");
    // Del mismo tipo solo hay otro departamento: se completa con otra propiedad en venta de precio parecido.
    expect(await similares.locator(".property-detail__similar-item").count()).toBeGreaterThanOrEqual(2);
    const aire = await page.locator(".property-detail__main > section:not(.card)").nth(1).evaluate((el) => parseFloat(getComputedStyle(el).marginTop));
    expect(aire).toBeGreaterThanOrEqual(24);
  });

  test("la barra de contacto del celular cabe completa a 320 px y WhatsApp lleva su logotipo (508)", async ({ page, go, isMobile }) => {
    test.skip(!isMobile, "solo celular");
    await page.setViewportSize({ width: 320, height: 640 });
    await go("/propiedades/prop-1");
    const barra = page.locator(".mobile-contact-bar");
    await expect(barra).toBeVisible();
    const recortes = await barra.evaluate((el) => [el, ...el.children].map((c) => c.scrollWidth - c.clientWidth));
    expect(recortes.every((px) => px <= 0)).toBe(true);
    const whatsapp = barra.getByRole("link", { name: "WhatsApp" });
    await expect(whatsapp.locator("svg")).toBeVisible();
  });

  test("el saludo de temporada se puede cerrar y no vuelve en esta temporada (510)", async ({ page, go, press }) => {
    await go("/?temporada=navidad");
    const guirnalda = page.locator(".seasonal-garland[data-season='navidad']");
    await expect(guirnalda).toBeVisible();
    await press(guirnalda.getByRole("button", { name: "Ocultar saludo" }));
    await expect(page.locator(".seasonal-garland")).toHaveCount(0);
    await go("/?temporada=navidad");
    await expect(page.locator(".seasonal-garland")).toHaveCount(0);
    // Otra temporada sí se muestra.
    await go("/?temporada=halloween");
    await expect(page.locator(".seasonal-garland[data-season='halloween']")).toBeVisible();
  });

  test("en celular el saludo va en un renglón y el botón del buscador se ve sin bajar (510)", async ({ page, go, isMobile }) => {
    test.skip(!isMobile, "solo celular");
    await go("/?temporada=navidad");
    const saludo = page.locator(".seasonal-garland__greeting");
    const alto = await saludo.evaluate((el) => el.getBoundingClientRect().height);
    expect(alto).toBeLessThan(44);
    const boton = await page.locator(".search-bar__submit").boundingBox();
    const pantalla = page.viewportSize();
    expect(boton.y + boton.height).toBeLessThanOrEqual(pantalla.height);
  });

  test("/desarrollos no salta al cargar: el pie no aparece a media pantalla mientras llegan los datos (515)", async ({ page }) => {
    await page.addInitScript(() => {
      window.__cls = 0;
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) if (!entry.hadRecentInput) window.__cls += entry.value;
      }).observe({ type: "layout-shift", buffered: true });
    });
    await page.goto("/desarrollos", { waitUntil: "networkidle" });
    await expect(page.locator(".development-card").first()).toBeVisible();
    await page.waitForTimeout(500);
    expect(await page.evaluate(() => window.__cls)).toBeLessThan(0.1);
  });
});
