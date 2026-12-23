import { test, expect } from "./fixtures.js";

// La página «Nosotros»: mapa de municipios, cifras de venta y lo opcional (historia, certificaciones y foto) que se captura en el panel.

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

test.describe("Nosotros", () => {
  test("el mapa lleva a las propiedades de cada municipio, sin nombres encimados ni fuera del cuadro", async ({ page, go, press }) => {
    await go("/nosotros");
    const enlaces = page.locator(".area-map__place a");
    await expect(enlaces).toHaveCount(6);
    await expect(enlaces.filter({ hasText: "Nuestra oficina" })).toContainText("Torreón");
    const problemas = await page.evaluate(() => {
      const mapa = document.querySelector(".area-map").getBoundingClientRect();
      const textos = [...document.querySelectorAll(".area-map__place a")].map((a) => {
        const rango = document.createRange();
        rango.selectNodeContents(a);
        return { nombre: a.textContent, cajas: [...rango.getClientRects()] };
      });
      const fuera = textos.filter((x) => x.cajas.some((c) => c.left < mapa.left || c.right > mapa.right)).map((x) => x.nombre);
      const encimados = textos.flatMap((x, i) =>
        textos.slice(i + 1).filter((y) => x.cajas.some((a) => y.cajas.some((b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom))).map((y) => `${x.nombre} / ${y.nombre}`),
      );
      return { fuera, encimados };
    });
    expect(problemas).toEqual({ fuera: [], encimados: [] });
    await press(enlaces.filter({ hasText: "Gómez Palacio" }));
    await page.waitForURL("**/propiedades/zona/gomez-palacio");
  });

  test("sin datos no deja títulos vacíos: ni ventas, ni historia, ni certificaciones, ni equipo", async ({ page, go }) => {
    await go("/");
    await page.evaluate(() => {
      const asesores = JSON.parse(localStorage.getItem("acl_local_advisors")).map((a) => ({ ...a, photo_url: null }));
      localStorage.setItem("acl_local_advisors", JSON.stringify(asesores));
    });
    await go("/nosotros");
    await expect(page.getByRole("heading", { name: "Cómo trabajamos" })).toBeVisible();
    await expect(page.locator(".about-page__values li")).toHaveCount(6);
    await expect(page.getByRole("heading", { name: "Nuestro equipo" })).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Certificaciones" })).toHaveCount(0);
    await expect(page.getByTestId("about-history")).toHaveCount(0);
    await expect(page.getByTestId("about-sales")).toHaveCount(0);
  });

  test("con ventas registradas dice cuántas y en cuánto tiempo", async ({ page, go }) => {
    await go("/");
    await page.evaluate(() => {
      const hace = (dias) => new Date(Date.now() - dias * 864e5).toISOString();
      const vendidas = ["prop-2", "prop-3", "prop-6"];
      const props = JSON.parse(localStorage.getItem("acl_local_properties"));
      for (const p of props) if (vendidas.includes(p.id)) Object.assign(p, { status: "vendida", active: true, created_at: hace(100) });
      localStorage.setItem("acl_local_properties", JSON.stringify(props));
      localStorage.setItem("acl_local_ventas", JSON.stringify(vendidas.map((id) => ({ id: `v-${id}`, property_id: id, advisor_id: "advisor-1", fecha_venta: hace(40).slice(0, 10), created_at: hace(40) }))));
    });
    await go("/nosotros");
    await expect(page.getByTestId("about-sales")).toHaveText("Hemos vendido 3 propiedades. En promedio, una propiedad se vende en 60 días.");
  });

  test("la historia, las certificaciones y la foto se capturan en el panel y aparecen en el sitio; la foto se puede quitar", async ({ page, seedAdminSession, go, press }) => {
    await seedAdminSession();
    await go("/admin/sitio");
    const textos = page.getByTestId("site-texts");
    await textos.locator("#st-es-about_history").fill("Historia de prueba.\n\nSegundo párrafo.");
    await textos.locator("#st-es-about_credentials").fill("Certificación uno\nCertificación dos");
    await textos.locator("#st-es-about_photoCaption").fill("El equipo de prueba");
    await press(textos.getByRole("button", { name: "Guardar" }));
    await expect(textos.getByRole("button", { name: "Volver a los originales" })).toBeEnabled();
    const foto = page.getByTestId("about-photo");
    await foto.locator("#about-photo-file").setInputFiles({ name: "equipo.png", mimeType: "image/png", buffer: PNG });
    await expect(foto.getByAltText("Foto actual de Nosotros")).toBeVisible();

    await go("/nosotros");
    const historia = page.getByTestId("about-history");
    await expect(historia).toContainText("Segundo párrafo.");
    await expect(historia.locator("figcaption")).toHaveText("El equipo de prueba");
    await expect(historia.locator("img")).toHaveCount(1);
    await expect(page.locator(".about-page__credentials li")).toHaveText(["Certificación uno", "Certificación dos"]);
    // En inglés, lo que solo está en español se muestra en español (marcado como tal), no se esconde.
    await go("/nosotros?lang=en");
    await expect(page.getByTestId("about-history").locator("p[lang=es]")).toContainText("Historia de prueba.");
    await go("/nosotros?lang=es");

    await go("/admin/sitio");
    await press(foto.getByRole("button", { name: "Quitar foto" }));
    await expect(foto.getByAltText("Foto actual de Nosotros")).toHaveCount(0);
    await go("/nosotros");
    await expect(page.getByTestId("about-history").locator("img")).toHaveCount(0);
    await expect(page.getByTestId("about-history")).toContainText("Historia de prueba.");
  });
});
