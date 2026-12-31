import { test, expect, llenarDatosBasicosCliente, llenarExpediente, siguientePaso } from "./fixtures.js";

// El formulario de cliente va por pasos, como el de propiedades: datos básicos, datos personales, domicilio y, según el tipo y
// el financiamiento, NSS, contraseña del portal, empresa, referencias, venta y seguimiento. «Siguiente» no avanza con el paso
// incompleto (ni las pestañas de más adelante se abren), y «Guardar» revisa todo y lleva al primer paso con algo pendiente.
// Lo que se exige sale de requiredClientKeys (clientExpedienteFields.js): siempre los básicos, los personales, el domicilio y las
// 2 referencias; al comprador además el teléfono de su empresa (y con crédito la empresa); con INFONAVIT, comprador o vendedor,
// el NSS y la contraseña (y el registro patronal del comprador o el número de crédito del vendedor).

test.beforeEach(async ({ seedAdminSession }) => {
  await seedAdminSession();
});

const resumenDelPaso = (page) => page.locator(".form-steps__summary strong");

test("un formulario vacío no avanza ni guarda: señala lo que falta y lleva el foco al primero", async ({ page, go, press }) => {
  await go("/admin/clientes/nuevo");
  await expect(resumenDelPaso(page)).toHaveText(/^Paso 1 de \d+$/);
  await expect(page.getByRole("button", { name: /Datos personales/ })).toBeDisabled(); // pestañas de más adelante cerradas

  await siguientePaso(page);
  await expect(resumenDelPaso(page)).toHaveText(/^Paso 1 de/);
  for (const clave of ["name", "phone", "email", "financiamiento"]) {
    await expect(page.locator(`#c-${clave}-error`), clave).toHaveText("Este campo es obligatorio");
  }
  await expect(page.locator("#c-name")).toBeFocused();

  await press(page.getByRole("button", { name: "Guardar", exact: true }));
  await expect(page).toHaveURL(/\/admin\/clientes\/nuevo$/);
  for (const clave of ["dh_apellido_paterno", "dh_nombres", "fecha_nacimiento", "curp", "dh_calle_numero", "dh_codigo_postal"]) {
    await expect(page.locator(`#c-${clave}-error`), clave).toHaveText("Este campo es obligatorio");
  }
  await expect(page.locator('label[for="c-curp"]')).toContainText("*");
  await expect(page.locator('label[for="c-dh_apellido_materno"]')).toContainText("(opcional)");
});

test("contado: además de los 3 primeros pasos se piden el teléfono de la empresa y las referencias; un dato con solo espacios no cuenta y Guardar lleva a su paso", async ({ page, go, press }) => {
  await go("/admin/clientes/nuevo");
  await llenarDatosBasicosCliente(page, { nombre: "Cliente contado QA", financiamiento: "contado" });
  await expect(page.locator(".form-steps__summary")).toContainText("Número de seguro social");
  await expect(page.locator('label[for="c-nss"]')).toContainText("(opcional)");

  await press(page.getByRole("button", { name: /Datos personales/ }));
  await page.fill("#c-rfc", "   ");
  await expect(page.getByRole("button", { name: /Domicilio/ })).toBeDisabled(); // con un paso incompleto se cierran los de después
  await press(page.getByRole("button", { name: /Datos básicos/ }));
  await press(page.getByRole("button", { name: "Guardar", exact: true }));
  await expect(page.locator("#c-rfc-error")).toBeVisible();
  await expect(page.locator("#c-rfc")).toBeFocused();

  // Con eso corregido, aún faltan el teléfono de la empresa (sin pedir su razón social) y las 2 referencias.
  await page.fill("#c-rfc", "XAXX010101000");
  await press(page.getByRole("button", { name: "Guardar", exact: true }));
  await expect(page).toHaveURL(/\/admin\/clientes\/nuevo$/);
  await expect(page.locator("#c-tel_empresa-error")).toHaveText("Este campo es obligatorio");
  await expect(page.locator("#c-tel_empresa")).toBeFocused();
  await expect(page.locator('label[for="c-razon_social_nombre"]')).toContainText("(opcional)");
  await page.fill("#c-tel_empresa", "8717771234");
  await siguientePaso(page);
  await press(page.getByRole("button", { name: "Guardar", exact: true }));
  await expect(page).toHaveURL(/\/admin\/clientes\/nuevo$/);
  for (const clave of ["referencia1_nombre", "referencia1_telefono", "referencia2_nombre", "referencia2_telefono"]) {
    await expect(page.locator(`#c-${clave}-error`), clave).toHaveText("Este campo es obligatorio");
  }
  for (const n of [1, 2]) {
    await page.fill(`#c-referencia${n}_nombre`, `Referencia ${n} QA`);
    await page.fill(`#c-referencia${n}_telefono`, `871555020${n}`);
    await page.fill(`#c-referencia${n}_direccion`, `Calle Referencia ${n}`);
  }
  await press(page.getByRole("button", { name: "Guardar", exact: true }));
  await expect(page).toHaveURL(/\/admin\/clientes$/);
});

