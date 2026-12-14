import { test, expect } from "./fixtures.js";

// Undécima tanda de la auditoría (534–545). En pruebas unitarias: la pantalla de arranque en el HTML
// (scripts/bootSplash.test.js) y el recorte de descripciones para Google (src/lib/seoText.test.js).

const PRIVADA = "/desarrollos/privada-los-encinos";
const TORRE = "/desarrollos/torre-aurora";
const FICHA = "/propiedades/casa-en-residencial-senderos-ACL-1001";

const tipos = (page) =>
  page.locator('script[type="application/ld+json"]').evaluateAll((scripts) => scripts.flatMap((s) => [].concat(JSON.parse(s.textContent))));

test.describe("Auditoría 534–545", () => {
  test("mapa de la ficha: «Pantalla completa» ya no tapa Calles/Satélite (534) y los botones dicen su nombre en español (540)", async ({ page, go }) => {
    await go(FICHA);
    const mapa = page.locator(".property-map").first();
    await mapa.scrollIntoViewIfNeeded();
    // elementFromPoint ve la pantalla con el logo (1.5 s la primera vez) si aún está encima.
    await expect(page.locator(".loading-screen")).toHaveCount(0);
    const capas = mapa.locator(".leaflet-control-layers-toggle");
    await expect(capas).toHaveAttribute("title", "Tipo de mapa: calles o satélite");
    await expect(mapa.locator(".leaflet-control-zoom-in")).toHaveAttribute("title", "Acercar");
    await expect(mapa.locator(".leaflet-control-zoom-out")).toHaveAttribute("aria-label", "Alejar");
    // Lo que está en el centro del botón de capas es el propio botón (antes era «Pantalla completa»).
    const alcanzable = await capas.evaluate((el) => {
      const b = el.getBoundingClientRect();
      const arriba = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
      return arriba === el || el.contains(arriba);
    });
    expect(alcanzable).toBe(true);
    const [boton, selector] = await Promise.all([mapa.locator(".map-fullscreen-btn").boundingBox(), mapa.locator(".leaflet-control-layers").boundingBox()]);
    expect(boton.y).toBeGreaterThanOrEqual(selector.y + selector.height);
  });

  test("tarjeta del inicio en celular: la clave no se parte (537)", async ({ page, go, isMobile }) => {
    test.skip(!isMobile, "solo celular");
    await go("/");
    const clave = page.locator(".property-card__code").first();
    await expect(clave).toBeVisible();
    const alto = await clave.evaluate((el) => el.getBoundingClientRect().height);
    expect(alto).toBeLessThan(22);
  });

  test("lotes en celular: una fila compacta con la etiqueta junto al título (535)", async ({ page, go, isMobile }) => {
    await go(PRIVADA);
    const lote = page.locator("#lotes .dev-unit").first();
    await expect(lote).toBeVisible();
    const caja = await lote.boundingBox();
    if (isMobile) {
      expect(caja.height).toBeLessThan(230);
      // Foto a la izquierda, datos a la derecha.
      const [foto, datos] = await Promise.all([lote.locator(".dev-unit__image").boundingBox(), lote.locator(".dev-unit__body").boundingBox()]);
      expect(datos.x).toBeGreaterThanOrEqual(foto.x + foto.width - 1);
      await expect(page.locator("#lotes .dev-unit__tag--inline").first()).toBeVisible();
      await expect(page.locator("#lotes .dev-unit__image .dev-unit__tag").first()).toBeHidden();
    } else {
      expect(caja.height).toBeGreaterThan(300);
      await expect(page.locator("#lotes .dev-unit__tag--inline").first()).toBeHidden();
    }
  });

  test("formas de pago: en la barra de secciones, el ejemplo una sola vez y en celular se deslizan de lado (536)", async ({ page, go, press, isMobile }) => {
    await go(PRIVADA);
    const barra = page.getByRole("navigation", { name: "Secciones del desarrollo" });
    await expect(barra.getByRole("link").first()).toHaveText("Formas de pago");
    const seccion = page.getByRole("region", { name: "Formas de pago" });
    await expect(seccion.getByText(/Montos de ejemplo con el precio desde/)).toHaveCount(1);
    const tarjetas = seccion.locator(".dev-payments__grid");
    if (isMobile) {
      await expect(tarjetas).toHaveAttribute("tabindex", "0");
      await expect(seccion.getByRole("group", { name: /3 formas de pago; desliza de lado/ })).toBeVisible();
      expect(await tarjetas.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
    } else {
      await expect(tarjetas).not.toHaveAttribute("tabindex", /.*/);
    }
    await press(barra.getByRole("link", { name: "Formas de pago" }));
    await expect(seccion.getByRole("heading", { level: 2 })).toBeInViewport();
  });

  test("mapa de la torre: el modelo en 12 px y solo el número tachado en lo vendido (541)", async ({ page, go, isMobile }) => {
    test.skip(isMobile, "en celular el mapa no muestra el modelo");
    await go(TORRE);
    await expect(page.locator(".dev-map__model").first()).toHaveCSS("font-size", "12px");
    const vendida = page.locator(".dev-map__cell--vendida").first();
    await expect(vendida.locator(".dev-map__number")).toHaveCSS("text-decoration-line", "line-through");
    await expect(vendida.locator(".dev-map__model")).toHaveCSS("text-decoration-line", "none");
  });

  test("ficha de un lote: «Comercializa» cabe en su lugar (542)", async ({ page, go }) => {
    await go(`${PRIVADA}?lote=2-6`);
    const franja = page.getByRole("dialog").locator(".dev-provenance");
    await expect(franja).toBeVisible();
    const desbordes = await franja.locator(".dev-provenance__role").evaluateAll((roles) => roles.filter((r) => r.scrollWidth > r.clientWidth + 1).map((r) => r.textContent));
    expect(desbordes).toEqual([]);
  });

  test("descripciones y títulos que Google no corta (543) y la lista de desarrollos y artículos (544)", async ({ page, go }) => {
    for (const ruta of ["/desarrollos", "/nosotros", "/aviso-de-privacidad"]) {
      await go(ruta);
      const descripcion = await page.locator('meta[name="description"]').getAttribute("content");
      expect(descripcion.length, ruta).toBeLessThanOrEqual(160);
    }
    await go("/comparar-creditos");
    expect((await page.title()).length).toBeLessThanOrEqual(60);

    await go("/desarrollos");
    await expect.poll(async () => (await tipos(page)).find((x) => x["@type"] === "ItemList")?.itemListElement?.length ?? 0).toBeGreaterThan(1);
    const lista = (await tipos(page)).find((x) => x["@type"] === "ItemList");
    expect(lista.itemListElement.map((x) => new URL(x.url).pathname)).toEqual(expect.arrayContaining([PRIVADA, TORRE]));
    await go("/blog");
    await expect.poll(async () => (await tipos(page)).find((x) => x["@type"] === "ItemList")?.itemListElement?.[0]?.url ?? "").toMatch(/\/blog\/.+/);
  });

  test("pantalla de arranque: el logo viene en el HTML y se quita al montar la app (538)", async ({ page, go, request }) => {
    const html = await (await request.get("/")).text();
    expect(html).toMatch(/<div id="root"><\/div>\s*<div id="boot-splash"[^>]*aria-hidden="true"/);
    await go("/");
    await expect(page.locator(".property-card").first()).toBeVisible();
    await expect(page.locator("#boot-splash")).toHaveCount(0);
  });
});
