import { test, expect } from "./fixtures.js";

// Grupo C, tanda 15 (migración 0148): renombrar una zona arrastra propiedades, alertas de clientes y prospectos (504).

const leer = (page, clave) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || "null"), clave);

test.describe("Grupo C · renombrar una zona", () => {
  test("al renombrar una zona sus alertas y prospectos la siguen y el panel lo avisa (504)", async ({ page, seedAdminSession, go, press }) => {
    await seedAdminSession();
    await go("/admin/zonas");
    await page.evaluate(() => {
      localStorage.setItem("acl_local_property_alerts", JSON.stringify([
        { id: "al-1", kind: "search", name: "Alerta QA", phone: "8711110001", active: true, criteria: { zone: "Lerdo", max_price: 900000 } },
        { id: "al-2", kind: "search", name: "Otra QA", phone: "8711110002", active: true, criteria: { zone: "Torreón" } },
      ]));
      localStorage.setItem("acl_local_prospectos", JSON.stringify([
        { id: "pr-1", name: "Prospecto QA", search_criteria: { zone: "Lerdo" }, interest_zones: ["Torreón", "Lerdo"] },
      ]));
    });
    await go("/admin/zonas");

    const tarjeta = page.locator(".inline-rename", { has: page.getByRole("heading", { name: "Lerdo", exact: true }) }).first();
    await press(tarjeta.getByRole("button", { name: "Editar" }));
    const edicion = page.locator("form.inline-rename--editing");
    await edicion.getByLabel("Nombre de la zona").fill("Lerdo Centro");
    await press(edicion.getByRole("button", { name: "Guardar" }));
    await expect(page.getByRole("heading", { name: "Lerdo Centro", exact: true })).toBeVisible();
    await expect(page.locator(".toast, [role=status]").filter({ hasText: "1 alerta" }).first()).toBeVisible();

    const alertas = await leer(page, "acl_local_property_alerts");
    expect(alertas.find((a) => a.id === "al-1").criteria).toEqual({ zone: "Lerdo Centro", max_price: 900000 });
    expect(alertas.find((a) => a.id === "al-2").criteria).toEqual({ zone: "Torreón" });
    const [prospecto] = await leer(page, "acl_local_prospectos");
    expect(prospecto.search_criteria.zone).toBe("Lerdo Centro");
    expect(prospecto.interest_zones).toEqual(["Torreón", "Lerdo Centro"]);
  });
});
