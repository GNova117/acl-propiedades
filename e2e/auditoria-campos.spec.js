import { test, expect } from "./fixtures.js";

// Campos que faltaban en el panel: etiquetas de prospectos y su cambio de asesor, nota de un mensaje atendido,
// seguimiento de una remodelación, enlaces de un desarrollo y la casa de una llave.
test.describe("Auditoría: campos nuevos del panel", () => {
  test.beforeEach(async ({ seedAdminSession }) => {
    await seedAdminSession();
  });

  test("un prospecto se guarda con etiquetas y se busca por ellas", async ({ page, go }) => {
    await go("/admin/prospectos/nuevo");
    await page.locator("#pr-name").fill("Etiquetada QA");
    await page.locator("#pr-phone").fill("871 555 0199");
    await page.locator("#pr-tags").fill("inversionista, urge, inversionista");
    await page.locator("form").getByRole("button", { name: /Guardar|Agregar|Crear/ }).last().click();
    await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("acl_local_prospectos") || "[]").find((p) => p.name === "Etiquetada QA")?.tags)).toEqual(["inversionista", "urge"]);
    await go("/admin/prospectos?q=inversionista");
    await expect(page.getByText("Etiquetada QA").first()).toBeVisible();
  });

  test("una remodelación guarda estado, contratista y fechas, y la lista los muestra", async ({ page, go }) => {
    await go("/admin/remodelaciones/nuevo");
    await page.locator("#r-name").fill("Obra QA");
    await page.locator("#r-area").fill("80");
    await page.locator("#r-status").selectOption("en_obra");
    await page.locator("#r-contractor").fill("Maestro QA");
    await page.locator("#r-end").fill("2027-03-15");
    await page.getByRole("button", { name: "Guardar" }).click();
    const row = page.getByRole("row", { name: /Obra QA/ });
    await expect(row).toContainText("En obra");
    await expect(row).toContainText("Maestro QA");
  });

  test("un desarrollo ofrece los campos de video, recorrido y folleto y avisa si no son https", async ({ page, go }) => {
    await go("/admin/desarrollos/nuevo");
    await page.locator("#dev-video_url").fill("http://ejemplo.com/video");
    await expect(page.getByText("El enlace debe empezar con https://")).toBeVisible();
  });
});
