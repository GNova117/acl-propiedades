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

  test("la propiedad anota dónde está publicada", async ({ page, go }) => {
    await go("/admin/propiedades");
    await page.locator(".admin-table tbody tr.admin-row").first().getByRole("link", { name: "Editar" }).click();
    const panel = page.getByTestId("property-publications");
    await panel.locator("summary").click();
    await panel.locator("#pub-channel").selectOption("lona");
    await panel.locator("#pub-url").fill("Fachada principal");
    await panel.getByRole("button", { name: "Agregar publicación" }).click();
    await expect(panel.getByRole("listitem")).toContainText("Lona en la fachada");
  });

  test("un prospecto puede tener una segunda búsqueda", async ({ page, go }) => {
    await go("/admin/prospectos/nuevo");
    await page.locator("#pr-name").fill("Doble QA");
    await page.locator("#pr-phone").fill("871 555 0198");
    await page.locator(".prospect-form__more > summary").click();
    await page.locator("#pr-want-type").selectOption({ index: 1 });
    await page.getByText("Busca también otra cosa").click();
    await page.locator("#pr-want2-type").selectOption({ index: 2 });
    await page.locator("form").getByRole("button", { name: /Guardar|Agregar|Crear/ }).last().click();
    await expect.poll(() => page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem("acl_local_prospectos") || "[]").find((p) => p.name === "Doble QA")?.second_search || {}))).toEqual(["type"]);
  });
});
