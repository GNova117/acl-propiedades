import { test, expect } from "./fixtures.js";

// Grupo C, tanda 16: «en negociación» derivado de las ofertas abiertas (425). Sin SQL ni estatus nuevo.

const hace = (dias) => new Date(Date.now() - dias * 864e5).toISOString();

async function sembrarOfertas(page) {
  await page.evaluate((fechas) => {
    localStorage.setItem("acl_local_property_offers", JSON.stringify([
      { id: "of-1", property_id: "prop-1", party: "cliente", buyer_name: "Ana QA", amount: 1500000, status: "abierta", created_at: fechas.reciente },
      { id: "of-2", property_id: "prop-1", party: "cliente", buyer_name: "Beto QA", amount: 1650000, status: "abierta", created_at: fechas.reciente },
      { id: "of-3", property_id: "prop-2", party: "cliente", buyer_name: "Carla QA", amount: 900000, status: "abierta", created_at: fechas.vieja },
      { id: "of-4", property_id: "prop-4", party: "cliente", buyer_name: "Dani QA", amount: 800000, status: "rechazada", created_at: fechas.reciente },
    ]));
  }, { reciente: hace(1), vieja: hace(10) });
}

test.describe("Grupo C · en negociación", () => {
  test("Propiedades marca las que tienen ofertas abiertas, las filtra y avisa las estancadas (425)", async ({ page, seedAdminSession, go, press, isMobile }) => {
    await seedAdminSession();
    await go("/admin/propiedades");
    await sembrarOfertas(page);
    await go("/admin/propiedades");

    const insignias = page.getByTestId("negotiation-badge");
    await expect(insignias).toHaveCount(2); // prop-1 y prop-2; la oferta rechazada de prop-4 no cuenta
    await expect(insignias.filter({ hasText: "2 ofertas" })).toHaveCount(1);
    await expect(insignias.filter({ hasText: "10 días sin movimiento" })).toHaveCount(1);

    if (isMobile) await press(page.getByRole("button", { name: /^Filtros/ })); // en el teléfono los filtros van plegados
    await page.locator("#ap-status").selectOption("negociacion");
    await expect(page.locator(".admin-table tbody tr.admin-row")).toHaveCount(2);
  });

  test("Mi día lista la negociación con las estancadas primero y enlaza al filtro (425)", async ({ page, seedAdminSession, go, press }) => {
    await seedAdminSession();
    await go("/admin/mi-dia");
    await sembrarOfertas(page);
    await go("/admin/mi-dia");

    const panel = page.getByTestId("negotiation-panel");
    await expect(panel).toBeVisible();
    await expect(panel.locator("li")).toHaveCount(2);
    await expect(panel.locator("li").first()).toContainText("10 días sin movimiento");

    await press(panel.getByRole("link", { name: "Ver en Propiedades" }));
    await expect(page).toHaveURL(/estatus=negociacion/);
    await expect(page.locator("#ap-status")).toHaveValue("negociacion");
  });

  test("sin ofertas abiertas no hay panel ni insignias (425)", async ({ page, seedAdminSession, go }) => {
    await seedAdminSession();
    await go("/admin/mi-dia");
    await expect(page.getByTestId("negotiation-panel")).toHaveCount(0);
    await go("/admin/propiedades");
    await expect(page.getByTestId("negotiation-badge")).toHaveCount(0);
  });
});
