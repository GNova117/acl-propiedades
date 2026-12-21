import { test, expect } from "./fixtures.js";

// Grupo C, tanda 14: sección de Rentas con filtros propios (338) y ciudades del sitio editables desde el panel (506, migración 0147).

const leer = (page, clave) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || "null"), clave);

// En móvil los filtros arrancan plegados.
async function abrirFiltros(page, press, isMobile) {
  if (isMobile) await press(page.locator(".property-filters__toggle"));
}

test.describe("Grupo C · rentas", () => {
  test("/rentas lista solo rentas y filtra por amueblado, mascotas, depósito, plazo y disponibilidad (338)", async ({ page, go, press, isMobile }) => {
    await go("/");
    // Tres propiedades en renta con datos distintos; el resto sigue en venta.
    await page.evaluate(() => {
      const props = JSON.parse(localStorage.getItem("acl_local_properties"));
      const cambios = {
        "prop-1": { operation_type: "renta", furnished: true, pets_allowed: true, rent_deposit: 8000, min_lease_months: 6, available_from: null },
        "prop-2": { operation_type: "renta", furnished: false, pets_allowed: false, rent_deposit: 15000, min_lease_months: 12, available_from: "2099-01-01" },
        "prop-4": { operation_type: "renta", furnished: true, pets_allowed: false, rent_deposit: null, min_lease_months: null, available_from: null },
      };
      for (const p of props) if (cambios[p.id]) Object.assign(p, { status: "disponible", active: true }, cambios[p.id]);
      localStorage.setItem("acl_local_properties", JSON.stringify(props));
    });

    await go("/rentas");
    await abrirFiltros(page, press, isMobile);
    await expect(page.locator("h1")).toContainText("en renta");
    const tarjetas = page.locator(".property-card");
    await expect(tarjetas).toHaveCount(3);
    await expect(page.getByTestId("rent-filters")).toBeVisible();
    // La Operación no se ofrece: aquí todo es renta.
    await expect(page.locator("#filter-operation")).toHaveCount(0);

    await page.locator("#filter-furnished").check();
    await expect(tarjetas).toHaveCount(2);
    await expect(page).toHaveURL(/amueblado=1/);
    await expect(page.locator(".properties-page__chips")).toContainText("Amueblado");

    await page.locator("#filter-pets").check();
    await expect(tarjetas).toHaveCount(1); // solo prop-1 admite mascotas y viene amueblada
    await page.locator("#filter-pets").uncheck();

    // Un dato sin capturar no cumple un tope: prop-4 no tiene depósito.
    await page.locator("#filter-max-deposit").fill("10000");
    await expect(tarjetas).toHaveCount(1);
    await page.locator("#filter-max-deposit").fill("");
    await page.locator("#filter-furnished").uncheck();
    await expect(tarjetas).toHaveCount(3);

    await page.locator("#filter-max-lease").selectOption("6");
    await expect(tarjetas).toHaveCount(1);
    await page.locator("#filter-max-lease").selectOption("");

    // Disponibilidad: prop-2 no se libera sino hasta 2099.
    await page.locator("#filter-available-by").fill("2027-01-01");
    await expect(tarjetas).toHaveCount(2);
  });

  test("los filtros de renta aparecen en Propiedades al elegir Operación = Renta y viajan en la dirección (338)", async ({ page, go, press, isMobile }) => {
    await go("/propiedades");
    await abrirFiltros(page, press, isMobile);
    await expect(page.getByTestId("rent-filters")).toHaveCount(0);
    await page.locator("#filter-operation").selectOption("renta");
    await expect(page.getByTestId("rent-filters")).toBeVisible();
    await page.locator("#filter-pets").check();
    await expect(page).toHaveURL(/operacion=renta/);
    await expect(page).toHaveURL(/mascotas=1/);
    // Al cambiar a venta los filtros de renta dejan de aplicarse y de verse.
    await page.locator("#filter-operation").selectOption("venta");
    await expect(page.getByTestId("rent-filters")).toHaveCount(0);
    await expect(page).not.toHaveURL(/mascotas=1/);
  });

  test("el menú del sitio tiene «Rentas» (338)", async ({ page, go, press, isMobile }) => {
    await go("/");
    if (isMobile) await press(page.getByRole("button", { name: "Abrir menú" }));
    else await press(page.locator(".site-nav").getByRole("button", { name: "Propiedades" })); // vive en «Propiedades ▾»
    await expect(page.locator(".site-nav").getByRole("link", { name: "Rentas" })).toHaveAttribute("href", "/rentas");
  });
});

test.describe("Grupo C · ciudades del sitio", () => {
  test("el panel agrega una ciudad y el pie y su página por zona la reconocen; quitarla la deja sin página (506)", async ({ page, seedAdminSession, go, press }) => {
    await seedAdminSession();
    await go("/admin/sitio");
    const tarjeta = page.getByTestId("cities-settings");
    await expect(tarjeta.getByTestId("city-row")).toHaveCount(6);
    await expect(tarjeta.getByRole("button", { name: "Guardar" })).toBeDisabled();

    // Repetida: no se agrega.
    await tarjeta.getByLabel("Agregar una ciudad").fill("torreon");
    await tarjeta.getByRole("button", { name: "Agregar" }).click();
    await expect(tarjeta.getByRole("alert")).toContainText("No se agregó");
    await expect(tarjeta.getByTestId("city-row")).toHaveCount(6);

    await tarjeta.getByLabel("Agregar una ciudad").fill("Viesca");
    await tarjeta.getByRole("button", { name: "Agregar" }).click();
    await expect(tarjeta.getByTestId("city-row")).toHaveCount(7);
    await press(tarjeta.getByRole("button", { name: "Guardar" }));
    expect((await leer(page, "acl_local_site_settings")).cities).toEqual({ list: ["Torreón", "Gómez Palacio", "Lerdo", "Matamoros", "Francisco I. Madero", "San Pedro", "Viesca"] });

    // El sitio público: pie y página propia.
    await go("/");
    await expect(page.locator(".site-footer").getByRole("link", { name: "Viesca" })).toHaveAttribute("href", "/propiedades/zona/viesca");
    await go("/propiedades/zona/viesca");
    await expect(page.locator("h1")).toContainText("Viesca");

    // Quitar una: su página deja de existir.
    await go("/admin/sitio");
    const otra = page.getByTestId("cities-settings");
    await otra.getByRole("button", { name: "Quitar Lerdo" }).click();
    await press(otra.getByRole("button", { name: "Guardar" }));
    await go("/propiedades/zona/lerdo");
    await expect(page.locator(".site-footer").getByRole("link", { name: "Lerdo" })).toHaveCount(0);
    await expect(page.locator("h1")).not.toContainText("Lerdo");
  });

  test("siempre queda al menos una ciudad (506)", async ({ page, seedAdminSession, go }) => {
    await seedAdminSession();
    await go("/admin/sitio");
    const tarjeta = page.getByTestId("cities-settings");
    await tarjeta.getByRole("button", { name: "Quitar Torreón" }).click();
    await tarjeta.getByRole("button", { name: "Quitar Lerdo" }).click();
    await tarjeta.getByRole("button", { name: "Quitar Gómez Palacio" }).click();
    await tarjeta.getByRole("button", { name: "Quitar Matamoros" }).click();
    await tarjeta.getByRole("button", { name: "Quitar Francisco I. Madero" }).click();
    await tarjeta.getByRole("button", { name: "Quitar San Pedro" }).click();
    await expect(tarjeta.getByRole("alert")).toContainText("al menos una ciudad");
    await expect(tarjeta.getByTestId("city-row")).toHaveCount(1);
  });
});
