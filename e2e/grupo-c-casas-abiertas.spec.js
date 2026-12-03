import { test, expect } from "./fixtures.js";

// Grupo C, tanda 18: casas abiertas en la ficha y en el inicio (371).

const local = (d) => {
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

test.describe("Grupo C · casas abiertas", () => {
  test("el equipo programa una casa abierta y el sitio la publica en la ficha y en el inicio (371)", async ({ page, seedAdminSession, go, press }) => {
    await seedAdminSession();
    await go("/admin/propiedades");
    await page.evaluate(() => localStorage.removeItem("acl_local_open_houses"));

    const id = "prop-1"; // «Casa en Residencial Senderos»: disponible y activa en los datos de muestra
    await go(`/admin/propiedades/${id}`);
    await expect(page.getByTestId("open-houses-panel")).toBeVisible();
    await expect(page.getByTestId("open-houses-panel")).toContainText("Todavía no hay casas abiertas");

    // Una fecha pasada se rechaza con un mensaje claro.
    await page.locator("#oh-start").fill(local(new Date(Date.now() - 5 * 864e5)));
    await press(page.getByRole("button", { name: "Agregar casa abierta" }));
    await expect(page.getByRole("alert")).toContainText("ya pasó");

    // Una próxima se guarda; el cierre se propone solo.
    const inicio = new Date(Date.now() + 3 * 864e5);
    inicio.setHours(10, 0, 0, 0);
    await page.locator("#oh-start").fill(local(inicio));
    await expect(page.locator("#oh-end")).not.toHaveValue("");
    await page.locator("#oh-notes").fill("Entrada por el portón azul");
    await press(page.getByRole("button", { name: "Agregar casa abierta" }));
    await expect(page.getByTestId("open-house-row")).toHaveCount(1);
    await expect(page.getByTestId("open-house-row")).toContainText("portón azul");

    // En la ficha pública aparece con su enlace al calendario.
    await go(`/propiedades/${id}`);
    const bloque = page.getByTestId("open-houses");
    await expect(bloque).toContainText("Casa abierta");
    await expect(bloque).toContainText("portón azul");
    await expect(bloque.getByRole("link", { name: "Agregar a mi calendario" })).toHaveAttribute("href", /calendar\.google\.com/);

    // Y en el inicio.
    await go("/");
    await expect(page.getByTestId("home-open-houses")).toContainText("Próximas casas abiertas");

    // Quitarla la retira de la ficha.
    await go(`/admin/propiedades/${id}`);
    await press(page.getByTestId("open-house-row").getByRole("button", { name: "Eliminar" }));
    await expect(page.getByTestId("open-house-row")).toHaveCount(0);
    await go(`/propiedades/${id}`);
    await expect(page.getByTestId("open-houses")).toHaveCount(0);
  });
});
