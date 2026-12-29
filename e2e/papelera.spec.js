import { test, expect } from "./fixtures.js";

// Lo borrado en el panel se puede recuperar (986, 1006).

test("un cliente borrado queda en la papelera y se restaura", async ({ page, go, press, loginAdmin }) => {
  await loginAdmin();
  await page.evaluate(() => {
    const clients = JSON.parse(localStorage.getItem("acl_local_clients") || "[]");
    clients.push({ id: "papelera-1", name: "Persona de la papelera", type: "comprador", tags: [], created_at: new Date().toISOString() });
    localStorage.setItem("acl_local_clients", JSON.stringify(clients));
  });
  await go("/admin/clientes");
  const row = page.locator("tr.admin-row", { hasText: "Persona de la papelera" });
  await press(row.locator(".row-more > summary").first());
  await press(row.getByRole("button", { name: "Eliminar" }));
  await expect(row).toHaveCount(0);

  const trash = page.getByTestId("trash-panel");
  await press(trash.locator("summary"));
  await press(trash.getByRole("button", { name: "Restaurar" }));
  await expect(page.locator("tr.admin-row", { hasText: "Persona de la papelera" })).toHaveCount(1);
  await expect(trash).toHaveCount(0);
});
