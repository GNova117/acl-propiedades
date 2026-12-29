import { test, expect } from "./fixtures.js";

// Grupo C, tanda 3 (migración 0135): conteo por zona, «solo rebajadas», filtro por crédito, historial de precios con gráfica y
// nombres de amenidades en inglés.

const siguiente = (page, press) => press(page.getByRole("button", { name: "Siguiente", exact: true }));
const guardar = async (page, press) => {
  await press(page.locator("form.admin-form button[type=submit]").last());
  await page.waitForURL((u) => u.pathname === "/admin/propiedades");
};

test.describe("Grupo C · listado y filtros", () => {
  test("el selector de zona muestra cuántas propiedades hay en cada una y coincide con el listado (401)", async ({ page, go }) => {
    await go("/");
    await page.locator("#search-zone").focus();
    const opciones = page.locator(".zone-combobox__list li");
    await expect(opciones.first()).toBeVisible();
    const lista = await opciones.evaluateAll((items) => items.map((li) => ({ nombre: li.firstChild.textContent.trim(), n: Number(li.querySelector("[data-testid=zone-count]")?.textContent.replace(/\D/g, "")) })));
    expect(lista.length).toBeGreaterThan(1);
    expect(lista.every((z) => Number.isFinite(z.n))).toBe(true);
    // Una zona con propiedades: el listado de esa zona trae exactamente ese número.
    const conPropiedades = lista.find((z) => z.n > 0);
    await go(`/propiedades?zona=${encodeURIComponent(conPropiedades.nombre)}`);
    await expect(page.locator(".property-card")).toHaveCount(conPropiedades.n);
  });

  test("«solo rebajadas» y «acepta crédito» filtran el listado y salen como chips (340 y 344)", async ({ page, seedAdminSession, go, press }) => {
    await seedAdminSession();
    // El demo ya trae alguna rebajada: se compara contra lo que había.
    await go("/propiedades?rebajadas=1");
    const rebajadasAntes = await page.locator(".property-card").count();
    await go("/admin/propiedades/prop-1");
    const precio = Number((await page.inputValue("#p-price")).replaceAll(",", ""));
    await page.fill("#p-price", String(Math.round(precio * 0.9)));
    await siguiente(page, press);
    await siguiente(page, press);
    await page.getByTestId("property-extras").getByLabel("Infonavit").check();
    await guardar(page, press);

    await go("/propiedades?rebajadas=1");
    await expect(page.locator(".property-card")).toHaveCount(rebajadasAntes + 1);
    await expect(page.locator(".filter-chip", { hasText: "Precio rebajado" })).toBeVisible();

    await go("/propiedades?credito=infonavit");
    await expect(page.locator(".property-card")).toHaveCount(1);
    await expect(page.locator(".filter-chip", { hasText: "Acepta Infonavit" })).toBeVisible();

    await go("/propiedades?credito=fovissste");
    await expect(page.locator(".property-card")).toHaveCount(0);
  });

  test("el historial de precios dibuja la gráfica y resume lo que bajó (424)", async ({ page, seedAdminSession, go, press }) => {
    await seedAdminSession();
    await go("/admin/propiedades/prop-1/historial");
    await expect(page.getByTestId("price-history")).toHaveCount(0); // sin cambios de precio todavía

    await go("/admin/propiedades/prop-1");
    const precio = Number((await page.inputValue("#p-price")).replaceAll(",", ""));
    await page.fill("#p-price", String(Math.round(precio * 0.9)));
    await guardar(page, press);
    await go("/admin/propiedades/prop-1");
    await page.fill("#p-price", String(Math.round(precio * 0.8)));
    await guardar(page, press);

    await go("/admin/propiedades/prop-1/historial");
    const grafica = page.getByTestId("price-history");
    await expect(grafica).toBeVisible();
    await expect(grafica).toContainText("Bajó de");
    await expect(grafica).toContainText("2 cambios de precio");
    await expect(grafica.getByRole("img", { name: "Precio de la propiedad a lo largo del tiempo" })).toBeVisible();
    await expect(grafica.locator("circle")).toHaveCount(3); // precio inicial + 2 cambios
  });

  test("las amenidades salen en inglés en el sitio en inglés, y el equipo puede poner su propio nombre (172)", async ({ page, seedAdminSession, go, press, abrirMenuSitio }) => {
    // Nombre propio para «Bodega».
    await seedAdminSession();
    await go("/admin/zonas");
    const tarjeta = page.locator(".admin-zone-card", { hasText: "Bodega" }).first();
    await tarjeta.getByLabel("Nombre en inglés").fill("Utility room");
    await press(tarjeta.getByRole("button", { name: "Guardar" }));
    await expect(tarjeta.getByLabel("Nombre en inglés")).toHaveValue("Utility room");

    // El sitio en inglés: la de fábrica con su traducción y la que tiene nombre propio con ese nombre.
    await go("/propiedades/prop-1");
    await abrirMenuSitio();
    await press(page.locator(".lang-toggle"));
    const amenidades = page.locator(".property-detail__amenities");
    await expect(amenidades).toContainText("Swimming pool");
    await expect(amenidades).not.toContainText("Alberca");
  });
});
