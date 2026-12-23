import { test as base, expect } from "@playwright/test";

export { expect };

export const ADMIN = { email: "admin@aclpropiedades.com", password: "Admin123!" };

// «Failed to load resource» es ruido de red (recursos externos bloqueados a
// propósito, /api/* simulado como no disponible): no es un fallo de la app.
const RESOURCE_NOISE = /Failed to load resource/;

// `test` de Playwright con lo común a todas las pruebas:
//  - sin red externa (Unsplash, mapas, fuentes, GA): rápido y sin depender de internet;
//  - /api/* responde 404, que es lo que ve el sitio en modo demo (no hay funciones de servidor);
//  - cualquier error de página/consola o respuesta ≥400 propia hace fallar la prueba;
//  - los confirm() de borrado se aceptan.
export const test = base.extend({
  page: async ({ page, baseURL }, use) => {
    const origin = new URL(baseURL).origin;
    const problems = [];

    await page.route(
      (url) => url.origin !== origin,
      (route) => route.abort(),
    );
    await page.route(
      (url) => url.origin === origin && url.pathname.startsWith("/api/"),
      (route) => route.fulfill({ status: 404, contentType: "application/json", body: JSON.stringify({ error: "no disponible en e2e" }) }),
    );

    page.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`));
    page.on("console", (m) => {
      if (m.type() === "error" && !RESOURCE_NOISE.test(m.text())) problems.push(`console: ${m.text().slice(0, 200)}`);
    });
    page.on("response", (r) => {
      const u = new URL(r.url());
      if (u.origin === origin && !u.pathname.startsWith("/api/") && r.status() >= 400) problems.push(`HTTP ${r.status()} ${u.pathname}`);
    });
    page.on("dialog", (d) => d.accept());
    // Las confirmaciones del sitio ya no son ventanas del navegador sino un modal propio (lib/toast.js): esto las acepta
    // solas, como antes aceptaba las nativas. Una prueba que quiera ver el modal lo apaga con
    // `page.evaluate(() => { window.__ACL_AUTO_CONFIRM__ = false; })`.
    await page.addInitScript(() => {
      window.__ACL_AUTO_CONFIRM__ = true;
    });

    await use(page);

    expect.soft(problems, "errores de página o consola durante la prueba").toEqual([]);
  },

  // Ir a una ruta y esperar a que la SPA termine de cargar sus datos.
  go: async ({ page }, use) => {
    await use(async (path) => {
      await page.goto(path, { waitUntil: "domcontentloaded" });
      await page.waitForLoadState("networkidle", { timeout: 5000 }).catch(() => {});
    });
  },

  // Tocar en móvil, hacer clic en escritorio: así las pruebas móviles usan eventos táctiles reales.
  press: async ({ hasTouch }, use) => {
    await use((locator) => (hasTouch ? locator.tap() : locator.click()));
  },

  // En teléfono el tema y el idioma viven dentro del menú del sitio (burger): lo abre si hace falta; en pantalla grande no hace nada.
  abrirMenuSitio: async ({ page, hasTouch }, use) => {
    await use(async () => {
      const burger = page.locator(".site-header__burger");
      if (!(await burger.isVisible())) return;
      if ((await burger.getAttribute("aria-expanded")) === "true") return;
      await (hasTouch ? burger.tap() : burger.click());
      await page.locator(".site-nav--open").waitFor({ state: "visible" });
    });
  },

  // Entrar al panel por el formulario de login (modo demo).
  loginAdmin: async ({ page, go, press }, use) => {
    await use(async () => {
      await go("/admin/login");
      await expect(page.locator(".admin-login__demo"), "la app debe estar en modo demo").toBeVisible();
      await page.fill("#admin-email", ADMIN.email);
      await page.fill("#admin-password", ADMIN.password);
      await press(page.locator("button[type=submit]"));
      await page.waitForURL("**/admin");
      await expect(page.locator(".admin-layout__content h1").first()).toBeVisible();
    });
  },

  // Atajo para pruebas que no son del login: deja la sesión demo ya iniciada.
  seedAdminSession: async ({ page }, use) => {
    await use(() =>
      page.addInitScript((email) => localStorage.setItem("acl_local_session", JSON.stringify({ user: { email } })), ADMIN.email),
    );
  },
});

// Fecha ISO (YYYY-MM-DD) a `days` días de hoy; negativo = pasado.
export const isoDate = (days = 0) => new Date(Date.now() + days * 864e5).toISOString().slice(0, 10);

// Formulario de cliente por pasos (/admin/clientes/nuevo y /admin/clientes/:id): «Siguiente» solo avanza si el paso está
// completo y los pasos ocultos no se pueden llenar, así que se captura paso por paso. «Guardar» está en todos los pasos.
export const siguientePaso = (page) => page.getByRole("button", { name: "Siguiente", exact: true }).click();

// Los 3 pasos que todo cliente exige (básicos, datos personales y domicilio); deja el formulario en el paso que sigue (el NSS
// en un comprador, el número de crédito en un vendedor). Con `nombre`/`tipo` los escribe; si no, los deja como estén.
export async function llenarDatosBasicosCliente(page, { nombre, tipo, financiamiento = "contado", telefono = "8715550101" } = {}) {
  if (nombre) await page.fill("#c-name", nombre);
  if (tipo) await page.selectOption("#c-type", tipo);
  await page.fill("#c-phone", telefono);
  await page.fill("#c-email", "cliente.qa@example.com");
  await page.selectOption("#c-financiamiento", financiamiento);
  await siguientePaso(page);
  await page.fill("#c-dh_apellido_paterno", "PRUEBA");
  await page.fill("#c-dh_nombres", "CLIENTE QA");
  await page.fill("#c-fecha_nacimiento", "1990-05-17");
  await page.selectOption("#c-estado_civil", { index: 1 });
  await page.fill("#c-rfc", "XAXX010101000");
  await page.fill("#c-curp", "XEXX010101HNEXXXA4");
  await page.fill("#c-identificacion_oficial", "1234567890123");
  await siguientePaso(page);
  await page.fill("#c-dh_calle_numero", "Calle QA 123");
  await page.fill("#c-dh_colonia", "Centro");
  await page.fill("#c-dh_municipio", "Torreón");
  await page.fill("#c-dh_estado", "Coahuila");
  await page.fill("#c-dh_codigo_postal", "27000");
  await siguientePaso(page);
}

// El resto de lo obligatorio (después de llenarDatosBasicosCliente, con el mismo tipo y financiamiento), paso por paso: NSS y
// contraseña del portal (INFONAVIT), la empresa (el comprador: con crédito su nombre y tipo, con INFONAVIT el registro
// patronal; siempre su teléfono), las 2 referencias y, al vendedor con INFONAVIT, el número de crédito. Deja el formulario en el
// último paso que llenó (o en el que sigue) para guardar con «Guardar».
export async function llenarExpediente(page, { tipo = "comprador", financiamiento = "contado" } = {}) {
  const infonavit = financiamiento === "infonavit";
  const credito = financiamiento !== "contado";
  const comprador = tipo !== "vendedor";
  const vendedor = tipo !== "comprador";
  if (infonavit) await page.fill("#c-nss", "12345678901");
  await siguientePaso(page);
  if (infonavit) await page.fill("#c-contrasena_portal", "Clave-QA-1");
  await siguientePaso(page);
  if (comprador) {
    if (credito) {
      await page.fill("#c-razon_social_nombre", "AUTOMOTRIZ ELFER");
      await page.fill("#c-razon_social_tipo", "S.A. de C.V.");
    }
    if (infonavit) await page.fill("#c-registro_patronal", "A4081503104");
    await page.fill("#c-tel_empresa", "8717771234");
    await siguientePaso(page);
  }
  for (const n of [1, 2]) {
    await page.fill(`#c-referencia${n}_nombre`, `Referencia ${n} QA`);
    await page.fill(`#c-referencia${n}_telefono`, `871555020${n}`);
    await page.fill(`#c-referencia${n}_direccion`, `Calle Referencia ${n}`);
  }
  await siguientePaso(page);
  if (vendedor && infonavit) await page.fill("#c-numero_credito", "1234567890");
}

// Revisión de salud común: la pantalla cargó de verdad y no está rota.
export async function expectHealthyPage(page) {
  await expect(page.locator(".error-boundary"), "la pantalla mostró el aviso de error").toHaveCount(0);
  const info = await page.evaluate(() => ({
    textLength: (document.body.innerText || "").trim().length,
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    emptySrc: document.querySelectorAll('img[src=""]').length,
    brokenOwnImages: [...document.images]
      .filter((i) => i.complete && i.naturalWidth === 0 && i.getBoundingClientRect().width > 0)
      .filter((i) => i.src.startsWith(location.origin) || i.src.startsWith("data:") || i.src.startsWith("blob:"))
      .map((i) => i.src.slice(0, 80)),
  }));
  expect(info.textLength, "pantalla casi vacía").toBeGreaterThan(40);
  expect(info.overflow, "la página se desborda horizontalmente (px)").toBeLessThanOrEqual(1);
  expect(info.emptySrc, "hay <img src=\"\"> (propiedad o asesor sin foto)").toBe(0);
  expect(info.brokenOwnImages, "imágenes propias rotas").toEqual([]);
}

// Abre el «Más» de una tarjeta o fila de lista (prospectos, propiedades, clientes) si estaba cerrado:
// lo menos frecuente —y lo destructivo, como Eliminar— va ahí dentro.
export async function abrirMas(contenedor, press) {
  const mas = contenedor.locator("details.prospect-more, details.row-more");
  if (!(await mas.evaluate((el) => el.open))) {
    // Centrado en pantalla: pegado al borde de abajo, un aviso flotante o la barra de pestañas del teléfono pueden quedar encima y recibir el toque.
    await mas.locator("summary").evaluate((el) => el.scrollIntoView({ block: "center" }));
    await press(mas.locator("summary"));
  }
  await expect(mas).toHaveJSProperty("open", true);
}

// En el teléfono los filtros de una lista van plegados tras «Filtros (N)» (components/AdminFilters.jsx): los abre si hace
// falta. En pantalla ancha el botón no se ve y todos los filtros ya están a la vista, así que no hace nada.
export async function abrirFiltros(page, press) {
  const boton = page.getByRole("button", { name: /^Filtros/ });
  if ((await boton.isVisible()) && (await boton.getAttribute("aria-expanded")) !== "true") await press(boton);
}

// «Registrar visita»: la propiedad se elige en un buscador (components/PropertyCombobox.jsx), ya no en una lista desplegable.
// Con `texto` se escribe primero; se toca la primera coincidencia y el campo queda con «código · título».
export async function elegirPropiedadVisita(page, press, texto = "") {
  await elegirEnBuscador(page, press, "#visit-property", texto);
}

// Cualquier buscador de lista (components/SearchCombobox.jsx: propiedad de la visita o de la cita, cliente de la cita):
// escribe `texto` (si lo hay) y toca la primera opción.
export async function elegirEnBuscador(page, press, selector, texto = "", lista = "Propiedades") {
  const campo = page.locator(selector);
  await press(campo);
  if (texto) await campo.fill(texto);
  const opciones = page.getByRole("listbox", { name: lista });
  await press(opciones.getByRole("option").first());
  await expect(opciones).toHaveCount(0);
  await expect(campo).not.toHaveValue("");
}
