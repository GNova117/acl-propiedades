// Auditoría 1069-1219: corregir en Secretaría deja rastro (1072), aviso de llave atrasada (1109) y testimonio destacado (1175).
import { test, expect } from "./fixtures.js";

test("secretaría: una llave atrasada se marca y al corregirla queda el rastro", async ({ page, loginAdmin, go }) => {
  await loginAdmin();
  await go("/admin/secretaria");
  await page.locator("#sec-key-address").fill("Av. Uno 1");
  await page.locator("#sec-key-label").fill("K-1");
  await page.locator("#sec-key-receiver").fill("Ana");
  await page.locator("#sec-key-phone").fill("8710000000");
  await page.locator("#sec-key-due").fill("2020-01-01T10:00");
  await page.getByRole("button", { name: "Guardar entrega" }).click();
  const row = page.locator("tbody tr", { hasText: "K-1" });
  await expect(row).toContainText("Atrasada");
  await row.getByRole("button", { name: "Editar" }).click();
  await page.locator("#sec-key-receiver").fill("Beatriz");
  await page.getByRole("button", { name: "Guardar entrega" }).click();
  await expect(row).toContainText("Beatriz");
  await expect(row).toContainText("Corregido 1 vez");
});
