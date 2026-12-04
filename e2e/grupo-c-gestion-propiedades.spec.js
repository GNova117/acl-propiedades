import { test, expect, llenarDatosObligatoriosCliente } from "./fixtures.js";

// Grupo C, tanda 2 (migración 0134): destacar a mano, papelera, archivo, propietario ligado y preguntas propias.

const abrirMas = (fila, press) => press(fila.locator("details.row-more summary"));
const filaDe = (page, texto) => page.locator(".admin-table tbody tr.admin-row", { hasText: texto });

test.describe("Grupo C · gestión de propiedades", () => {
  test("«Eliminar» manda a la papelera, se puede restaurar y desaparece del sitio mientras tanto", async ({ page, seedAdminSession, go, press }) => {
    await seedAdminSession();
    await go("/admin/propiedades");
    const fila = page.locator(".admin-table tbody tr.admin-row").first();
    const titulo = (await fila.locator(".cell-title").innerText()).split("\n")[0].trim();
    const total = await page.locator(".admin-table tbody tr.admin-row").count();
    await abrirMas(fila, press);
    await press(fila.getByRole("button", { name: "Mover a la papelera" }));
    await expect(page.locator(".admin-table tbody tr.admin-row")).toHaveCount(total - 1);

    await go("/admin/propiedades/papelera");
    const enPapelera = filaDe(page, titulo);
    await expect(enPapelera).toHaveCount(1);
    await expect(enPapelera).toContainText("hoy");
    // El sitio público no la ofrece.
    await go("/propiedades");
    await expect(page.getByRole("link", { name: titulo, exact: true })).toHaveCount(0);

    await go("/admin/propiedades/papelera");
    await press(filaDe(page, titulo).getByRole("button", { name: "Restaurar" }));
    await expect(page.getByTestId("trash-empty")).toBeVisible();
    // Vuelve al listado (inactiva: quien la restaura decide cuándo publicarla).
    await go("/admin/propiedades");
    await expect(page.locator(".admin-table tbody tr.admin-row")).toHaveCount(total);
    const guardada = await page.evaluate((t) => JSON.parse(localStorage.getItem("acl_local_properties") || "[]").find((p) => p.title === t), titulo);
    expect(guardada).toMatchObject({ active: false, deleted_at: null });
  });

  test("eliminar para siempre pide confirmación y se hace desde la papelera", async ({ page, seedAdminSession, go, press }) => {
    await seedAdminSession();
    await go("/admin/propiedades");
    const fila = page.locator(".admin-table tbody tr.admin-row").first();
    const titulo = (await fila.locator(".cell-title").innerText()).split("\n")[0].trim();
    await abrirMas(fila, press);
    await press(fila.getByRole("button", { name: "Mover a la papelera" }));
    await go("/admin/propiedades/papelera");
    await press(filaDe(page, titulo).getByRole("button", { name: "Eliminar para siempre" }));
    await expect(page.getByTestId("trash-empty")).toBeVisible();
    const sigue = await page.evaluate((t) => JSON.parse(localStorage.getItem("acl_local_properties") || "[]").some((p) => p.title === t), titulo);
    expect(sigue).toBe(false);
  });

  test("archivar y destacar desde «Más»: la archivada sale en Papelera y archivo; la destacada sale primero en el inicio", async ({ page, seedAdminSession, go, press }) => {
    await seedAdminSession();
    await go("/admin/propiedades");
    // Destacar: una disponible y activa que NO sea la primera del inicio.
    const candidata = page.locator(".admin-table tbody tr.admin-row", { hasText: "Disponible" }).last();
    const titulo = (await candidata.locator(".cell-title").innerText()).split("\n")[0].trim();
    await abrirMas(candidata, press);
    await press(candidata.getByRole("button", { name: "Destacar en el inicio" }));
    await expect(filaDe(page, titulo)).toContainText("Destacada");
    await go("/");
    const primera = page.locator(".property-card .property-card__title").first();
    await expect(primera).toHaveText(titulo);

    // Archivar otra.
    await go("/admin/propiedades");
    const otra = page.locator(".admin-table tbody tr.admin-row").first();
    const otraTitulo = (await otra.locator(".cell-title").innerText()).split("\n")[0].trim();
    await abrirMas(otra, press);
    await press(otra.getByRole("button", { name: "Archivar", exact: true }));
    await expect(filaDe(page, otraTitulo)).toContainText("Archivada");
    await go("/admin/propiedades/papelera");
    await expect(page.locator("#archive-heading")).toBeVisible();
    await expect(page.locator("table").last()).toContainText(otraTitulo);
    await press(page.locator("table").last().getByRole("button", { name: "Restaurar" }).first());
    await expect(page.getByTestId("archive-empty")).toBeVisible();
  });

  test("regla de archivo automático: parte apagada, valida los días y avisa cuántas archivaría", async ({ page, seedAdminSession, go, press }) => {
    await seedAdminSession();
    await go("/admin/propiedades/papelera");
    await expect(page.locator("#archive-enabled")).not.toBeChecked();
    await expect(page.locator("#archive-days")).toHaveValue("180");
    await page.fill("#archive-days", "5");
    await expect(page.locator("#rule-heading ~ form .form-error")).toContainText("Entre 30 y 3650");
    await expect(page.getByRole("button", { name: "Guardar" })).toBeDisabled();
    await page.fill("#archive-days", "30");
    await expect(page.getByTestId("archive-due")).toContainText(/Hoy se archivarían \d+/);
    await page.check("#archive-enabled");
    await press(page.getByRole("button", { name: "Guardar" }));
    const regla = await page.evaluate(() => JSON.parse(localStorage.getItem("acl_local_archive_rule") || "null"));
    expect(regla).toEqual({ enabled: true, days: 30 });
  });

  test("preguntas propias: se capturan en el panel y salen en la ficha después de las automáticas", async ({ page, seedAdminSession, go, press }) => {
    await seedAdminSession();
    await go("/admin/propiedades/prop-1");
    await press(page.getByRole("button", { name: "Siguiente", exact: true }));
    await press(page.getByRole("button", { name: "Siguiente", exact: true }));
    await press(page.getByRole("button", { name: "Siguiente", exact: true }));
    const editor = page.getByTestId("property-faqs-editor");
    await press(editor.getByRole("button", { name: "Agregar una pregunta" }));
    await editor.getByLabel("Pregunta 1").fill("¿Se acepta crédito Infonavit?");
    await editor.getByLabel("Respuesta 1").fill("Sí, se acepta Infonavit y contado.");
    await press(editor.getByRole("button", { name: "Agregar una pregunta" }));
    await editor.getByLabel("Pregunta 2").fill("Pregunta sin respuesta");
    await press(page.locator("form.admin-form button[type=submit]").last());
    await page.waitForURL((u) => u.pathname === "/admin/propiedades");
    const guardada = await page.evaluate(() => JSON.parse(localStorage.getItem("acl_local_properties") || "[]").find((p) => p.id === "prop-1"));
    expect(guardada.faqs).toEqual([{ q: "¿Se acepta crédito Infonavit?", a: "Sí, se acepta Infonavit y contado." }]); // la incompleta no se guarda

    await go("/propiedades/prop-1");
    await expect(page.getByText("¿Se acepta crédito Infonavit?")).toBeVisible();
    await expect(page.getByText("Pregunta sin respuesta")).toHaveCount(0);
    const jsonLd = await page.evaluate(() => [...document.querySelectorAll('script[type="application/ld+json"]')].map((s) => s.textContent).join("\n"));
    expect(jsonLd).toContain("¿Se acepta crédito Infonavit?");
  });

  test("propietario ligado: se elige en el formulario y «Avisar al dueño» va a su nombre y a su WhatsApp", async ({ page, seedAdminSession, go, press }) => {
    await seedAdminSession();
    // Un cliente vendedor con teléfono (en el modo demo los clientes viven en localStorage).
    await go("/admin/clientes/nuevo");
    await page.fill("#c-name", "Dueño QA Gestión");
    await page.selectOption("#c-type", "vendedor");
    await llenarDatosObligatoriosCliente(page, "vendedor"); // datos obligatorios del vendedor
    await page.fill("#c-phone", "871 555 0101"); // el teléfono no es obligatorio para el vendedor, pero este caso lo necesita
    await press(page.locator("form button[type=submit]").last());
    await page.waitForURL((u) => u.pathname === "/admin/clientes");

    await go("/admin/propiedades/prop-1");
    for (let i = 0; i < 3; i += 1) await press(page.getByRole("button", { name: "Siguiente", exact: true }));
    await page.selectOption("#p-owner", { label: "Dueño QA Gestión" });
    await press(page.locator("form.admin-form button[type=submit]").last());
    await page.waitForURL((u) => u.pathname === "/admin/propiedades");

    // Quedó ligado: una fila en la tabla de propietarios del modo demo.
    const ligas = await page.evaluate(() => JSON.parse(localStorage.getItem("acl_local_property_owners") || "[]"));
    expect(ligas).toHaveLength(1);
    expect(ligas[0].property_id).toBe("prop-1");

    const titulo = await page.evaluate(() => JSON.parse(localStorage.getItem("acl_local_properties") || "[]").find((p) => p.id === "prop-1").title);
    const fila = page.locator(".admin-table tbody tr.admin-row", { hasText: titulo }).first();
    await abrirMas(fila, press);
    await press(fila.getByRole("button", { name: "Avisar al dueño" }));
    const modal = page.getByRole("dialog", { name: /dueño/i });
    await expect(modal.getByTestId("owner-message-to")).toContainText("Dueño QA Gestión");
    await expect(modal.getByRole("link", { name: /WhatsApp/ })).toHaveAttribute("href", /wa\.me\/528715550101/);
  });
});
