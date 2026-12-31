import { test, expect, isoDate, abrirFiltros, abrirMas, elegirEnBuscador } from "./fixtures.js";

// Panel más cómodo para los asesores (primera tanda): barra de arriba limpia en el teléfono, Propiedades y Prospectos con la
// lista en la primera pantalla, la Agenda recuerda la vista y textos corregidos. En pruebas unitarias: «Solo mis
// propiedades» (src/lib/onlyMinePreference.test.js), la vista de la Agenda (src/lib/agendaViewPreference.test.js) y
// Seguridad / Mis avisos dentro de Mi perfil para un asesor (src/lib/adminNav.test.js).
//
// Segunda tanda: «Registrar visita» con buscador de propiedad y las citas de hoy a un toque, y Mi día con
// sugerencias cuando el día está libre. En pruebas unitarias: src/lib/visitPropertyPicker.test.js y
// src/lib/freeDaySuggestions.test.js.
//
// Tercera tanda (al final): lo que en el teléfono se salía o se repetía. «Guardar» del formulario por pasos, el singular
// del resumen de Mi día, la ficha de prospecto sin repetidos, y Mis visitas, Clientes, Mensajes y Gastos como tarjetas,
// con filtros plegados y lo de menor uso tras «⋯ Más». En pruebas unitarias: src/lib/visitSearch.test.js y
// src/lib/prospectActions.test.js (último contacto en corto).
//
// Cuarta tanda (al final): formularios más rápidos. Nueva cita con los atajos junto a la fecha, título que se llena solo y
// buscadores de propiedad y cliente; Nuevo prospecto con lo mínimo arriba y atajos de seguimiento; la ficha con Llamar,
// WhatsApp y Registrar contacto fijos abajo en el teléfono; Mi día con menos botones y la tarjeta que abre la ficha. En
// pruebas unitarias: src/lib/citaTitle.test.js y src/lib/clientPicker.test.js.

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
        hora: "00:00:00", // la hora de la visita no puede ser futura: con 00:05 fallaba si corría justo después de medianoche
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
    await expect(cita).toContainText("00:00");
    await expect(cita).toContainText("ACL-1003 · Casa en Los Fresnos");
    // Aunque ya se haya empezado a escribir en el buscador, la cita manda: el campo muestra su propiedad.
    await press(page.locator("#visit-property"));
    await page.locator("#visit-property").fill("zzzz");
    await page.locator("#visit-property").press("Escape");
    await press(cita);
    await expect(cita).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#visit-property")).toHaveValue("ACL-1003 · Casa en Los Fresnos");
    await expect(page.locator("#visit-prospect")).toHaveValue("Ana QA Tanda");
    await expect(page.locator("#visit-when")).toHaveValue(`${isoDate(0)}T00:00`);
    await expect(page.locator("main")).toContainText("Esta visita viene de una cita de la Agenda");
  });

  test("Mi día: con el día libre sugiere prospectos olvidados y fichas incompletas, y lleva a cada lista ya filtrada", async ({ page, go, press }) => {
    await go("/admin/visitas");
    await page.evaluate((hace) => {
      localStorage.setItem("acl_local_agenda_citas", "[]");
      // 915: sin apartados, exclusivas ni ofertas abiertas el día sí está libre.
      for (const clave of ["property_offers", "property_holds", "development_holds", "property_contracts"]) localStorage.setItem(`acl_local_${clave}`, "[]");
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

const sinDesborde = async (page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), "la página se desborda de lado").toBeLessThanOrEqual(1);

// Que se vea entero: el borde derecho dentro de la pantalla (antes «Guardar» quedaba cortado sin que la página se desbordara).
const dentroDeLaPantalla = async (page, locator) => {
  await locator.scrollIntoViewIfNeeded();
  const caja = await locator.boundingBox();
  expect(caja, "no se ve").not.toBeNull();
  expect(caja.x + caja.width, "se sale por la derecha").toBeLessThanOrEqual(page.viewportSize().width);
};

const poner = (page, clave, valor) => page.evaluate(([k, v]) => localStorage.setItem(k, JSON.stringify(v)), [clave, valor]);

test.describe("Panel del asesor más amigable (tercera tanda)", () => {
  test.beforeEach(async ({ seedAdminSession }) => {
    await seedAdminSession();
  });

  test("Editar propiedad: «Anterior», «Siguiente», «Guardar» y «Cancelar» caben en la pantalla", async ({ page, go }) => {
    await go("/admin/propiedades/prop-1");
    const acciones = page.locator("form .admin-form__actions").first();
    for (const nombre of ["Anterior", "Siguiente", "Guardar", "Cancelar"]) {
      await dentroDeLaPantalla(page, acciones.getByRole("button", { name: nombre, exact: true }));
    }
  });

  test("Mi día: el resumen dice «1 contacto», no «1 contactos»", async ({ page, go }) => {
    await go("/admin/visitas");
    await poner(page, "acl_local_agenda_citas", []);
    await poner(page, "acl_local_prospectos", [
      { id: "uno-qa", name: "Uno QA", stage: "contactado", advisor_id: "advisor-1", phone: "8710000002", next_followup_at: isoDate(0), last_contact_at: new Date().toISOString(), created_at: new Date().toISOString() },
    ]);
    await go("/admin/mi-dia");
    await expect(page.locator(".my-day__summary")).toHaveText("Hoy: 0 citas por atender y 1 contacto por hacer.");
  });

  test("Ficha de prospecto: un solo «Volver a Prospectos», sin datos repetidos y la etapa con su etiqueta", async ({ page, go }) => {
    await go("/admin/visitas");
    await poner(page, "acl_local_prospectos", [
      {
        id: "ficha-qa",
        name: "Ficha QA",
        stage: "contactado",
        advisor_id: "advisor-1",
        phone: "8710000003",
        next_followup_at: isoDate(3),
        last_contact_at: new Date(Date.now() - 2 * 864e5).toISOString(),
        created_at: new Date(Date.now() - 5 * 864e5).toISOString(),
      },
    ]);
    await go("/admin/prospectos/ficha-qa");
    const ficha = page.locator(".prospect-profile");
    await expect(ficha.locator("h1")).toHaveText("Ficha QA");
    await expect(page.getByRole("link", { name: /Volver a Prospectos/ })).toHaveCount(1);
    // La fecha del seguimiento va en los datos; la etiqueta «Seguimiento: …» la repetía.
    await expect(ficha.locator(".prospect-chip", { hasText: "Seguimiento:" })).toHaveCount(0);
    await expect(ficha.locator(".prospect-profile__facts dd", { hasText: /^Hace 2 días$/ })).toBeVisible();
    await expect(ficha).not.toContainText("Último contacto: hace");
    await ficha.getByLabel("Etapa", { exact: true }).selectOption("interesado");
    await expect(ficha.locator(".prospect-chip", { hasText: "Interesado" })).toBeVisible();
  });

  test("Mis visitas: se busca por persona o propiedad; en el teléfono tarjetas, filtros plegados y exportar tras «⋯ Más»", async ({ page, go, press, isMobile }) => {
    await go("/admin/visitas");
    const filas = page.locator(".visits-table tbody tr.admin-row");
    await expect(filas.first()).toBeVisible();
    const total = await filas.count();
    await page.fill("#visits-search", "senderos");
    await expect(filas.first()).toContainText("Senderos");
    expect(await filas.count()).toBeLessThan(total);
    await expect(filas.filter({ hasNotText: /senderos/i })).toHaveCount(0);

    const exportar = page.getByRole("button", { name: "Exportar CSV" });
    if (!isMobile) {
      await expect(exportar).toBeVisible();
      await expect(page.locator("#visits-interest")).toBeVisible();
      return;
    }
    await expect(page.locator("#visits-interest")).toBeHidden();
    await abrirFiltros(page, press);
    await expect(page.locator("#visits-interest")).toBeVisible();
    const caja = await filas.first().boundingBox();
    expect(caja.width).toBeGreaterThan(page.viewportSize().width * 0.85);
    await dentroDeLaPantalla(page, filas.first().getByRole("link", { name: "Editar" }));
    await expect(exportar).toBeHidden();
    await press(page.locator(MAS_DEL_ENCABEZADO, { hasText: "⋯ Más" }));
    await expect(exportar).toBeVisible();
    await sinDesborde(page);
  });

  test("Clientes: en el teléfono columnas, exportar y PDF tras «⋯ Más»; los prospectos sin convertir, en tarjetas", async ({ page, go, press, isMobile }) => {
    await go("/admin/visitas");
    await poner(page, "acl_local_prospectos", [
      { id: "pac-qa", name: "Prospecto Tarjeta QA", stage: "interesado", advisor_id: "advisor-1", phone: "8710000004", email: "pac.qa@example.com", created_at: new Date().toISOString() },
    ]);
    await go("/admin/clientes");
    await expect(page.getByRole("link", { name: "Nuevo cliente" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Enlace de registro" })).toBeVisible();
    const bloque = page.getByTestId("prospects-as-contacts");
    const abrir = bloque.locator(".prospects-as-contacts__head button");
    if ((await abrir.getAttribute("aria-expanded")) !== "true") await press(abrir);
    const tarjeta = bloque.locator("tr.pac-row", { hasText: "Prospecto Tarjeta QA" });
    await dentroDeLaPantalla(page, tarjeta.getByRole("button", { name: "Convertir en cliente" }));

    const pdf = page.getByRole("button", { name: "Descargar PDF" });
    if (!isMobile) {
      await expect(pdf).toBeVisible();
      await expect(page.locator(MAS_DEL_ENCABEZADO, { hasText: "⋯ Más" })).toHaveCount(0);
      return;
    }
    await expect(pdf).toBeHidden();
    await press(page.locator(MAS_DEL_ENCABEZADO, { hasText: "⋯ Más" }));
    await expect(pdf).toBeVisible();
    await expect(page.getByRole("button", { name: "Exportar CSV" })).toBeVisible();
    await sinDesborde(page);
  });

  test("Mensajes: en el teléfono solo el buscador a la vista y cada mensaje es una tarjeta con sus botones", async ({ page, go, press, isMobile }) => {
    await go("/admin/visitas");
    await poner(page, "acl_local_messages", [
      { id: "tarjeta-qa", name: "Mensaje Tarjeta QA", email: "tarjeta.qa@example.com", phone: "8715550199", message: "¿Sigue disponible la casa?", status: "nuevo", channel: "formulario", created_at: new Date().toISOString() },
    ]);
    await go("/admin/mensajes");
    await expect(page.locator("#message-search")).toBeVisible();
    const fila = page.locator("tbody tr.admin-row", { hasText: "Mensaje Tarjeta QA" });
    await expect(fila).toBeVisible();
    await dentroDeLaPantalla(page, fila.getByRole("link", { name: "WhatsApp" }));
    if (!isMobile) {
      await expect(page.locator("#message-status-filter")).toBeVisible();
      return;
    }
    await expect(page.locator("#message-status-filter")).toBeHidden();
    await abrirFiltros(page, press);
    await expect(page.locator("#message-status-filter")).toBeVisible();
    const caja = await fila.boundingBox();
    expect(caja.width).toBeGreaterThan(page.viewportSize().width * 0.85);
    await sinDesborde(page);
  });

  test("Gastos: el correo va junto a «Enviar por correo», sin rubros el botón principal es «Cargar rubros base» y nada se sale", async ({ page, go, press }) => {
    await go("/admin/gastos");
    const correo = page.locator(".expenses-actions__email");
    await expect(correo.getByLabel("Correo del cliente")).toBeVisible();
    await expect(correo.getByRole("button", { name: "Enviar por correo" })).toBeVisible();
    await dentroDeLaPantalla(page, correo.getByRole("button", { name: "Enviar por correo" }));

    const copiar = page.getByRole("button", { name: "Copiar para WhatsApp" });
    const base = page.getByRole("button", { name: /^Cargar rubros base/ });
    if (await copiar.isDisabled()) {
      await expect(base).toHaveClass(/btn-primary/);
      await expect(copiar).not.toHaveClass(/btn-primary/);
      await press(base); // la confirmación se acepta sola en las pruebas (fixtures.js)
    }
    await expect(copiar).toBeEnabled();
    await expect(copiar).toHaveClass(/btn-primary/);
    // 1069: las tarifas (agregar, editar, eliminar y cargar la base) van en su pestaña, aparte de «Calcular».
    await expect(base).toBeHidden();
    await expect(page.locator(".admin-table--expenses").getByRole("button", { name: "Eliminar" })).toHaveCount(0);
    await press(page.getByRole("tab", { name: "Tarifas" }));
    await expect(base).not.toHaveClass(/btn-primary/);
    await dentroDeLaPantalla(page, page.locator(".admin-table--expenses tbody tr.admin-row").first().getByRole("button", { name: "Eliminar" }));
    await sinDesborde(page);
  });
});

const leer = (page, clave) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || "[]"), clave);
const ahora = () => new Date().toISOString();

test.describe("Panel del asesor más amigable (cuarta tanda)", () => {
  test.beforeEach(async ({ seedAdminSession }) => {
    await seedAdminSession();
  });

  test("Nueva cita: los atajos van junto a la fecha y la hora, y el título se llena solo hasta que se escribe uno", async ({ page, go, press }) => {
    test.setTimeout(60_000);
    await go("/admin/agenda/nueva");
    await page.selectOption("#cita-advisor", { index: 1 });
    // Los atajos quedan entre la hora y la propiedad (antes, debajo de «Repetir»).
    const hora = await page.locator("#cita-hora").boundingBox();
    const atajos = await page.getByRole("group", { name: "Fecha y hora rápidas" }).boundingBox();
    const repetir = await page.locator("#cita-repeat").boundingBox();
    expect(atajos.y).toBeGreaterThan(hora.y);
    expect(atajos.y).toBeLessThan(repetir.y);

    const titulo = page.locator("#cita-titulo");
    await expect(titulo).toHaveValue("");
    await elegirEnBuscador(page, press, "#cita-propiedad", "1001");
    await expect(titulo).toHaveValue("Visita: Casa en Residencial Senderos");
    await page.fill("#cita-contact-name", "Ana Prueba QA");
    await expect(titulo).toHaveValue("Visita: Casa en Residencial Senderos · Ana Prueba QA");
    await page.selectOption("#cita-kind", "firma");
    await expect(titulo).toHaveValue("Firma: Casa en Residencial Senderos · Ana Prueba QA");

    // Uno escrito a mano ya no se toca; si se borra, vuelve a llenarse solo.
    await titulo.fill("Firma con notario QA");
    await page.selectOption("#cita-kind", "visita");
    await expect(titulo).toHaveValue("Firma con notario QA");
    await titulo.fill("");
    await titulo.blur();
    await expect(titulo).toHaveValue("Visita: Casa en Residencial Senderos · Ana Prueba QA");

    await press(page.getByRole("button", { name: "Mañana", exact: true }));
    await press(page.getByRole("button", { name: "10:00", exact: true }));
    await expect(page.locator("#cita-fecha")).toHaveValue(isoDate(1));
    await press(page.locator("main form button[type=submit]").last());
    await page.waitForURL(/\/admin\/agenda\/(?!nueva)[^/]+$/);
    const cita = (await leer(page, "acl_local_agenda_citas")).find((c) => c.contact_name === "Ana Prueba QA");
    expect(cita).toMatchObject({ titulo: "Visita: Casa en Residencial Senderos · Ana Prueba QA", property_id: "prop-1", fecha: isoDate(1), hora: "10:00" });
  });

  test("Nueva cita: el cliente registrado se busca por nombre o teléfono", async ({ page, go, press }) => {
    await go("/admin/visitas");
    await poner(page, "acl_local_clients", [
      { id: "cli-qa", name: "Rosa Cliente QA", type: "comprador", email: "rosa@example.com", phone: "871 555 1234", notes: null, active: true, financiamiento: null, created_at: ahora(), updated_at: ahora() },
    ]);
    await go("/admin/agenda/nueva");
    await elegirEnBuscador(page, press, "#cita-cliente", "5551234", "Clientes");
    await expect(page.locator("#cita-cliente")).toHaveValue("Rosa Cliente QA");
    await expect(page.locator("#cita-contact-name")).toHaveCount(0); // con cliente, sus datos salen de él
    await expect(page.locator("#cita-titulo")).toHaveValue("Visita: Rosa Cliente QA");
    // Escribir encima lo suelta y vuelven los datos de contacto.
    await page.fill("#cita-cliente", "nadie así");
    await expect(page.getByRole("listbox", { name: "Clientes" })).toContainText("Ningún cliente coincide");
    await expect(page.locator("#cita-contact-name")).toBeVisible();
  });

  test("Nuevo prospecto: arriba lo mínimo, el perfil de compra plegado y atajos para el seguimiento", async ({ page, go, press }) => {
    await go("/admin/prospectos/nuevo");
    const mas = page.locator("details.prospect-form__more");
    await expect(mas).toHaveJSProperty("open", false);
    await expect(page.locator("#pr-credit")).toBeHidden();
    await expect(page.locator("#pr-followup")).toBeVisible();

    const seguimiento = page.locator("#pr-followup");
    await press(page.getByRole("button", { name: "En 3 días", exact: true }));
    await expect(seguimiento).toHaveValue(isoDate(3));
    await press(page.getByRole("button", { name: "En 3 días", exact: true })); // otro toque lo quita
    await expect(seguimiento).toHaveValue("");
    await press(page.getByRole("button", { name: "Mañana", exact: true }));
    await expect(seguimiento).toHaveValue(isoDate(1));

    // Un error en lo plegado lo abre para verlo.
    await press(mas.locator(":scope > summary"));
    await page.fill("#pr-want-min-price", "2000000");
    await page.fill("#pr-want-max-price", "1000000");
    await press(mas.locator(":scope > summary"));
    await expect(mas.locator(":scope > summary")).toContainText("2 datos");
    await page.fill("#pr-name", "Prospecto Rápido QA");
    await page.fill("#pr-phone", "8710009988");
    await elegirEnBuscador(page, press, "#pr-property", "1002");
    await press(page.getByRole("button", { name: "Guardar" }));
    await expect(mas).toHaveJSProperty("open", true);
    await expect(page.locator("#pr-want-max-price").locator("xpath=..").locator(".form-error")).toBeVisible();

    await page.fill("#pr-want-max-price", "");
    await press(page.getByRole("button", { name: "Guardar" }));
    await expect(page).toHaveURL(/\/admin\/prospectos\/[^/]+$/);
    const [guardado] = (await leer(page, "acl_local_prospectos")).filter((p) => p.name === "Prospecto Rápido QA");
    expect(guardado).toMatchObject({ next_followup_at: isoDate(1), property_id: "prop-2" });
  });

  test("Ficha de prospecto: en el teléfono Llamar, WhatsApp y Registrar contacto quedan fijos abajo, sobre las pestañas", async ({ page, go, press, isMobile }) => {
    await go("/admin/visitas");
    await poner(page, "acl_local_prospectos", [
      { id: "barra-qa", name: "Barra QA", stage: "contactado", advisor_id: "advisor-1", phone: "8710000004", next_followup_at: isoDate(2), created_at: ahora() },
    ]);
    await go("/admin/prospectos/barra-qa");
    const barra = page.getByRole("group", { name: "Acciones principales" });
    for (const nombre of ["Llamar", "WhatsApp"]) await expect(barra.getByRole("link", { name: nombre })).toBeVisible();
    const registrar = barra.getByRole("button", { name: "Registrar contacto" });
    if (isMobile) {
      // Bajando hasta el final, la barra sigue a la vista justo encima de las pestañas.
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      const caja = await registrar.boundingBox();
      const pestanas = await page.locator(".admin-tabbar").boundingBox();
      expect(caja.y + caja.height).toBeLessThanOrEqual(pestanas.y + 1);
      expect(caja.y).toBeGreaterThan(pestanas.y - 90);
      await sinDesborde(page);
    }
    await press(registrar);
    const formulario = page.getByRole("form", { name: "Registrar contacto" });
    await expect(formulario).toBeVisible();
    await expect(formulario.getByText("¿Cuándo das el siguiente seguimiento?")).toBeVisible();
    await expect(formulario.getByRole("group", { name: "Resultado rápido" })).toBeInViewport();
  });

  test("Mi día: Llamar y Registrar contacto a la vista, lo demás en «Más», y tocar la tarjeta abre la ficha", async ({ page, go, press, hasTouch }) => {
    await go("/admin/visitas");
    await poner(page, "acl_local_agenda_citas", []);
    await poner(page, "acl_local_prospectos", [
      { id: "tarjeta-qa", name: "Tarjeta QA", stage: "contactado", advisor_id: "advisor-1", phone: "8710000005", email: "tarjeta@example.com", next_followup_at: isoDate(0), last_contact_at: ahora(), created_at: ahora() },
    ]);
    await go("/admin/mi-dia");
    const tarjeta = page.locator(".my-day__item", { hasText: "Tarjeta QA" });
    const llamar = tarjeta.getByRole("link", { name: "Llamar" });
    await expect(llamar).toBeVisible();
    await expect(tarjeta.getByRole("button", { name: "Registrar contacto" })).toBeVisible();
    await expect(tarjeta.getByRole("link", { name: "Agendar", exact: true })).toBeHidden();
    await expect(tarjeta.getByRole("link", { name: "Abrir", exact: true })).toHaveCount(0);
    // Los tres caben en un renglón, también en el teléfono.
    const mas = tarjeta.locator("details.row-more > summary");
    expect(Math.abs((await mas.boundingBox()).y - (await llamar.boundingBox()).y)).toBeLessThanOrEqual(2);
    await abrirMas(tarjeta, press);
    await expect(tarjeta.getByRole("link", { name: "Agendar", exact: true })).toBeVisible();
    await expect(tarjeta.getByRole("combobox", { name: "Mensaje rápido" })).toBeVisible();

    // Un toque fuera de los botones (la esquina de arriba a la derecha) abre la ficha.
    const caja = await tarjeta.boundingBox();
    const punto = { x: caja.width - 8, y: 8 };
    await (hasTouch ? tarjeta.tap({ position: punto }) : tarjeta.click({ position: punto }));
    await page.waitForURL("**/admin/prospectos/tarjeta-qa");
    await expect(page.locator(".prospect-profile h1")).toHaveText("Tarjeta QA");
  });
});
