import { test, expect } from "./fixtures.js";

// Grupo C, tanda 21: avance de obra compartido con el cliente por enlace (451).

const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

async function sembrar(page) {
  await page.evaluate((png) => {
    localStorage.setItem("acl_local_remodel_projects", JSON.stringify([{ id: "rp-qa", name: "Cocina QA", area_m2: 30, notes: "nota interna secreta", materials: [] }]));
    localStorage.setItem("acl_local_remodel_progress", JSON.stringify([
      { id: "pr-1", remodel_project_id: "rp-qa", entry_type: "avance", file_path: png, note: "Ya quedó el piso", created_at: "2026-12-01T10:00:00Z" },
      { id: "pr-2", remodel_project_id: "rp-qa", entry_type: "recibo", file_path: png, note: "Cemento $4,500", created_at: "2026-12-02T10:00:00Z" },
      { id: "pr-3", remodel_project_id: "rp-qa", entry_type: "avance", file_path: png, note: "Muebles instalados", created_at: "2026-12-04T10:00:00Z" },
    ]));
    localStorage.removeItem("acl_local_remodel_share_links");
  }, PNG);
}

test.describe("Grupo C · avance de obra para el cliente", () => {
  test("se crea el enlace, el cliente ve solo las fotos de avance y al revocarlo deja de servir (451)", async ({ page, seedAdminSession, go, press }) => {
    await seedAdminSession();
    await go("/admin/remodelaciones");
    await sembrar(page);
    await go("/admin/remodelaciones/rp-qa/progreso");

    const panel = page.getByTestId("remodel-share");
    await expect(panel).toBeVisible();
    await expect(panel).toContainText("Todavía no has creado ningún enlace");
    await press(panel.getByRole("button", { name: "Crear enlace" }));
    const fila = page.getByTestId("remodel-share-row");
    await expect(fila).toHaveCount(1);
    await expect(fila).toContainText("Activo");

    const token = await page.evaluate(() => JSON.parse(localStorage.getItem("acl_local_remodel_share_links"))[0].token);
    expect(token).toMatch(/^[0-9a-f]{32}$/);

    // El cliente (sin sesión de panel) abre el enlace.
    await go(`/avance/${token}`);
    await expect(page.getByRole("heading", { name: "Cocina QA" })).toBeVisible();
    const lineaDeTiempo = page.getByTestId("remodel-timeline");
    await expect(lineaDeTiempo.locator("li")).toHaveCount(2); // el recibo no se comparte
    await expect(lineaDeTiempo).toContainText("Ya quedó el piso");
    await expect(lineaDeTiempo).toContainText("Muebles instalados");
    await expect(page.locator("body")).not.toContainText("Cemento");
    await expect(page.locator("body")).not.toContainText("nota interna secreta");
    await expect(page.locator("meta[name=robots]")).toHaveAttribute("content", /noindex/);

    // Se revoca desde el panel y el enlace deja de servir.
    await go("/admin/remodelaciones/rp-qa/progreso");
    await press(page.getByTestId("remodel-share-row").getByRole("button", { name: "Revocar" }));
    await expect(page.getByTestId("remodel-share-row")).toContainText("Revocado");
    await go(`/avance/${token}`);
    await expect(page.getByRole("heading", { name: "Este enlace ya no sirve" })).toBeVisible();
    await expect(page.getByTestId("remodel-timeline")).toHaveCount(0);
  });

  test("un enlace inventado dice que ya no sirve (451)", async ({ go, page }) => {
    await go("/avance/0123456789abcdef0123456789abcdef");
    await expect(page.getByRole("heading", { name: "Este enlace ya no sirve" })).toBeVisible();
  });
});
