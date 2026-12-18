import { test, expect, llenarDatosBasicosCliente, llenarExpediente } from "./fixtures.js";

// Grupo C, tanda 24 (sin SQL): un solo contacto con etapas — los prospectos sin convertir también se ven en Clientes y en el panel,
// y al capturar un cliente que ya era prospecto se avisa y se liga (474).

const poner = (page, clave, valor) => page.evaluate(([k, v]) => localStorage.setItem(k, JSON.stringify(v)), [clave, valor]);
const leer = (page, clave) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || "null"), clave);
const ahora = () => new Date().toISOString();
const prospecto = (id, extra = {}) => ({
  id, name: `Prospecto ${id}`, phone: null, email: null, source: "manual", stage: "nuevo", advisor_id: null, client_id: null, created_at: ahora(), updated_at: ahora(), ...extra,
});

test.describe("Grupo C · un solo contacto (474)", () => {
  test("Clientes y el panel también cuentan a los prospectos sin convertir; se convierten desde Clientes", async ({ page, seedAdminSession, go, press }) => {
    await seedAdminSession();
    await go("/admin");
    await poner(page, "acl_local_clients", []);
    await poner(page, "acl_local_prospectos", [
      prospecto("p1", { name: "María Abierta", phone: "8715550101", stage: "interesado" }),
      prospecto("p2", { name: "Luis Cerrado", stage: "cerrado" }),
      prospecto("p3", { name: "Ana Ligada", stage: "contactado", client_id: "c-x" }),
    ]);

    await go("/admin");
    await expect(page.getByTestId("pending-contacts")).toContainText("+ 1 prospecto sin convertir");

    await go("/admin/clientes");
    const card = page.getByTestId("prospects-as-contacts");
    await expect(card).toContainText("1 prospecto todavía no es cliente");
    await expect(card).toContainText("Aún no hay clientes"); // sin clientes, la lista se abre sola
    await expect(card).toContainText("María Abierta");
    await expect(card).not.toContainText("Luis Cerrado");
    await expect(card).not.toContainText("Ana Ligada");

    await press(card.getByRole("button", { name: "Convertir en cliente" }));
    await expect(page).toHaveURL(/\/admin\/clientes\/.+/);
    const clientes = await leer(page, "acl_local_clients");
    expect(clientes).toHaveLength(1);
    expect(clientes[0]).toMatchObject({ name: "María Abierta", phone: "8715550101" });
    const ligado = (await leer(page, "acl_local_prospectos")).find((p) => p.id === "p1");
    expect(ligado.client_id).toBe(clientes[0].id);

    // Ya convertido: deja de contarse aparte.
    await go("/admin/clientes");
    await expect(page.getByTestId("prospects-as-contacts")).toHaveCount(0);
  });

  test("al capturar un cliente nuevo que ya era prospecto se avisa y, al guardar, se liga", async ({ page, seedAdminSession, go, press }) => {
    await seedAdminSession();
    await go("/admin");
    await poner(page, "acl_local_clients", []);
    await poner(page, "acl_local_prospectos", [prospecto("p9", { name: "Rosa Prospecto", phone: "871 555 0199", stage: "negociacion" })]);

    await go("/admin/clientes/nuevo");
    await llenarDatosBasicosCliente(page, { nombre: "Rosa Prospecto", telefono: "+52 871 555 0199" }); // otro formato del mismo teléfono
    await llenarExpediente(page);
    await press(page.getByRole("button", { name: /Datos básicos/ })); // el aviso de duplicado está en el primer paso
    await expect(page.locator(".duplicate-warning")).toContainText("Rosa Prospecto");
    await press(page.locator("form.admin-form button[type=submit]"));
    await page.waitForURL("**/admin/clientes");

    const clientes = await leer(page, "acl_local_clients");
    expect(clientes).toHaveLength(1);
    expect((await leer(page, "acl_local_prospectos")).find((p) => p.id === "p9").client_id).toBe(clientes[0].id);
  });
});
