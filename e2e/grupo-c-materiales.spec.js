import { test, expect } from "./fixtures.js";

// Grupo C, tanda 17: historial de precios del catálogo de materiales y aviso de alzas (452). Sin compras: compara cada precio nuevo con el anterior.

const material = (id, name, interno) => ({
  id, name, category: "Obra", unit: "pza", unit_price_internal: interno, unit_price_external: interno * 1.2,
  active: true, created_at: new Date().toISOString(), updated_at: new Date().toISOString(),
});

test.describe("Grupo C · alzas de precio de materiales", () => {
  test("al subir un precio el catálogo lo marca y lo lista en el aviso según el umbral (452)", async ({ page, seedAdminSession, go, press }) => {
    await seedAdminSession();
    await go("/admin/materiales");
    await page.evaluate((items) => {
      localStorage.setItem("acl_local_materials_catalog", JSON.stringify(items));
      localStorage.removeItem("acl_local_material_price_history");
      localStorage.removeItem("acl_material_rise_pct");
    }, [material("mat-a", "Cemento QA", 200), material("mat-b", "Arena QA", 100)]);

    // Sin historial no hay alza que avisar.
    await go("/admin/materiales");
    await expect(page.getByTestId("material-rises")).toContainText("Ningún material subió 10 %");
    await expect(page.getByTestId("material-change")).toHaveCount(0);

    // Cemento sube 25 % (200 → 250) y Arena sube 5 % (100 → 105).
    for (const [id, precio] of [["mat-a", "250"], ["mat-b", "105"]]) {
      await go(`/admin/materiales/${id}`);
      await page.locator("#m-price-internal").fill(precio);
      await press(page.getByRole("button", { name: "Guardar" }));
      await expect(page).toHaveURL(/\/admin\/materiales$/);
    }

    const aviso = page.getByTestId("material-rises");
    await expect(aviso).toContainText("Cemento QA");
    await expect(aviso).toContainText("▲ 25 %");
    await expect(aviso).not.toContainText("Arena QA"); // 5 % no pasa del 10 %
    await expect(page.getByTestId("material-change")).toHaveCount(2); // cada fila muestra su último cambio

    // Con un umbral más bajo entra también la arena.
    await page.locator("#rise-threshold").fill("5");
    await expect(aviso).toContainText("Arena QA");
  });
});
