import { test, expect } from "./fixtures.js";

// 1122 y 1159 (modo demo).
test("el expediente se comparte con código y anota quién lo abrió", async ({ page, seedAdminSession, go }) => {
  await seedAdminSession();
  await go("/admin");
  await page.evaluate(() => localStorage.setItem("acl_local_clients", JSON.stringify([{ id: "cli-1122", name: "Cliente Notaría", type: "comprador", active: true, created_at: new Date().toISOString() }])));
  await go("/admin/clientes/cli-1122/documentos");
  const panel = page.getByTestId("file-share-panel");
  await panel.getByRole("button", { name: "Crear enlace" }).click();
  const code = await panel.getByTestId("file-share-code").innerText();
  const href = await panel.getByTestId("file-share-link").getAttribute("href");

  await go(new URL(href).pathname);
  await page.getByLabel("Código de 6 números").fill(code === "000000" ? "111111" : "000000");
  await page.getByRole("button", { name: "Ver documentos" }).click();
  await expect(page.getByRole("alert")).toHaveText("Ese código no es.");
  await page.getByLabel("Código de 6 números").fill(code);
  await page.getByRole("button", { name: "Ver documentos" }).click();
  await expect(page.getByRole("heading", { name: "Expediente de Cliente Notaría" })).toBeVisible();

  await go("/admin/clientes/cli-1122/documentos");
  await expect(page.getByTestId("file-share-list")).toContainText("Abierto 1 vez");
});

test("«Mis avisos» ofrece el resumen diario por correo", async ({ page, seedAdminSession, go }) => {
  await seedAdminSession();
  await go("/admin/mis-avisos");
  const box = page.getByLabel("Resumen diario por correo (8:00 a. m.)");
  await expect(box).not.toBeChecked();
  await box.check();
  await page.reload();
  await expect(box).toBeChecked();
});
