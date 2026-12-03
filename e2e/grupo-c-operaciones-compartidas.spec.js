import { test, expect } from "./fixtures.js";

// Grupo C, tanda 20: operaciones compartidas con otras inmobiliarias (466).

test.describe("Grupo C · operaciones compartidas", () => {
  test("se registra una operación a medias, se cierra, se paga y el resumen cuadra (466)", async ({ page, seedAdminSession, go, press }) => {
    await seedAdminSession();
    await go("/admin/operaciones-compartidas");
    await page.evaluate(() => localStorage.removeItem("acl_local_shared_operations"));
    await go("/admin/operaciones-compartidas");
    await expect(page.getByText("Todavía no hay operaciones compartidas.")).toBeVisible();

    // Alta: faltan datos → se explica; luego se completa con una propiedad ajena.
    await press(page.getByRole("button", { name: "Registrar operación compartida" }).first());
    const form = page.getByTestId("shared-form");
    await press(form.getByRole("button", { name: "Guardar" }));
    await expect(form.getByRole("alert").first()).toBeVisible();

    await form.locator("#so-label").fill("Casa en Gómez Palacio");
    await form.locator("#so-partner").fill("Inmobiliaria Norte QA");
    await form.locator("#so-contact").fill("871 000 0000");
    await form.locator("#so-pct").fill("40");
    await form.locator("#so-amount").fill("100000");
    await expect(page.getByTestId("shared-split")).toContainText("$40,000");
    await expect(page.getByTestId("shared-split")).toContainText("$60,000");
    await press(form.getByRole("button", { name: "Guardar" }));

    const fila = page.getByTestId("shared-row").filter({ hasText: "Inmobiliaria Norte QA" });
    await expect(fila).toContainText("En proceso");
    await expect(fila).toContainText("40 %");

    // Cerrarla: ya se le debe lo suyo.
    await press(fila.getByRole("button", { name: "Marcar cerrada" }));
    await press(page.getByTestId("shared-form").getByRole("button", { name: "Guardar" }));
    await expect(fila).toContainText("Cerrada, por pagar");
    await expect(page.getByTestId("shared-summary")).toContainText("$40,000");

    // Pagarla: la fecha viene propuesta (hoy) y el monto pasa a «ya pagado».
    await press(fila.getByRole("button", { name: "Marcar pagada" }));
    await press(page.getByTestId("shared-form").getByRole("button", { name: "Guardar" }));
    await expect(fila).toContainText("Pagada");
    await expect(page.getByTestId("shared-summary").locator(".admin-stat").nth(1)).toContainText("$40,000");
    await expect(page.getByTestId("shared-summary").locator(".admin-stat").nth(0)).toContainText("$0");

    // Se conserva al recargar y se puede borrar.
    await go("/admin/operaciones-compartidas");
    await expect(page.getByTestId("shared-row").filter({ hasText: "Inmobiliaria Norte QA" })).toHaveCount(1);
    await press(page.getByTestId("shared-row").getByRole("button", { name: "Eliminar" }).first());
    await expect(page.getByTestId("shared-row")).toHaveCount(0);
  });
});