test("comprador con INFONAVIT: NSS y contraseña en pasos aparte, razón social con tipo, registro patronal y teléfono de la empresa validados", async ({ page, go, press }) => {
  await go("/admin/clientes/nuevo");
  await llenarDatosBasicosCliente(page, { nombre: "Manuel Alejandro Chacon Orta", financiamiento: "infonavit" });

  // NSS: obligatorio y de 11 dígitos; no deja pasar sin él.
  await siguientePaso(page);
  await expect(page.locator("#c-nss-error")).toHaveText("Este campo es obligatorio");
  await expect(page.locator("#c-nss")).toBeFocused();
  await page.fill("#c-nss", "123");
  await siguientePaso(page);
  await expect(page.locator("#c-nss-error")).toHaveText("El NSS tiene 11 dígitos.");
  await page.fill("#c-nss", "1234567890 1");
  await siguientePaso(page);

  // Contraseña: en su propio paso, sin que el navegador la trate como inicio de sesión (no ofrece las contraseñas de ACL).
  const clave = page.locator("#c-contrasena_portal");
  await expect(clave).toBeVisible();
  await expect(clave).toHaveAttribute("type", "text");
  await expect(clave).toHaveAttribute("autocomplete", "off");
  await expect(page.locator("#c-nss")).toBeHidden();
  await page.fill("#c-contrasena_portal", "   ");
  await siguientePaso(page);
  await expect(page.locator("#c-contrasena_portal-error")).toHaveText("Este campo es obligatorio");
  await page.fill("#c-contrasena_portal", "Clave-QA-1");
  await press(page.getByRole("button", { name: "Mostrar contraseña" }));
  await expect(clave).toHaveValue("Clave-QA-1");
  await expect(page.getByRole("button", { name: "Ocultar contraseña" })).toBeVisible();
  await siguientePaso(page);

  // Empresa: el registro patronal no es el RFC; el teléfono de la empresa es un teléfono.
  await page.fill("#c-razon_social_nombre", "Automotriz Elfer");
  await page.fill("#c-razon_social_tipo", "S.A. de C.V.");
  await page.fill("#c-registro_patronal", "AEL820331SD7");
  await page.fill("#c-tel_empresa", "2323");
  await siguientePaso(page);
  await expect(page.locator("#c-registro_patronal-error")).toHaveText("Revisa el registro patronal: no tiene el formato correcto.");
  await expect(page.locator("#c-registro_patronal-hint")).toContainText("No es el RFC de la empresa");
  await expect(page.locator("#c-tel_empresa-error")).toHaveText("Escribe un teléfono de 10 dígitos (con lada).");
  await page.fill("#c-registro_patronal", "A4081503104");
  await page.fill("#c-tel_empresa", "871 777 1234");
  await siguientePaso(page);

  // Referencias: obligatorias con crédito; Guardar no deja pasar sin ellas.
  await press(page.getByRole("button", { name: "Guardar", exact: true }));
  await expect(page).toHaveURL(/\/admin\/clientes\/nuevo$/);
  await expect(page.locator("#c-referencia1_nombre-error")).toHaveText("Este campo es obligatorio");
  for (const n of [1, 2]) {
    await page.fill(`#c-referencia${n}_nombre`, `Referencia ${n} QA`);
    await page.fill(`#c-referencia${n}_telefono`, `871555020${n}`);
    await page.fill(`#c-referencia${n}_direccion`, `Calle Referencia ${n}`);
  }
  await press(page.getByRole("button", { name: "Guardar", exact: true }));
  await expect(page).toHaveURL(/\/admin\/clientes$/);

  const guardado = await page.evaluate(() => JSON.parse(localStorage.getItem("acl_local_clients") || "[]").find((c) => c.name === "Manuel Alejandro Chacon Orta"));
  expect(guardado).toMatchObject({
    razon_social: "Automotriz Elfer, S.A. de C.V.",
    registro_patronal: "A4081503104",
    tel_empresa: "871 777 1234",
    nss: "12345678901",
    dh_calle_numero: "CALLE QA 123",
    domicilio: "CALLE QA 123, CENTRO, TORREÓN, COAHUILA, C.P. 27000",
  });

  // Al volver a abrirlo los datos del expediente siguen ahí y la contraseña se ve con el 👁 (no viene con la ficha).
  await go(`/admin/clientes/${guardado.id}`);
  await press(page.getByRole("button", { name: /Datos personales/ }));
  await expect(page.locator("#c-dh_apellido_paterno")).toHaveValue("PRUEBA");
  await expect(page.locator("#c-curp")).toHaveValue("XEXX010101HNEXXXA4");
  await press(page.getByRole("button", { name: /Contraseña del portal/ }));
  await expect(clave).toHaveValue("");
  await expect(clave).toHaveAttribute("placeholder", "Hay una contraseña guardada (oculta)");
  await press(page.getByRole("button", { name: "Mostrar contraseña" }));
  await expect(clave).toHaveValue("Clave-QA-1");
  await press(page.getByRole("button", { name: /Empresa donde trabaja/ }));
  await expect(page.locator("#c-razon_social_nombre")).toHaveValue("Automotriz Elfer");
  await expect(page.locator("#c-razon_social_tipo")).toHaveValue("S.A. de C.V.");
});

