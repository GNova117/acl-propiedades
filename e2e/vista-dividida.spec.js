import { test, expect } from "./fixtures.js";

// Vista dividida de Prospectos (pantalla ancha): la lista a la izquierda y la ficha del elegido a la derecha. En el teléfono no hay.

const hace = (horas) => new Date(Date.now() - horas * 3600000).toISOString();
const poner = (page, clave, valor) => page.evaluate(([k, v]) => localStorage.setItem(k, JSON.stringify(v)), [clave, valor]);
const leer = (page, clave) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || "null"), clave);

const prospecto = (id, name, stage, extra = {}) => ({
  id,
  name,
  phone: "8715550101",
  email: null,
  source: "manual",
  stage,
  advisor_id: "advisor-1",
  property_id: null,
  looking_for: null,
  notes: null,
  last_contact_at: hace(24),
  next_followup_at: null,
  lost_reason: null,
  created_at: hace(24 * 10),
  updated_at: hace(24),
  ...extra,
});

async function preparar(page, go) {
  await go("/admin/prospectos");
  await poner(page, "acl_local_prospectos", [prospecto("p1", "Ana Arrastre QA", "nuevo"), prospecto("p2", "Beto Arrastre QA", "contactado"), prospecto("p3", "Carla Arrastre QA", "interesado", { lost_reason: null })]);
  await go("/admin/prospectos");
  // La pantalla de carga inicial cubre la página unos segundos y se come el ratón: un arrastre empezado debajo no arranca.
  await expect(page.locator(".loading-screen")).toHaveCount(0, { timeout: 10_000 });
}

test.describe("Vista dividida (pantalla ancha)", () => {
  test.beforeEach(async ({ seedAdminSession }) => {
    await seedAdminSession();
  });

  test("lista a la izquierda y ficha a la derecha: elegir cambia la ficha, se recuerda y «Ver tablero» regresa", async ({ page, go, press, isMobile }) => {
    test.skip(isMobile, "en el teléfono no hay vista dividida (ver la prueba de abajo)");
    await preparar(page, go);
    await press(page.getByRole("button", { name: "Vista dividida" }));

    const lista = page.locator(".prospect-split__list");
    await expect(lista.locator(".prospect-row")).toHaveCount(3);
    // En el orden del tablero (de «Nuevo» a «Perdido»); el primero ya está elegido.
    await expect(lista.locator(".prospect-row").first()).toContainText("Ana Arrastre QA");
    await expect(lista.locator(".prospect-row").first()).toHaveAttribute("aria-pressed", "true");
    const detalle = page.locator(".prospect-split__detail");
    await expect(detalle).toContainText("Ana Arrastre QA");
    await expect(page.locator(".prospect-board")).toHaveCount(0);

    await press(lista.locator(".prospect-row", { hasText: "Carla Arrastre QA" }));
    await expect(detalle).toContainText("Carla Arrastre QA");
    await expect(detalle).not.toContainText("Ana Arrastre QA");
    await expect(detalle.getByRole("link", { name: "Abrir la ficha completa para editarla" })).toHaveAttribute("href", "/admin/prospectos/p3");
    await expect(page.locator('.prospect-timeline')).toBeVisible();

    // Los filtros siguen valiendo: la lista se acorta y la ficha pasa al primero que queda.
    await page.locator(".prospect-filters input[type=search]").fill("Beto"); // el buscador de la pantalla, no el de la barra de arriba
    await expect(lista.locator(".prospect-row")).toHaveCount(1);
    await expect(detalle).toContainText("Beto Arrastre QA");
    await page.locator(".prospect-filters input[type=search]").fill("");

    // Se recuerda al recargar; «Ver tablero» regresa a las columnas.
    await page.reload();
    await expect(page.locator(".prospect-split__list")).toBeVisible();
    await press(page.getByRole("button", { name: "Ver tablero" }));
    await expect(page.locator(".prospect-board")).toBeVisible();
    await expect(page.locator(".prospect-split")).toHaveCount(0);
  });

  test("cambiar la etapa en la ficha de la vista dividida actualiza la lista", async ({ page, go, press, isMobile }) => {
    test.skip(isMobile, "solo pantalla ancha");
    await preparar(page, go);
    await press(page.getByRole("button", { name: "Vista dividida" }));
    await press(page.locator(".prospect-split__list .prospect-row", { hasText: "Beto Arrastre QA" }));
    await expect(page.locator(".prospect-split__detail")).toContainText("Beto Arrastre QA");
    // El selector de etapa de la ficha (mismo cambio que en la ficha completa).
    await page.locator(".prospect-split__detail").getByLabel("Etapa").selectOption("negociacion");
    await expect(page.locator(".prospect-split__list .prospect-row", { hasText: "Beto Arrastre QA" })).toContainText("En negociación");
    expect((await leer(page, "acl_local_prospectos")).find((p) => p.id === "p2").stage).toBe("negociacion");
  });

  test("en el teléfono no hay vista dividida", async ({ page, go, isMobile }) => {
    test.skip(!isMobile, "esta prueba es del teléfono");
    await preparar(page, go);
    await expect(page.getByRole("button", { name: "Vista dividida" })).toHaveCount(0);
  });
});
