import { test, expect } from "./fixtures.js";

// Grupo C, tanda 22 (sin SQL nuevo salvo una revisión, 0155): datos del negocio editables desde el panel (456).

const leer = (page, clave) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || "null"), clave);

test.describe("Grupo C · datos del negocio", () => {
  test("se cambian el teléfono, el correo, el Facebook y el horario y el sitio público los muestra; al restaurar vuelve lo de fábrica (456)", async ({ page, seedAdminSession, go, press }) => {
    await seedAdminSession();
    await go("/admin/sitio");
    const form = page.getByTestId("office-settings");
    await expect(form.getByRole("button", { name: "Guardar" })).toBeDisabled(); // nada cambió todavía
    await expect(form.getByRole("button", { name: "Volver a los originales" })).toBeDisabled();
    await expect(form.getByLabel("Teléfono y WhatsApp de la oficina")).toHaveValue("8713243271");

    // Un teléfono incompleto no se guarda.
    await form.getByLabel("Teléfono y WhatsApp de la oficina").fill("871 555");
    await press(form.getByRole("button", { name: "Guardar" }));
    await expect(form.getByRole("alert")).toContainText("10 dígitos");
    expect((await leer(page, "acl_local_site_settings"))?.office).toBeUndefined();

    await form.getByLabel("Teléfono y WhatsApp de la oficina").fill("871 555 0100");
    await expect(form).toContainText("Se verá: 871 555 0100");
    await form.getByLabel("Correo de la oficina").fill("nuevo@ejemplo.mx");
    await form.getByLabel("Página de Facebook").fill("http://no-es-facebook.example.com");
    await press(form.getByRole("button", { name: "Guardar" }));
    await expect(form.getByRole("alert")).toContainText("Facebook");
    await form.getByLabel("Página de Facebook").fill("");

    // Horario: sábado también, y un solo turno de 9 a 13.
    await form.getByLabel("sáb").check();
    await form.getByLabel("Quitar el turno 2").click();
    await form.getByLabel("Turno 1: abre").fill("09:00");
    await form.getByLabel("Turno 1: cierra").fill("13:00");
    await expect(page.getByTestId("office-hours-preview")).toContainText("Lunes a sábado: 9:00 AM – 1:00 PM");
    await press(form.getByRole("button", { name: "Guardar" }));

    const guardado = (await leer(page, "acl_local_site_settings")).office;
    expect(guardado).toMatchObject({ phone: "8715550100", email: "nuevo@ejemplo.mx", facebook: "", days: [1, 2, 3, 4, 5, 6], shifts: [["09:00", "13:00"]] });

    // El sitio público ya lo muestra (pie y Contacto) y no hay icono de Facebook.
    await go("/contacto");
    await expect(page.locator(".contact-page").getByRole("link", { name: "871 555 0100" })).toBeVisible();
    await expect(page.locator(".contact-page").getByRole("link", { name: "nuevo@ejemplo.mx" })).toBeVisible();
    await expect(page.locator(".contact-page__hours")).toHaveText(["Lunes a sábado: 9:00 AM – 1:00 PM"]);
    await expect(page.locator("footer").getByRole("link", { name: "871 555 0100" })).toBeVisible();
    await expect(page.locator("footer").getByRole("link", { name: "Facebook" })).toHaveCount(0);

    // Restaurar.
    await go("/admin/sitio");
    const otra = page.getByTestId("office-settings");
    await expect(otra.getByLabel("Teléfono y WhatsApp de la oficina")).toHaveValue("8715550100");
    await press(otra.getByRole("button", { name: "Volver a los originales" }));
    await expect(otra.getByLabel("Teléfono y WhatsApp de la oficina")).toHaveValue("8713243271");
    await go("/contacto");
    await expect(page.locator(".contact-page").getByRole("link", { name: "871 324 3271" }).first()).toBeVisible();
    await expect(page.locator(".contact-page__hours")).toHaveText(["Lunes a viernes: 8:00 AM – 2:00 PM y 4:00 PM – 6:00 PM"]); // 555: un renglón
    await expect(page.locator("footer").getByRole("link", { name: "Facebook" })).toBeVisible();
  });

  test("el sitio abre con los datos de fábrica si no hay nada guardado (456)", async ({ go, page }) => {
    await go("/contacto");
    await expect(page.locator(".contact-page").getByRole("link", { name: "871 324 3271" }).first()).toBeVisible();
    // 555: el horario de fábrica en un solo renglón.
    await expect(page.locator(".contact-page__hours")).toHaveText(["Lunes a viernes: 8:00 AM – 2:00 PM y 4:00 PM – 6:00 PM"]);
  });
});
