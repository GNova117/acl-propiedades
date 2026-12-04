import { test, expect } from "./fixtures.js";

// Grupo C, tanda 24 (0157): textos del inicio y de Nosotros editables desde el panel, en español e inglés (457).

const leer = (page, clave) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || "null"), clave);

test.describe("Grupo C · textos del sitio", () => {
  test("se cambia el título del inicio y la misión; el sitio los muestra en cada idioma; al restaurar vuelve lo de fábrica (457)", async ({ page, seedAdminSession, go, press }) => {
    await seedAdminSession();
    await go("/admin/sitio");
    const form = page.getByTestId("site-texts");
    await expect(form.getByRole("button", { name: "Guardar" })).toBeDisabled();
    await expect(form.getByRole("button", { name: "Volver a los originales" })).toBeDisabled();
    // El texto de fábrica se ve de sugerencia.
    await expect(form.locator("#st-es-hero_title")).toHaveAttribute("placeholder", "Encuentra tu próxima propiedad en La Comarca Lagunera");

    // Demasiado largo: no se guarda.
    await form.locator("#st-es-hero_title").fill("x".repeat(130));
    await press(form.getByRole("button", { name: "Guardar" }));
    await expect(form.getByRole("alert").first()).toContainText("más largo de lo permitido");
    expect((await leer(page, "acl_local_site_settings"))?.texts).toBeUndefined();

    // Llaves de i18next: tampoco.
    await form.locator("#st-es-hero_title").fill("Hola {{nombre}}");
    await press(form.getByRole("button", { name: "Guardar" }));
    await expect(form.getByRole("alert").first()).toContainText("llaves dobles");

    await form.locator("#st-es-hero_title").fill("Tu hogar en La Laguna");
    await form.locator("#st-en-hero_title").fill("Your home in La Laguna");
    await form.locator("#st-es-about_mission").fill("Nueva misión de prueba.");
    await press(form.getByRole("button", { name: "Guardar" }));
    await expect(form.getByRole("button", { name: "Volver a los originales" })).toBeEnabled();

    const guardado = (await leer(page, "acl_local_site_settings")).texts;
    expect(guardado).toEqual({ es: { "hero.title": "Tu hogar en La Laguna", "about.mission": "Nueva misión de prueba." }, en: { "hero.title": "Your home in La Laguna" } });

    // El sitio público ya lo muestra (en español y en inglés) y lo recuerda al recargar.
    await go("/");
    await expect(page.locator("h1").first()).toHaveText("Tu hogar en La Laguna");
    await go("/nosotros");
    await expect(page.getByText("Nueva misión de prueba.")).toBeVisible();
    await go("/?lang=en");
    await expect(page.locator("h1").first()).toHaveText("Your home in La Laguna");
    await go("/?lang=es"); // el idioma elegido se recuerda: se vuelve a español
    await expect(page.locator("h1").first()).toHaveText("Tu hogar en La Laguna");

    // Restaurar deja lo de fábrica.
    await go("/admin/sitio");
    await press(page.getByTestId("site-texts").getByRole("button", { name: "Volver a los originales" }));
    await expect(page.getByTestId("site-texts").locator("#st-es-hero_title")).toHaveValue("");
    await go("/");
    await expect(page.locator("h1").first()).toHaveText("Encuentra tu próxima propiedad en La Comarca Lagunera");
    expect((await leer(page, "acl_local_site_settings")).texts).toEqual({});
  });
});
