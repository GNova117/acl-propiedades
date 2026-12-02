import { test, expect } from "./fixtures.js";

// Grupo C, tanda 10 (migración 0140): fuente de la venta (441) y precio de cierre.

const leer = (page, clave) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || "null"), clave);

test.describe("Grupo C · ventas", () => {
  test("al marcar una propiedad como vendida se captura la fuente y el precio de cierre, y el reporte los usa (441)", async ({ page, seedAdminSession, go, press }) => {
    await seedAdminSession();
    await go("/admin/propiedades/prop-2");
    await press(page.getByRole("button", { name: "Siguiente", exact: true })); // el estatus está en el segundo paso
    await page.selectOption("#p-status", "vendida");
    await press(page.locator("form.admin-form button[type=submit]").last());

    const dialogo = page.getByRole("dialog", { name: "Datos de la venta" });
    await expect(dialogo).toBeVisible();
    await dialogo.locator("#sale-source").selectOption("facebook");
    await dialogo.locator("#sale-final-price").fill("abc");
    await press(dialogo.getByRole("button", { name: "Guardar venta" }));
    await expect(dialogo).toContainText("debe ser un número"); // no guarda con un precio inválido
    await dialogo.locator("#sale-final-price").fill("$1,234,000");
    await press(dialogo.getByRole("button", { name: "Guardar venta" }));
    await page.waitForURL((u) => u.pathname === "/admin/propiedades");

    const venta = (await leer(page, "acl_local_ventas")).find((v) => v.property_id === "prop-2");
    expect(venta).toMatchObject({ source: "facebook", final_price: 1234000 });

    // El reporte la muestra: por fuente, con el precio de cierre y la diferencia contra la lista.
    await go("/admin/reportes");
    const porFuente = page.getByTestId("sales-by-source");
    await expect(porFuente).toContainText("Facebook");
    await expect(porFuente).toContainText("Sin dato"); // las ventas demo no traen fuente
    await page.getByRole("tab", { name: "Ventas" }).click();
    const fila = page.locator("tbody tr", { hasText: "1,234,000" }).first();
    await expect(fila).toContainText("Facebook");
  });

  test("corregir una venta permite poner la fuente y quitarla después (441)", async ({ page, seedAdminSession, go, press }) => {
    await seedAdminSession();
    await go("/admin/reportes");
    await page.getByRole("tab", { name: /Ventas/ }).first().click();
    const editar = page.getByRole("button", { name: "Editar" }).first();
    await press(editar);
    await page.locator("#sr-form-source").selectOption("referido");
    await press(page.getByRole("button", { name: "Guardar" }));
    expect((await leer(page, "acl_local_ventas")).filter((v) => v.source === "referido")).toHaveLength(1);

    await go("/admin/reportes");
    await page.getByRole("tab", { name: /Ventas/ }).first().click();
    const filaConFuente = page.locator("tbody tr", { hasText: "Referido" }).first();
    await press(filaConFuente.getByRole("button", { name: "Editar" }));
    await page.locator("#sr-form-source").selectOption("");
    await press(page.getByRole("button", { name: "Guardar" }));
    expect((await leer(page, "acl_local_ventas")).filter((v) => v.source)).toHaveLength(0);
  });
});
