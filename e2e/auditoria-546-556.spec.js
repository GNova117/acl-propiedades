import AxeBuilder from "@axe-core/playwright";
import { test, expect } from "./fixtures.js";

// Duodécima tanda de la auditoría (546–556). En pruebas unitarias: la foto de portada y su precarga (src/lib/heroMedia.test.js,
// server/middlewareHero.test.js), el reparto de traducciones en tres partes (src/i18n/split.test.js; en el navegador,
// e2e/i18n-reparto.spec.js), la prioridad de la primera foto de las tarjetas (src/components/PropertyImageCarousel.test.jsx), el
// sitemap con /desarrollos y sus fotos (server/sitemapXml.test.js) y el horario en un renglón (src/lib/officeSettings.test.js).

const PRIVADA = "/desarrollos/privada-los-encinos";
const fontPx = (locator) => locator.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));

test.describe("Auditoría 546–556", () => {
  test("inicio: la foto de portada es una imagen con tamaños y prioridad alta, solo en el inicio (547)", async ({ page, go }) => {
    await go("/");
    const foto = page.locator(".hero .hero__photo");
    await expect(foto).toHaveCount(1);
    await expect(foto).toHaveAttribute("fetchpriority", "high");
    await expect(foto).toHaveAttribute("alt", "");
    const srcset = await foto.getAttribute("srcset");
    if (srcset) {
      expect(srcset).toContain("640w");
      await expect(foto).toHaveAttribute("sizes", "100vw");
    }
    // La sección ya no pinta la foto como fondo de CSS (no se podía precargar ni elegir tamaño).
    const fondo = await page.locator(".hero").evaluate((el) => getComputedStyle(el).backgroundImage);
    expect(fondo).toBe("none");
  });

  test("desarrollos del inicio en celular: la franja empieza a la izquierda (546)", async ({ page, go, isMobile }) => {
    test.skip(!isMobile, "solo celular");
    await go("/");
    const grid = page.locator(".home-developments__grid");
    await grid.scrollIntoViewIfNeeded();
    const primera = grid.locator(":scope > *").first();
    await expect(primera).toBeVisible();
    const [caja, contenedor, margen] = await Promise.all([
      primera.boundingBox(),
      grid.boundingBox(),
      grid.evaluate((el) => parseFloat(getComputedStyle(el).paddingLeft)),
    ]);
    // Antes, centrada, la primera tarjeta quedaba cortada a la izquierda (x negativa) y no se podía deslizar hasta ella.
    expect(caja.x).toBeGreaterThanOrEqual(0);
    expect(Math.abs(caja.x - (contenedor.x + margen))).toBeLessThan(2);
  });

  test("listado: las dos primeras fotos se piden de inmediato y con prioridad; las demás esperan (549)", async ({ page, go }) => {
    await go("/propiedades");
    // La primera foto de cada tarjeta (la tarjeta también lleva la foto del asesor).
    const foto = (i) => page.locator(".properties-grid .property-card").nth(i).locator("img").first();
    await expect(foto(2)).toBeAttached();
    for (const i of [0, 1]) {
      await expect(foto(i)).toHaveAttribute("loading", "eager");
      await expect(foto(i)).toHaveAttribute("fetchpriority", "high");
    }
    await expect(foto(2)).toHaveAttribute("loading", "lazy");
    await expect(foto(2)).not.toHaveAttribute("fetchpriority", "high");
  });

  test("modelos de una privada en celular: filas compactas con la foto a la izquierda (550)", async ({ page, go, isMobile }) => {
    await go(PRIVADA);
    const modelo = page.locator("#modelos .dev-model").first();
    await modelo.scrollIntoViewIfNeeded();
    await expect(modelo).toBeVisible();
    const caja = await modelo.boundingBox();
    if (isMobile) {
      expect(caja.height).toBeLessThan(260);
      const [foto, datos] = await Promise.all([modelo.locator(".dev-model__image").boundingBox(), modelo.locator(".dev-model__body").boundingBox()]);
      expect(datos.x).toBeGreaterThanOrEqual(foto.x + foto.width - 1);
    } else {
      expect(caja.height).toBeGreaterThan(300);
    }
  });

  test("ficha de un lote: «Llamar», fotos con nombre y «Quiero que me llamen» lleva al formulario con el lote escrito (551)", async ({ page, go, press }) => {
    await go(`${PRIVADA}?lote=2-6`);
    const dialogo = page.getByRole("dialog");
    await expect(dialogo).toBeVisible();
    const titulo = (await dialogo.getByRole("heading", { level: 2 }).textContent()).trim();

    await expect(dialogo.getByRole("link", { name: /^Llamar a la oficina al / })).toHaveAttribute("href", /^tel:\+52\d{10}$/);
    const miniaturas = dialogo.locator(".dev-dialog__thumbs button");
    const cuantas = await miniaturas.count();
    if (cuantas > 1) {
      await expect(miniaturas.first()).toHaveAccessibleName(`Foto 1 de ${cuantas}`);
      await expect(miniaturas.first()).toHaveAttribute("aria-current", "true");
    }

    await press(dialogo.getByRole("button", { name: "Quiero que me llamen" }));
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page).not.toHaveURL(/lote=/);
    const mensaje = page.locator("#contacto #contact-message");
    await expect(mensaje).toHaveValue(new RegExp(`^Quiero que me llamen para platicar del ${titulo} \\(`));
    await expect(mensaje).toHaveValue(/Privada Los Encinos/);
    // El cursor queda en el primer dato que falta (el nombre) y la página bajó al formulario.
    await expect(page.locator("#contact-name")).toBeFocused();
    await expect(page.locator("#contacto")).toBeInViewport();
  });

  test("títulos en orden y el saludo de temporada dentro de una región con nombre (553)", async ({ page, go }) => {
    for (const ruta of ["/", "/propiedades", "/propiedades/zona/torreon", "/terrenos", "/desarrollos", "/contacto", "/nosotros", "/aviso-de-privacidad", "/mi-espacio"]) {
      await go(ruta);
      await expect(page.locator("main, #main-content").first()).toBeVisible();
      await page.waitForLoadState("networkidle").catch(() => {});
      const { violations } = await new AxeBuilder({ page }).withRules(["heading-order", "region"]).analyze();
      expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`), ruta).toEqual([]);
    }
    await go("/");
    const saludo = page.locator(".seasonal-garland__greeting");
    if (await saludo.count()) await expect(page.getByRole("complementary", { name: "Saludo de temporada" })).toBeVisible();
  });

  test("página de una ciudad: la franja de datos no empuja el listado al llegar (554)", async ({ page, go }) => {
    await page.addInitScript(() => {
      window.__cls = 0;
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) if (!entry.hadRecentInput) window.__cls += entry.value;
      }).observe({ type: "layout-shift", buffered: true });
    });
    await go("/propiedades/zona/torreon");
    await expect(page.locator(".zone-stats:not(.zone-stats--loading)")).toBeVisible();
    await expect(page.locator(".zone-stats--loading")).toHaveCount(0);
    await page.waitForLoadState("networkidle").catch(() => {});
    expect(await page.evaluate(() => window.__cls)).toBeLessThan(0.1);
  });

  test("horario de la oficina en un renglón en Contacto y Nosotros (555)", async ({ page, go }) => {
    const renglon = "Lunes a viernes: 8:00 AM – 2:00 PM y 4:00 PM – 6:00 PM";
    await go("/contacto");
    await expect(page.locator(".contact-page__hours")).toHaveText([renglon]);
    await go("/nosotros");
    await expect(page.locator(".about-page__block").filter({ hasText: renglon })).toHaveCount(1);
  });

  test("panel en celular: ningún texto fijo de menos de 12 px (556)", async ({ page, go, seedAdminSession, isMobile }) => {
    test.skip(!isMobile, "solo celular");
    await seedAdminSession();
    await go("/admin");
    const etiquetas = page.locator(".admin-tabbar__label");
    await expect(etiquetas.first()).toBeVisible();
    expect(await fontPx(etiquetas.first())).toBeGreaterThanOrEqual(12);

    await go("/admin/agenda");
    await expect(page.locator(".admin-layout__content")).toBeVisible();
    const dias = page.locator(".agenda-calendar__weekdays span");
    if (await dias.count()) expect(await fontPx(dias.first())).toBeGreaterThanOrEqual(12);

    await go("/admin/reportes");
    await expect(page.locator(".admin-layout__content")).toBeVisible();
    const meses = page.locator(".sr-chart__months span");
    if (await meses.count()) expect(await fontPx(meses.first())).toBeGreaterThanOrEqual(12);
  });
});
