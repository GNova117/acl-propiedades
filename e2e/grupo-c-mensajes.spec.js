import { test, expect, abrirFiltros } from "./fixtures.js";

// Grupo C, tanda 9 (migración 0141): spam y bloqueo (428), mensajes sin atender 2 h o más (429), novedades sin leer (471) y plantillas de
// respuesta editables (473).

const horasAtras = (h) => new Date(Date.now() - h * 3600000).toISOString();
const mensaje = (id, over = {}) => ({ id, name: `Contacto ${id}`, email: `${id}@correo.com`, phone: "", message: `Mensaje ${id}`, status: "nuevo", channel: "formulario", created_at: horasAtras(0.1), ...over });
const sembrar = (page, clave, valor) => page.evaluate(([k, v]) => localStorage.setItem(k, JSON.stringify(v)), [clave, valor]);
const leer = (page, clave) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || "null"), clave);
const abrirMas = async (fila, press) => press(fila.locator("details.row-more summary"));

test.describe("Grupo C · mensajes", () => {
  test("«Spam y bloquear» esconde el mensaje, bloquea al contacto y el siguiente mensaje llega como spam (428)", async ({ page, seedAdminSession, go, press }) => {
    await seedAdminSession();
    await go("/admin");
    await sembrar(page, "acl_local_messages", [mensaje("bot", { email: "Bot@Spam.com", phone: "871 555 0101", message: "Compra seguidores" }), mensaje("ana", { message: "Quiero ver la casa" })]);
    await go("/admin/mensajes");

    const fila = page.locator("tbody tr", { hasText: "Contacto bot" });
    await abrirMas(fila, press);
    await press(fila.getByRole("button", { name: "Spam y bloquear" }));
    await expect(page.locator("tbody tr", { hasText: "Contacto bot" })).toHaveCount(0); // el spam no se ve en la lista normal
    await expect(page.locator("tbody tr", { hasText: "Contacto ana" })).toHaveCount(1);
    await expect(page.getByText(/1 mensaje en spam/)).toBeVisible();

    const bloqueados = await leer(page, "acl_local_blocked_contacts");
    expect(bloqueados.map((b) => `${b.kind}:${b.value}`).sort()).toEqual(["email:bot@spam.com", "phone:8715550101"]);
    await page.locator("[data-testid=blocked-contacts] summary").click();
    await expect(page.locator("[data-testid=blocked-contacts]")).toContainText("bot@spam.com");

    // El filtro «Spam» lo muestra, con su marca.
    await abrirFiltros(page, press);
    await page.selectOption("#message-status-filter", "spam");
    await expect(page.locator("tbody tr", { hasText: "Contacto bot" })).toContainText("Spam");

    // Un mensaje nuevo desde el formulario público, con ese correo en otro formato, llega ya como spam.
    await go("/contacto");
    await page.fill("#contact-name", "Otro nombre");
    await page.fill("#contact-email", "BOT@spam.com");
    await page.fill("#contact-message", "Más publicidad");
    await press(page.locator(".contact-form button[type=submit]"));
    await expect(page.locator(".contact-form")).toContainText(/gracias|enviado|recibimos|pronto/i);
    const guardados = await leer(page, "acl_local_messages");
    expect(guardados.find((m) => m.name === "Otro nombre").status).toBe("spam");
    expect((await leer(page, "acl_local_blocked_contacts")).find((b) => b.kind === "email").hits).toBe(1);
  });

  test("«No es spam» regresa el mensaje a nuevo y desbloquea al contacto (428)", async ({ page, seedAdminSession, go, press }) => {
    await seedAdminSession();
    await go("/admin");
    await sembrar(page, "acl_local_messages", [mensaje("fp", { email: "fp@correo.com", status: "spam" })]);
    await sembrar(page, "acl_local_blocked_contacts", [{ id: "b1", kind: "email", value: "fp@correo.com", hits: 2, created_at: horasAtras(5) }]);
    await go("/admin/mensajes");
    await abrirFiltros(page, press);
    await page.selectOption("#message-status-filter", "spam");
    const fila = page.locator("tbody tr", { hasText: "Contacto fp" });
    await abrirMas(fila, press);
    await press(fila.getByRole("button", { name: "No es spam" }));
    await page.selectOption("#message-status-filter", "nuevo");
    await expect(page.locator("tbody tr", { hasText: "Contacto fp" })).toHaveCount(1);
    expect(await leer(page, "acl_local_blocked_contacts")).toEqual([]);
  });

  test("los mensajes con 2 h o más sin atender se marcan, se filtran y ponen rojo el pendiente de hoy (429)", async ({ page, seedAdminSession, go, press }) => {
    await seedAdminSession();
    await go("/admin");
    await sembrar(page, "acl_local_messages", [
      mensaje("viejo", { created_at: horasAtras(3) }),
      mensaje("reciente", { created_at: horasAtras(0.5) }),
      mensaje("atendido", { created_at: horasAtras(8), status: "atendido" }),
      mensaje("alerta", { created_at: horasAtras(9), channel: "alerta" }),
    ]);
    await go("/admin/mensajes");
    await expect(page.locator("tbody tr", { hasText: "Contacto viejo" }).getByTestId("message-unattended")).toContainText("Sin atender hace 3 h");
    await expect(page.getByTestId("message-unattended")).toHaveCount(1); // ni el reciente, ni el atendido, ni la alerta
    await abrirFiltros(page, press);
    await page.getByLabel(/Sin atender \(\+2 h\)/).check();
    await expect(page.locator("tbody tr", { hasText: "Contacto viejo" })).toHaveCount(1);
    await expect(page.locator("tbody tr", { hasText: "Contacto reciente" })).toHaveCount(0);

    await go("/admin");
    await expect(page.getByText(/1 lleva 2 h o más sin atenderse/)).toBeVisible();
  });

  test("las plantillas de respuesta se editan, se usan al contestar y se pueden restablecer (473)", async ({ page, seedAdminSession, go, press }) => {
    await seedAdminSession();
    await go("/admin");
    await sembrar(page, "acl_local_messages", [mensaje("tpl", { name: "Luis Pérez", phone: "8715550303" })]);
    await go("/admin/mensajes/plantillas");
    const tarjeta = page.getByTestId("template-thanks");
    await expect(tarjeta).toContainText("texto original");
    await tarjeta.locator("textarea").fill("Hola {{name}}, ya te leímos. Te escribimos hoy mismo.");
    await expect(tarjeta).toContainText("Vista previa: Hola Ana, ya te leímos");
    await press(tarjeta.getByRole("button", { name: "Guardar" }));
    await expect(tarjeta).toContainText("editada");
    expect((await leer(page, "acl_local_message_templates")).map((r) => r.key)).toEqual(["thanks"]);

    // Al contestar, WhatsApp abre con el texto editado y el nombre ya puesto.
    await go("/admin/mensajes");
    await page.evaluate(() => {
      window.__abiertas = [];
      window.open = (url) => (window.__abiertas.push(String(url)), null);
    });
    await page.locator("tbody tr", { hasText: "Luis Pérez" }).locator("select.quick-reply-select").selectOption({ label: "Agradecimiento" });
    const abiertas = await page.evaluate(() => window.__abiertas);
    expect(abiertas).toHaveLength(1);
    expect(decodeURIComponent(abiertas[0])).toContain("Hola Luis, ya te leímos. Te escribimos hoy mismo.");

    // Restablecer vuelve al texto de siempre.
    await go("/admin/mensajes/plantillas");
    await press(page.getByTestId("template-thanks").getByRole("button", { name: "Restablecer" }));
    await expect(page.getByTestId("template-thanks")).toContainText("texto original");
    expect(await leer(page, "acl_local_message_templates")).toEqual([]);
  });

  test("las novedades del sitio sin leer avisan en el panel y se apagan al abrirlas (471)", async ({ page, seedAdminSession, go }) => {
    await seedAdminSession();
    await go("/admin");
    await sembrar(page, "acl_local_site_updates", [
      { id: "n1", title: "Nuevo filtro de zonas", body: "Ya se puede filtrar.", created_by: "otra@persona.com", created_at: horasAtras(2), updated_at: horasAtras(2) },
    ]);
    await go("/admin");
    await expect(page.getByText("Novedades del sitio sin leer")).toBeVisible();
    await expect(page.getByText("Nuevo filtro de zonas")).toBeVisible();

    await go("/admin/novedades");
    await expect(page.getByTestId("update-new")).toHaveCount(1);
    // Ya leída: el panel deja de avisarla.
    await go("/admin");
    await expect(page.getByText("Novedades del sitio sin leer")).toHaveCount(0);
    expect(await leer(page, "acl_local_site_updates_seen")).toHaveProperty("seen_at");
  });
});
