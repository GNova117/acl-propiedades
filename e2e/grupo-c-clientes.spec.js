import { test, expect, llenarDatosBasicosCliente, llenarExpediente } from "./fixtures.js";

// Grupo C, tanda 7 (migración 0139): etiquetas de cliente con búsqueda y filtro (435), y cumpleaños y aniversario de compra en «Mi día» (436).

const iso = (date) => {
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};
const hoyMenosAnios = (years, days = 0) => {
  const d = new Date();
  d.setFullYear(d.getFullYear() - years);
  d.setDate(d.getDate() + days);
  return iso(d);
};

const crearCliente = async (page, press, { nombre, tags = "", compra = "", nacimiento = "" }) => {
  await page.goto("/admin/clientes/nuevo");
  await llenarDatosBasicosCliente(page, { nombre, financiamiento: "contado" });
  await llenarExpediente(page, { financiamiento: "contado" });
  if (nacimiento) {
    await press(page.getByRole("button", { name: /Datos personales/ }));
    await page.fill("#c-fecha_nacimiento", nacimiento);
  }
  if (tags || compra) await press(page.getByRole("button", { name: /Notas y seguimiento/ }));
  if (tags) await page.fill("#c-tags", tags);
  if (compra) await page.fill("#c-purchase-date", compra);
  await press(page.getByRole("button", { name: "Guardar" }));
  await expect(page).toHaveURL(/\/admin\/clientes$/);
};

test.describe("Grupo C · clientes", () => {
  test("etiquetas: se capturan, salen en la lista, se buscan y se filtran (435)", async ({ page, seedAdminSession, press }) => {
    await seedAdminSession();
    await crearCliente(page, press, { nombre: "Cliente Inversionista QA", tags: "Inversionista, Primera vivienda, inversionista" });
    await crearCliente(page, press, { nombre: "Cliente Reubicación QA", tags: "reubicación" });

    const guardado = await page.evaluate(() => JSON.parse(localStorage.getItem("acl_local_clients") || "[]").find((c) => c.name === "Cliente Inversionista QA"));
    expect(guardado.tags).toEqual(["inversionista", "primera vivienda"]); // minúsculas y sin repetir

    await expect(page.locator("tr", { hasText: "Cliente Inversionista QA" }).getByTestId("client-tags")).toContainText("inversionista");
    // Buscar por etiqueta.
    await page.fill("#client-search", "reubica");
    await expect(page.locator("tbody tr", { hasText: "Cliente Reubicación QA" })).toHaveCount(1);
    await expect(page.locator("tbody tr", { hasText: "Cliente Inversionista QA" })).toHaveCount(0);
    await page.fill("#client-search", "");
    // Filtrar por etiqueta (el filtro puede estar plegado en teléfono).
    const filtros = page.getByRole("button", { name: /^Filtros/ });
    if (await filtros.isVisible()) await press(filtros);
    await page.selectOption("#client-tag-filter", "inversionista");
    await expect(page.locator("tbody tr", { hasText: "Cliente Inversionista QA" })).toHaveCount(1);
    await expect(page.locator("tbody tr", { hasText: "Cliente Reubicación QA" })).toHaveCount(0);
  });

  test("«Mi día» avisa los cumpleaños y aniversarios de compra de la semana, con mensaje de WhatsApp (436)", async ({ page, seedAdminSession, go, press }) => {
    await seedAdminSession();
    // Aniversario hoy (2 años de la compra) y cumpleaños mañana (30 años).
    await crearCliente(page, press, { nombre: "Cliente Aniversario QA", compra: hoyMenosAnios(2) });
    await crearCliente(page, press, { nombre: "Cliente Cumple QA", nacimiento: hoyMenosAnios(30, 1) });
    await go("/admin/mi-dia");
    const panel = page.getByTestId("client-followups");
    await expect(panel).toBeVisible();
    const aniversario = panel.locator("li", { hasText: "Cliente Aniversario QA" });
    await expect(aniversario).toContainText("2 años de su compra");
    await expect(aniversario).toContainText("Hoy");
    const cumple = panel.locator("li", { hasText: "Cliente Cumple QA" });
    await expect(cumple).toContainText("Cumple 30 años");
    await expect(cumple).toContainText("Mañana");
    const href = await cumple.getByRole("link", { name: "Felicitar por WhatsApp" }).getAttribute("href");
    expect(href).toMatch(/^https:\/\/wa\.me\/528715550101\?text=/);
    expect(decodeURIComponent(href)).toContain("feliz cumpleaños");
  });
});
