import { test, expect, abrirFiltros } from "./fixtures.js";

// Octava tanda de la auditoría (301–506, lo que se pudo hacer sin decisiones de negocio).

test.describe("Auditoría 301–506", () => {
  test("la ficha dice hace cuánto se publicó (solo si es reciente, 520)", async ({ page, go }) => {
    // prop-8 se sembró hace 20 días: se dice. prop-1, hace 200: ya no (le daría al comprador argumento para negociar).
    await go("/propiedades/prop-8");
    await expect(page.locator(".property-detail__code")).toContainText(/Publicada (hoy|hace \d+ días?)/);
    await go("/propiedades/prop-1");
    await expect(page.locator(".property-detail__code")).toContainText("ACL-");
    await expect(page.locator(".property-detail__code")).not.toContainText("Publicada");
  });

  test("la dirección de Contacto es un enlace a «Cómo llegar»", async ({ page, go }) => {
    await go("/contacto");
    await expect(page.locator(".contact-page__address a")).toHaveAttribute("href", /google\.com\/maps\/search/);
  });

  test("el buscador del inicio recuerda la última búsqueda", async ({ page, go, press }) => {
    await go("/");
    await page.locator("input[name=zone]").first().fill("Torreón");
    await page.locator("input[name=maxPrice]").first().fill("2000000");
    await press(page.locator(".search-bar__submit").first());
    await page.waitForURL("**/propiedades?**");
    await go("/");
    await expect(page.locator("input[name=zone]").first()).toHaveValue("Torreón");
    await expect(page.locator("input[name=maxPrice]").first()).toHaveValue("2,000,000");
  });

  test("«Vistos recientemente» se puede borrar", async ({ page, go, press }) => {
    await go("/propiedades/prop-1");
    await expect(page.locator("h1").first()).toBeVisible();
    await go("/propiedades/prop-2");
    await expect(page.locator("h1").first()).toBeVisible();
    const borrar = page.getByRole("button", { name: "Borrar historial" });
    await expect(borrar).toBeVisible();
    await press(borrar);
    await expect(borrar).toHaveCount(0);
  });

  test("el botón «Limpiar» del listado está deshabilitado sin filtros", async ({ page, go, press, isMobile }) => {
    await go("/propiedades");
    const limpiar = page.locator(".property-filters__clear");
    if (isMobile) {
      // En celular (524) ni se muestra mientras no hay filtros, tampoco con el panel abierto.
      await press(page.locator(".property-filters__toggle"));
      await expect(limpiar).toBeHidden();
    } else {
      await expect(limpiar).toBeDisabled();
    }
  });

  test("una comparación se abre desde un enlace y resalta el mejor valor", async ({ page, go }) => {
    await go("/comparar?ids=prop-1,prop-2");
    await expect(page.locator(".compare-table th a")).toHaveCount(2);
    await expect(page.getByText("Precio por m²")).toBeVisible();
    await expect(page.getByRole("button", { name: "Copiar enlace de la comparación" })).toHaveCount(0); // vista compartida: sin acciones propias
  });

  test("el chat ofrece tres arranques con un toque", async ({ page, go, press }) => {
    await go("/");
    await press(page.locator(".chat-widget__toggle"));
    await expect(page.locator(".chat-widget__starter")).toHaveCount(3);
  });

  test("la calculadora termina en una acción", async ({ page, go }) => {
    await go("/calculadora");
    await expect(page.getByRole("link", { name: "Pedir estimación formal" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Hablar con un asesor" })).toBeVisible();
  });

  test("Mensajes se filtra por canal y se puede buscar", async ({ page, loginAdmin, go, press }) => {
    await loginAdmin();
    await go("/admin/mensajes");
    await abrirFiltros(page, press);
    await expect(page.locator("#message-channel-filter")).toBeVisible();
    await expect(page.locator("#message-search")).toBeVisible();
  });
});
