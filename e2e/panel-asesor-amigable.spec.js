import { test, expect } from "./fixtures.js";

// Panel más cómodo para los asesores (primera tanda): barra de arriba limpia en el teléfono, Propiedades y Prospectos con la
// lista en la primera pantalla, la Agenda recuerda la vista y textos corregidos. En pruebas unitarias: «Solo mis
// propiedades» (src/lib/onlyMinePreference.test.js), la vista de la Agenda (src/lib/agendaViewPreference.test.js) y
// Seguridad / Mis avisos dentro de Mi perfil para un asesor (src/lib/adminNav.test.js).

const MAS_DEL_ENCABEZADO = ".admin-header summary.btn";

test.describe("Panel del asesor más amigable", () => {
  test.beforeEach(async ({ seedAdminSession }) => {
    await seedAdminSession();
  });

  test("barra de arriba: en el teléfono solo buscar y avisos; tema e idioma pasan al menú «Más»", async ({ page, go, press, isMobile }) => {
    await go("/admin/propiedades");
    const barra = page.locator(".admin-layout__topbar");
    await expect(barra.locator(".admin-search__input")).toBeVisible();
    if (!isMobile) {
      // Computadora: igual que antes, todo en la barra.
      await expect(barra.getByRole("button", { name: /Activar modo/ })).toBeVisible();
      await expect(barra.locator(".lang-toggle")).toBeVisible();
      await expect(page.locator(".admin-layout__drawer-prefs")).toBeHidden();
      return;
    }
    await expect(page.locator(".admin-layout__menu-btn")).toHaveCount(0); // el ☰ repetía lo de «Más»
    await expect(barra.getByRole("button", { name: /Activar modo/ })).toBeHidden();
    await expect(barra.locator(".lang-toggle")).toBeHidden();
    // El buscador ya tiene espacio para leerse (antes le quedaban ~60 px y se leía «Bus»).
    const ancho = (await barra.locator(".admin-search__input").boundingBox()).width;
    expect(ancho, "ancho del buscador en la barra").toBeGreaterThan(150);

    await press(page.locator(".admin-tabbar__more"));
    const prefs = page.locator(".admin-layout__drawer-prefs");
    await expect(prefs.getByRole("button", { name: /Activar modo/ })).toBeVisible();
    await press(prefs.locator(".lang-toggle"));
    await expect(page.locator(".admin-layout__logout")).toContainText("Sign out");
    await expect(prefs.locator(".lang-toggle")).toHaveText("ES");
    await press(prefs.locator(".lang-toggle"));
    await expect(page.locator(".admin-layout__logout")).toContainText("Cerrar sesión");
  });

  test("Propiedades: en el teléfono lo de menor uso va tras «⋯ Más»; «Nueva» y «Armar selección» siguen a la vista", async ({ page, go, press, isMobile }) => {
    await go("/admin/propiedades");
    await expect(page.getByRole("link", { name: "Nueva propiedad" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Armar selección" })).toBeVisible();
    const exportar = page.getByRole("button", { name: "Exportar CSV" });
    const papelera = page.getByRole("link", { name: "Papelera y archivo" });
    if (!isMobile) {
      await expect(exportar).toBeVisible();
      await expect(papelera).toBeVisible();
      await expect(page.locator(MAS_DEL_ENCABEZADO, { hasText: "⋯ Más" })).toHaveCount(0);
      return;
    }
    await expect(exportar).toBeHidden();
    await expect(papelera).toBeHidden();
    // La primera tarjeta de la lista ya se asoma en la primera pantalla.
    const primera = page.locator(".admin-table tbody tr.admin-row").first();
    expect((await primera.boundingBox()).y, "la lista empieza dentro de la primera pantalla").toBeLessThan(page.viewportSize().height);
    await press(page.locator(MAS_DEL_ENCABEZADO, { hasText: "⋯ Más" }));
    await expect(exportar).toBeVisible();
    await expect(papelera).toBeVisible();
    await expect(page.getByRole("button", { name: "Ver en mapa" })).toBeVisible();
  });

  test("Prospectos: en el teléfono los filtros se pliegan tras «Filtros» y el botón cuenta los puestos", async ({ page, go, press, isMobile }) => {
    await go("/admin/prospectos");
    const vencidos = page.getByLabel("Solo seguimientos vencidos");
    const boton = page.locator(".prospect-filters__toggle");
    if (!isMobile) {
      await expect(vencidos).toBeVisible();
      await expect(boton).toBeHidden();
      return;
    }
    await expect(page.locator(".prospect-filters input[type=search]")).toBeVisible();
    await expect(vencidos).toBeHidden();
    await expect(boton).toHaveText("Filtros");
    await press(boton);
    await expect(boton).toHaveAttribute("aria-expanded", "true");
    await press(vencidos);
    await press(page.getByLabel("Solo calientes"));
    await expect(boton).toHaveText("Filtros (2)");
    await press(boton);
    await expect(vencidos).toBeHidden();
  });

  test("Prospectos: si se llega ya filtrado desde otra pantalla, los filtros abren desplegados", async ({ page, go }) => {
    await go("/admin/prospectos?filtro=vencidos");
    await expect(page.getByLabel("Solo seguimientos vencidos")).toBeChecked();
    await expect(page.getByLabel("Solo seguimientos vencidos")).toBeVisible();
  });

  test("Agenda: recuerda la última vista elegida y el mes no lleva «De» con mayúscula", async ({ page, go, press }) => {
    await go("/admin/agenda");
    const titulo = page.locator(".agenda-calendar__title").first();
    await expect(titulo).toBeVisible();
    expect(await titulo.evaluate((el) => getComputedStyle(el).textTransform)).toBe("none");
    expect(await titulo.innerText()).not.toMatch(/ De /);

    await press(page.getByRole("button", { name: "Día", exact: true }));
    await expect(page.locator(".agenda-grid__col")).toHaveCount(1);
    await go("/admin/agenda");
    await expect(page.getByRole("button", { name: "Día", exact: true })).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator(".agenda-grid__col")).toHaveCount(1);

    await press(page.getByRole("button", { name: "Calendario", exact: true }));
    await go("/admin/agenda");
    await expect(page.locator(".agenda-calendar__grid, .agenda-calendar__day").first()).toBeVisible();
    await expect(page.getByRole("button", { name: "Calendario", exact: true })).toHaveAttribute("aria-pressed", "true");
  });

  test("Tabla del mes: «1 visita» y «1 venta» en singular", async ({ page, go }) => {
    await go("/admin/mi-dia");
    await page.evaluate(() => {
      const hoy = new Date().toISOString();
      localStorage.setItem("acl_local_visits", JSON.stringify([{ id: "sv1", property_id: "prop-1", advisor_id: "advisor-1", visited_at: hoy, interest: "interesado" }]));
      localStorage.setItem("acl_local_prospectos", "[]");
    });
    await go("/admin/mi-dia");
    const fila = page.locator(".leaderboard__row", { hasText: "Carlos Delgado" });
    await expect(fila).toContainText("1 visita ·");
    await expect(fila).toContainText("0 contactos");
    await expect(fila).not.toContainText("1 visitas");
  });
});

test.describe("Entrada al panel", () => {
  test("el título habla de asesores y oficina, no solo de «administrador»", async ({ page, go }) => {
    await go("/admin/login");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Acceso para asesores y oficina");
  });
});
