import { test, expect, isoDate } from "./fixtures.js";

// Panel más cómodo para los asesores (primera tanda): barra de arriba limpia en el teléfono, Propiedades y Prospectos con la
// lista en la primera pantalla, la Agenda recuerda la vista y textos corregidos. En pruebas unitarias: «Solo mis
// propiedades» (src/lib/onlyMinePreference.test.js), la vista de la Agenda (src/lib/agendaViewPreference.test.js) y
// Seguridad / Mis avisos dentro de Mi perfil para un asesor (src/lib/adminNav.test.js).
//
// Segunda tanda (al final): «Registrar visita» con buscador de propiedad y las citas de hoy a un toque, y Mi día con
// sugerencias cuando el día está libre. En pruebas unitarias: src/lib/visitPropertyPicker.test.js y
// src/lib/freeDaySuggestions.test.js.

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

test.describe("Panel del asesor más amigable (segunda tanda)", () => {
  test.beforeEach(async ({ seedAdminSession }) => {
    await seedAdminSession();
  });

  test("Registrar visita: la propiedad se busca por colonia o código; escribir encima la suelta", async ({ page, go, press }) => {
    await go("/admin/visitas/nueva");
    const campo = page.locator("#visit-property");
    await expect(campo).toHaveAttribute("role", "combobox");
    await press(campo);
    const lista = page.getByRole("listbox", { name: "Propiedades" });
    await expect(lista).toBeVisible();
    // Sin acentos ni mayúsculas, y con una sola coincidencia Enter la elige sin enviar el formulario.
    await campo.fill("FRESNOS");
    await expect(lista.getByRole("option")).toHaveCount(1);
    await expect(lista.getByRole("option")).toContainText("ACL-1003");
    await campo.press("Enter");
    await expect(campo).toHaveValue("ACL-1003 · Casa en Los Fresnos");
    await expect(lista).toHaveCount(0);
    await expect(page).toHaveURL(/\/admin\/visitas\/nueva$/);
    // Del código basta el número.
    await campo.fill("1002");
    await expect(lista.getByRole("option").first()).toContainText("ACL-1002");
    // Sin coincidencias lo dice; y como se escribió encima, ya no hay propiedad elegida: al guardar la pide.
    await campo.fill("zzzz");
    await expect(lista).toContainText("Ninguna propiedad coincide");
    await campo.press("Escape");
    await press(page.locator("form.visit-form button[type=submit]"));
    await expect(page.locator(".visit-form .form-field", { has: campo }).locator(".form-error")).toBeVisible();
  });

  test("Registrar visita: ofrece las citas de hoy y al tocar una se llenan la propiedad, la hora y quién visitó", async ({ page, go, press }) => {
    await go("/admin/visitas");
    await page.evaluate((hoy) => {
      const citas = JSON.parse(localStorage.getItem("acl_local_agenda_citas") || "[]");
      citas.push({
        id: "cita-tanda-2",
        titulo: "Visita QA Tanda 2",
        fecha: hoy,
        hora: "00:05:00",
        property_id: "prop-3",
        advisor_id: "advisor-1",
        status: "confirmada",
        contact_name: "Ana QA Tanda",
        contact_phone: "8711234567",
      });
      localStorage.setItem("acl_local_agenda_citas", JSON.stringify(citas));
    }, isoDate(0));
    await go("/admin/visitas/nueva");
    const cita = page.locator(".visit-form__cita", { hasText: "Ana QA Tanda" });
    await expect(cita).toContainText("00:05");
    await expect(cita).toContainText("ACL-1003 · Casa en Los Fresnos");
    // Aunque ya se haya empezado a escribir en el buscador, la cita manda: el campo muestra su propiedad.
    await press(page.locator("#visit-property"));
    await page.locator("#visit-property").fill("zzzz");
    await page.locator("#visit-property").press("Escape");
    await press(cita);
    await expect(cita).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#visit-property")).toHaveValue("ACL-1003 · Casa en Los Fresnos");
    await expect(page.locator("#visit-prospect")).toHaveValue("Ana QA Tanda");
    await expect(page.locator("#visit-when")).toHaveValue(`${isoDate(0)}T00:05`);
    await expect(page.locator("main")).toContainText("Esta visita viene de una cita de la Agenda");
  });

  test("Mi día: con el día libre sugiere prospectos olvidados y fichas incompletas, y lleva a cada lista ya filtrada", async ({ page, go, press }) => {
    await go("/admin/visitas");
    await page.evaluate((hace) => {
      localStorage.setItem("acl_local_agenda_citas", "[]");
      const olvidado = { id: "olvidado-qa", name: "Olvidado QA", stage: "contactado", advisor_id: "advisor-1", phone: "8710000001", last_contact_at: hace, created_at: hace };
      localStorage.setItem("acl_local_prospectos", JSON.stringify([olvidado]));
    }, new Date(Date.now() - 10 * 864e5).toISOString());
    await go("/admin/mi-dia");
    const tarjeta = page.locator(".my-day__clear");
    await expect(tarjeta).toContainText("Día libre");
    await expect(tarjeta).toContainText("Si te sobra tiempo:");
    await expect(tarjeta).toContainText("1 prospecto lleva 7 días o más sin contacto");
    await expect(tarjeta).toContainText("Olvidado QA");
    // La oficina (sin asesor vinculado) ve las fichas disponibles de todos; en la demo, varias están incompletas.
    await expect(tarjeta).toContainText(/\d+ fichas disponibles están incompletas/);

    await press(tarjeta.getByRole("link", { name: "Ver prospectos" }));
    await expect(page).toHaveURL(/\/admin\/prospectos\?filtro=olvidados$/);
    await expect(page.locator("main")).toContainText("Olvidado QA");

    await go("/admin/mi-dia");
    await press(page.locator(".my-day__clear").getByRole("link", { name: "Completar fichas" }));
    await expect(page).toHaveURL(/\/admin\/propiedades\?filtro=incompletas&estatus=disponible$/);
    await expect(page.getByLabel("Solo fichas incompletas")).toBeChecked();
    // ACL-1002 está disponible e incompleta; ACL-1001 ya está completa y ACL-1003 está apartada.
    await expect(page.locator("main")).toContainText("ACL-1002");
    await expect(page.locator("main")).not.toContainText("ACL-1001");
    await expect(page.locator("main")).not.toContainText("ACL-1003");
  });
});
