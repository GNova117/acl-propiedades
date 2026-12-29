import { test, expect } from "./fixtures.js";

// Grupo C, tanda 19: «Mis avisos», preferencias de avisos por usuario (464).

test.describe("Grupo C · mis avisos", () => {
  test("cada quien silencia lo que no quiere y la elección se recuerda (464)", async ({ page, seedAdminSession, go }) => {
    await seedAdminSession();
    await go("/admin/mis-avisos");
    await page.evaluate(() => localStorage.removeItem("acl_local_notification_prefs"));
    await go("/admin/mis-avisos");

    const mensajes = page.getByRole("checkbox", { name: /Mensajes nuevos del sitio/ });
    const citas = page.getByRole("checkbox", { name: /Citas del día/ });
    // Sin nada guardado, todo está encendido.
    // Cinco avisos (encendidos) y el horario de silencio (1158, apagado).
    await expect(page.getByRole("checkbox")).toHaveCount(7);
    await expect(page.getByRole("checkbox", { name: /9 p\. m\./ })).not.toBeChecked();
    await expect(mensajes).toBeChecked();
    await expect(citas).toBeChecked();

    // Apagar uno de cada canal.
    await mensajes.uncheck();
    await expect(page.getByText("Preferencia guardada").first()).toBeVisible();
    await citas.uncheck();

    await go("/admin/mis-avisos");
    await expect(page.getByRole("checkbox", { name: /Mensajes nuevos del sitio/ })).not.toBeChecked();
    await expect(page.getByRole("checkbox", { name: /Citas del día/ })).not.toBeChecked();
    await expect(page.getByRole("checkbox", { name: /Prospectos sin atender/ })).toBeChecked();

    // Volver a encender.
    await page.getByRole("checkbox", { name: /Mensajes nuevos del sitio/ }).check();
    await go("/admin/mis-avisos");
    await expect(page.getByRole("checkbox", { name: /Mensajes nuevos del sitio/ })).toBeChecked();
    await expect(page.getByRole("checkbox", { name: /Citas del día/ })).not.toBeChecked();
  });

  test("la campana lleva a «Mis avisos» (464)", async ({ seedAdminSession, go, press, page }) => {
    await seedAdminSession();
    await go("/admin");
    await press(page.locator(".notification-bell button").first());
    await press(page.locator(".notification-bell__footer").getByRole("link", { name: "Mis avisos" }));
    await expect(page).toHaveURL(/\/admin\/mis-avisos$/);
  });
});