test("con otro crédito (no INFONAVIT) también se piden la empresa y las referencias, sin NSS ni contraseña", async ({ page, go }) => {
  await go("/admin/clientes/nuevo");
  await llenarDatosBasicosCliente(page, { nombre: "Cliente Bancario QA", financiamiento: "bancario" });
  await expect(page.locator('label[for="c-nss"]')).toContainText("(opcional)");
  await siguientePaso(page);
  await expect(page.locator('label[for="c-contrasena_portal"]')).toContainText("(opcional)");
  await siguientePaso(page);
  await expect(page.locator('label[for="c-razon_social_nombre"]')).toContainText("*");
  await expect(page.locator('label[for="c-registro_patronal"]')).toContainText("(opcional)");
  await siguientePaso(page);
  await expect(page.locator("#c-razon_social_nombre-error")).toHaveText("Este campo es obligatorio");
  await expect(page.locator("#c-tel_empresa-error")).toHaveText("Este campo es obligatorio");
});

test("vendedor de contado: se piden sus 2 referencias, sin NSS, contraseña ni empresa", async ({ page, go, press }) => {
  await go("/admin/clientes/nuevo");
  await llenarDatosBasicosCliente(page, { nombre: "Vendedor Contado QA", tipo: "vendedor", financiamiento: "contado" });
  await expect(page.locator('label[for="c-nss"]')).toContainText("(opcional)");
  await expect(page.getByRole("button", { name: /Empresa donde trabaja/ })).toHaveCount(0);

  await press(page.getByRole("button", { name: "Guardar", exact: true }));
  await expect(page).toHaveURL(/\/admin\/clientes\/nuevo$/);
  await expect(page.locator("#c-referencia1_nombre-error")).toHaveText("Este campo es obligatorio");
  await expect(page.locator("#c-referencia1_nombre")).toBeFocused();

  await press(page.getByRole("button", { name: /Número de seguro social/ })); // llenarExpediente arranca en el paso del NSS
  await llenarExpediente(page, { tipo: "vendedor", financiamiento: "contado" });
  await press(page.getByRole("button", { name: "Guardar", exact: true }));
  await expect(page).toHaveURL(/\/admin\/clientes$/);
});

test("vendedor con INFONAVIT: NSS, contraseña, 2 referencias y número de crédito son obligatorios; no se pide la empresa", async ({ page, go, press }) => {
  await go("/admin/clientes/nuevo");
  await llenarDatosBasicosCliente(page, { nombre: "Vendedor Infonavit QA", tipo: "vendedor", financiamiento: "infonavit" });
  await expect(page.locator('label[for="c-nss"]')).toContainText("*");
  await expect(page.getByRole("button", { name: /Empresa donde trabaja/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Datos de la venta/ })).toBeVisible();

  await press(page.getByRole("button", { name: "Guardar", exact: true }));
  await expect(page).toHaveURL(/\/admin\/clientes\/nuevo$/);
  await expect(page.locator("#c-nss-error")).toBeVisible();
  await expect(page.locator("#c-nss")).toBeFocused();

  await llenarExpediente(page, { tipo: "vendedor", financiamiento: "infonavit" });
  await press(page.getByRole("button", { name: "Guardar", exact: true }));
  await expect(page).toHaveURL(/\/admin\/clientes$/);

  const guardado = await page.evaluate(() => JSON.parse(localStorage.getItem("acl_local_clients") || "[]").find((c) => c.name === "Vendedor Infonavit QA"));
  expect(guardado).toMatchObject({ nss: "12345678901", numero_credito: "1234567890", referencia1_nombre: "Referencia 1 QA", referencia2_telefono: "8715550202" });
});
