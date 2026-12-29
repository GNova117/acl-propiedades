import { test, expect } from "./fixtures.js";

// Puntos urgentes de la auditoría que solo se ven en un navegador de verdad.

test.describe("Salir de un formulario a medias (885)", () => {
  test("pregunta al usar un enlace o «Atrás»; si la persona se queda, no se pierde nada", async ({ page, go, press, loginAdmin }) => {
    await loginAdmin();
    await go("/admin/prospectos");
    await press(page.locator('a[href="/admin/prospectos/nuevo"]').first());
    await page.fill("#pr-name", "Persona a medias");
    await page.evaluate(() => {
      window.__ACL_AUTO_CONFIRM__ = false; // las pruebas aceptan los avisos solas; aquí se quiere ver el diálogo
    });
    const dialog = page.getByRole("alertdialog");

    await press(page.locator(".admin-breadcrumb__back"));
    await press(dialog.getByRole("button", { name: "Seguir editando" }));
    await expect(page.locator("#pr-name")).toHaveValue("Persona a medias");

    await page.goBack();
    await press(dialog.getByRole("button", { name: "Seguir editando" }));
    await expect(page).toHaveURL(/\/admin\/prospectos\/nuevo$/);
    await expect(page.locator("#pr-name")).toHaveValue("Persona a medias");

    await page.goBack();
    await press(dialog.getByRole("button", { name: "Salir sin guardar" }));
    await expect(page).toHaveURL(/\/admin\/prospectos$/);
  });
});

test("el menú abierto se cierra al ensanchar la ventana y la página vuelve a desplazarse (586)", async ({ page, go, press, isMobile }) => {
  test.skip(isMobile, "solo aplica al cambiar el ancho de una ventana");
  await page.setViewportSize({ width: 800, height: 700 });
  await go("/");
  await press(page.locator(".site-header__burger"));
  await expect.poll(() => page.evaluate(() => document.body.style.overflow)).toBe("hidden");
  await page.setViewportSize({ width: 1366, height: 800 });
  await expect.poll(() => page.evaluate(() => document.body.style.overflow)).toBe("");
});

test("una inspección sin contestar no da resultado (1055)", async ({ page, go, seedAdminSession }) => {
  await seedAdminSession();
  await go("/admin/inspecciones/nueva");
  await expect(page.locator(".inspection-status")).toContainText("Sin resultado todavía");
  await expect(page.locator(".inspection-status")).not.toContainText("Apta");
});
