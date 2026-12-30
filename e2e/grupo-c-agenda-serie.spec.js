import { test, expect, abrirMas } from "./fixtures.js";

// Grupo C, tanda 12 (migración 0144): citas en serie (434) y «no avisar» una baja de precio.

const isoDate = (days) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
};
const leer = (page, clave) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || "null"), clave);

test.describe("Grupo C · citas en serie y alertas de precio", () => {
  test("«Repetir» crea una cita por semana ligadas en una serie y se cancelan de un jalón (434)", async ({ page, seedAdminSession, go, press }) => {
    await seedAdminSession();
    await go("/admin/agenda/nueva");
    await page.selectOption("#cita-advisor", { index: 1 });
    await page.fill("#cita-titulo", "Junta semanal QA serie");
    await page.fill("#cita-fecha", isoDate(10));
    await page.fill("#cita-hora", "09:00");
    await page.fill("#cita-contact-name", "Serie QA");
    await page.fill("#cita-contact-phone", "871 333 4444");
    await page.selectOption("#cita-repeat", "weekly");
    await page.fill("#cita-repeat-count", "3");
    await expect(page.getByTestId("repeat-preview")).toContainText("Se crearán 3 citas");
    await press(page.locator("main form button[type=submit]").last());
    await page.waitForURL(/\/admin\/agenda\/[^/]+$/);

    const citas = (await leer(page, "acl_local_agenda_citas")).filter((c) => c.titulo === "Junta semanal QA serie");
    expect(citas).toHaveLength(3);
    expect(new Set(citas.map((c) => c.serie_id)).size).toBe(1);
    expect(citas[0].serie_id).toBeTruthy();
    expect(new Set(citas.map((c) => c.id)).size).toBe(3); // cada una con su propio id (y enlace)
    expect(citas.map((c) => c.fecha).sort()).toEqual([isoDate(10), isoDate(17), isoDate(24)]);

    await go("/admin/agenda?vista=lista");
    const filas = page.locator("tbody tr", { hasText: "Junta semanal QA serie" });
    await expect(filas).toHaveCount(3);
    await expect(filas.nth(0).getByTestId("series-chip")).toContainText("Cita 1 de 3");
    await expect(filas.nth(2).getByTestId("series-chip")).toContainText("Cita 3 de 3");

    // Cancelar desde la segunda: cancela la 2 y la 3; la primera sigue.
    await abrirMas(filas.nth(1), press);
    await press(filas.nth(1).getByRole("button", { name: /Cancelar esta y las siguientes \(2\)/ }));
    await expect.poll(async () => (await leer(page, "acl_local_agenda_citas")).filter((c) => c.titulo === "Junta semanal QA serie").map((c) => c.status).sort()).toEqual(["cancelada", "cancelada", "confirmada"]);
  });

  test("una cita normal no trae serie ni botón de cancelar la serie (434)", async ({ page, seedAdminSession, go, press }) => {
    await seedAdminSession();
    await go("/admin/agenda/nueva");
    await page.selectOption("#cita-advisor", { index: 1 });
    await page.fill("#cita-titulo", "Cita suelta QA");
    await page.fill("#cita-fecha", isoDate(12));
    await page.fill("#cita-hora", "11:00");
    await page.fill("#cita-contact-name", "Suelta QA");
    await page.fill("#cita-contact-phone", "871 333 5555");
    await press(page.locator("main form button[type=submit]").last());
    await page.waitForURL(/\/admin\/agenda\/[^/]+$/);
    const cita = (await leer(page, "acl_local_agenda_citas")).find((c) => c.titulo === "Cita suelta QA");
    expect(cita.serie_id).toBeNull();
    await go("/admin/agenda?vista=lista");
    const fila = page.locator("tbody tr", { hasText: "Cita suelta QA" });
    await expect(fila.getByTestId("series-chip")).toHaveCount(0);
    await expect(fila.getByRole("button", { name: /Cancelar esta/ })).toHaveCount(0);
  });

  test("al bajar el precio se puede marcar «no avisar» y la propiedad guarda el precio silenciado (458)", async ({ page, seedAdminSession, go, press }) => {
    await seedAdminSession();
    await go("/admin/propiedades/prop-2");
    await expect(page.getByTestId("mute-price-alerts")).toHaveCount(0); // sin bajar el precio no aparece
    const precio = Number((await page.inputValue("#p-price")).replaceAll(",", ""));
    await page.fill("#p-price", String(precio - 50000));
    await expect(page.getByTestId("mute-price-alerts")).toBeVisible();
    await page.getByTestId("mute-price-alerts").locator("input").check();
    await press(page.getByRole("button", { name: "Siguiente", exact: true }));
    await press(page.locator("form.admin-form button[type=submit]").last());
    await page.waitForURL((u) => u.pathname === "/admin/propiedades");
    const prop = (await leer(page, "acl_local_properties")).find((p) => p.id === "prop-2");
    expect(prop.price).toBe(precio - 50000);
    expect(prop.price_alert_muted_price).toBe(precio - 50000);
  });
});
