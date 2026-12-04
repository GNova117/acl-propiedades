import { test, expect } from "./fixtures.js";

// Grupo C, tanda 13 (migración 0145): ajustes del sitio con interruptor de temporada (453).

const leer = (page, clave) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || "null"), clave);

test.describe("Grupo C · ajustes del sitio", () => {
  test("el panel deja puesta una temporada, la apaga y vuelve a automático; el sitio público lo obedece (453)", async ({ page, seedAdminSession, go, press }) => {
    await seedAdminSession();
    await go("/admin/sitio");
    const form = page.getByTestId("season-settings");
    await expect(form.getByRole("button", { name: "Guardar" })).toBeDisabled(); // nada cambió todavía

    // Dejar puesta la Navidad (sin importar la fecha de hoy).
    await form.getByLabel("Dejar puesta una temporada").check();
    await form.getByLabel("Temporada a dejar puesta").selectOption("navidad");
    await press(form.getByRole("button", { name: "Guardar" }));
    expect((await leer(page, "acl_local_site_settings")).season).toEqual({ mode: "navidad" });
    await go("/");
    await expect(page.locator(".seasonal-garland[data-season='navidad']")).toBeVisible();

    // Apagarlas: el sitio público ya no las muestra.
    await go("/admin/sitio");
    await page.getByTestId("season-settings").getByLabel("Apagadas").check();
    await press(page.getByTestId("season-settings").getByRole("button", { name: "Guardar" }));
    expect((await leer(page, "acl_local_site_settings")).season).toEqual({ mode: "off" });
    await go("/");
    await expect(page.locator(".seasonal-garland")).toHaveCount(0);

    // Automático: sin fiesta vigente (o con la de hoy), no queda ninguna fija.
    await go("/admin/sitio");
    await page.getByTestId("season-settings").getByLabel(/Automáticas/).check();
    await press(page.getByTestId("season-settings").getByRole("button", { name: "Guardar" }));
    expect((await leer(page, "acl_local_site_settings")).season).toEqual({ mode: "auto" });
    await go("/");
  });

  test("la vista previa con ?temporada= manda sobre el ajuste del panel (453)", async ({ page, seedAdminSession, go }) => {
    await seedAdminSession();
    await go("/admin/sitio");
    await page.evaluate(() => localStorage.setItem("acl_local_site_settings", JSON.stringify({ season: { mode: "off" } })));
    await go("/?temporada=halloween");
    await expect(page.locator(".seasonal-garland[data-season='halloween']")).toBeVisible();
  });
});

// Grupo C, tanda 13 (migración 0146): «avísame si se libera» en una propiedad apartada (387).
test.describe("Grupo C · avísame si se libera", () => {
  test("la ficha de una propiedad apartada ofrece «Avísame si se libera» y guarda la alerta ligada a la propiedad (387)", async ({ page, go, press }) => {
    await go("/propiedades/prop-3"); // la propiedad apartada de los datos demo
    const tarjeta = page.locator(".alert-signup", { hasText: "Avísame si se libera" });
    await expect(tarjeta).toBeVisible();
    // La alerta de baja de precio es solo de propiedades disponibles: aquí no se ofrece.
    await expect(page.locator(".alert-signup", { hasText: "Avísame si baja de precio" })).toHaveCount(0);

    await tarjeta.locator("input[name=name]").fill("Laura QA Libera");
    await tarjeta.locator("input[name=phone]").fill("871 555 0188");
    await press(tarjeta.getByRole("button", { name: "Avísame si se libera" }));
    await expect(tarjeta).toContainText("si esta propiedad se libera");

    const alertas = await leer(page, "acl_local_property_alerts");
    const alerta = alertas.find((a) => a.name === "Laura QA Libera");
    expect(alerta).toMatchObject({ kind: "available", property_id: "prop-3", price_at_subscribe: null, active: true });

  });

  test("una propiedad disponible sigue ofreciendo la alerta de precio y no la de «si se libera» (387)", async ({ page, go }) => {
    await go("/propiedades/prop-1");
    await expect(page.locator(".alert-signup", { hasText: "Avísame si baja de precio" })).toBeVisible();
    await expect(page.locator(".alert-signup", { hasText: "Avísame si se libera" })).toHaveCount(0);
  });
});
