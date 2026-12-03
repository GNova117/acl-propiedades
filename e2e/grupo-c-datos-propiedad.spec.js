import { test, expect } from "./fixtures.js";

// Grupo C, tanda 1 (migración 0133): más datos en la propiedad — terreno y construcción, mantenimiento, privada, créditos,
// precio por m², filtro «privada» y orden por precio por m².

const siguiente = (page, press) => press(page.getByRole("button", { name: "Siguiente", exact: true }));

test.describe("Grupo C · más datos en la propiedad", () => {
  test("lo que se captura en el panel sale en la ficha pública (y lo vacío no)", async ({ page, seedAdminSession, go, press }) => {
    await seedAdminSession();
    await go("/admin/propiedades/prop-1");
    await page.selectOption("#p-type", "casa");
    await siguiente(page, press);
    await siguiente(page, press);
    const extras = page.getByTestId("property-extras");
    await expect(extras).toBeVisible();
    await extras.getByLabel("Terreno (m²)").fill("250");
    await extras.getByLabel("Construcción (m²)").fill("160");
    await extras.getByLabel("Cuota de mantenimiento mensual (MXN)").fill("1800");
    await extras.getByLabel("Está en privada o fraccionamiento cerrado").check();
    await extras.getByLabel("Infonavit").check();
    await extras.getByLabel("Contado").check();
    await press(page.locator("form.admin-form button[type=submit]").last());
    await page.waitForURL((u) => u.pathname === "/admin/propiedades");

    const guardada = await page.evaluate(() => JSON.parse(localStorage.getItem("acl_local_properties") || "[]").find((p) => p.id === "prop-1"));
    expect(guardada).toMatchObject({ land_m2: 250, built_m2: 160, maintenance_fee: 1800, gated_community: true, credit_types: ["infonavit", "contado"], zoning: null, has_elevator: null });

    await go("/propiedades/prop-1");
    const seccion = page.getByTestId("property-extras-detail");
    await expect(seccion).toBeVisible();
    await expect(seccion).toContainText("Terreno (m²): 250 m²");
    await expect(seccion).toContainText("Construcción (m²): 160 m²");
    await expect(seccion).toContainText("$1,800");
    await expect(seccion).toContainText("Privada o fraccionamiento cerrado");
    await expect(seccion).toContainText("Infonavit");
    await expect(seccion).toContainText("Contado");
    await expect(seccion).not.toContainText("Elevador");
    // Precio por m² con la construcción capturada.
    const precio = guardada.price;
    await expect(page.locator(".property-detail__per-m2")).toContainText(new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN", maximumFractionDigits: 0 }).format(Math.round((precio / 160) * 100) / 100).replace(/\s/g, " "));
  });

  test("una propiedad sin datos extra no muestra la sección «Más datos»", async ({ page, go }) => {
    await go("/propiedades/prop-2");
    await expect(page.locator("h1").first()).toBeVisible();
    await expect(page.getByTestId("property-extras-detail")).toHaveCount(0);
  });

  test("el listado se puede ordenar por menor precio por m² y filtrar por privada", async ({ page, seedAdminSession, go, press }) => {
    await seedAdminSession();
    // Una propiedad en privada (la demás no): se marca desde el formulario.
    await go("/admin/propiedades/prop-1");
    await page.selectOption("#p-type", "casa");
    await siguiente(page, press);
    await siguiente(page, press);
    await page.getByTestId("property-extras").getByLabel("Está en privada o fraccionamiento cerrado").check();
    await press(page.locator("form.admin-form button[type=submit]").last());
    await page.waitForURL((u) => u.pathname === "/admin/propiedades");

    await go("/propiedades?privada=1");
    await expect(page.locator(".property-card")).toHaveCount(1);

    await go("/propiedades?orden=price_per_m2");
    const cifras = await page.locator(".property-card__per-m2").allInnerTexts();
    expect(cifras.length).toBeGreaterThan(1);
    const valores = cifras.map((texto) => Number(texto.replace(/[^\d]/g, "")));
    expect(valores).toEqual([...valores].sort((a, b) => a - b));
  });
});
