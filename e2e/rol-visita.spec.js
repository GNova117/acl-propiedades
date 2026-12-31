import AxeBuilder from "@axe-core/playwright";
import { test, expect } from "./fixtures.js";

// Rol «Visita» (solo lectura): el abogado ve el panel y las pantallas de administración que se le dieron, pero no ve
// apartados que no se le dieron (el rol de fábrica trae solo los inocuos) y no puede crear, cambiar ni borrar nada.
// Quien administra los roles puede darle a un rol de solo lectura CUALQUIER apartado.

const VISITA = { email: "visita@aclpropiedades.com", password: "Visita123!" };

test.describe("Rol de visita (solo lectura)", () => {
  // Todas menos la del login arrancan con la sesión de la visita ya iniciada.
  test.beforeEach(async ({ page }, testInfo) => {
    if (testInfo.title.startsWith("entra con su cuenta")) return;
    await page.addInitScript((email) => localStorage.setItem("acl_local_session", JSON.stringify({ user: { email } })), VISITA.email);
  });

  test("entra con su cuenta demo, ve el aviso de modo visita y un menú sin apartados sensibles", async ({ page, go, press, isMobile }) => {
    await go("/admin/login");
    await page.fill("#admin-email", VISITA.email);
    await page.fill("#admin-password", VISITA.password);
    await press(page.locator("button[type=submit]"));
    await page.waitForURL("**/admin");

    await expect(page.locator(".readonly-banner")).toContainText("Modo visita");
    if (isMobile) await press(page.locator(".admin-tabbar__more")); // en el teléfono el menú es un cajón
    const menu = page.locator("#admin-sidebar");
    // abre las carpetas para ver todo lo que hay
    for (const toggle of await menu.locator(".admin-layout__group-toggle").all()) {
      if ((await toggle.getAttribute("aria-expanded")) === "false") await toggle.click();
    }
    await expect(menu.locator('a[href="/admin/propiedades"]')).toBeVisible();
    await expect(menu.locator('a[href="/admin/zonas"]')).toBeVisible();
    for (const hidden of ["clientes", "prospectos", "mensajes", "comisiones", "gastos", "reportes", "documentos-legales", "agenda", "roles", "novedades"]) {
      await expect(menu.locator(`a[href="/admin/${hidden}"]`), hidden).toHaveCount(0);
    }
    // nada de captura rápida ni campana de avisos
    await expect(page.locator(".quick-capture__fab")).toHaveCount(0);
  });

  test("las rutas de apartados sensibles dicen «sin acceso»", async ({ page, go }) => {
    for (const path of ["/admin/clientes", "/admin/comisiones", "/admin/gastos", "/admin/reportes", "/admin/roles", "/admin/prospectos"]) {
      await go(path);
      await expect(page.locator(".empty-state"), path).toContainText("No tienes acceso");
    }
  });

  test("lista de propiedades: se consulta, pero sin crear, borrar, activar ni acciones sobre clientes", async ({ page, go }) => {
    await go("/admin/propiedades");
    await expect(page.locator("table.admin-table tbody tr.admin-row").first()).toBeVisible();
    await expect(page.getByRole("link", { name: "Nueva propiedad" })).toBeHidden();
    await expect(page.locator(".cell-select").first()).toBeHidden();
    await expect(page.locator("tbody .btn-danger").first()).toBeHidden();
    // «Activa/Inactiva» ya no es un botón
    await expect(page.locator("tbody button.badge")).toHaveCount(0);
    // Ver (no Editar) y ninguna acción que mande, cobre o exponga datos
    await expect(page.locator("tbody .admin-table__actions .btn-outline").first()).toHaveText("Ver");
    for (const hiddenLabel of ["Enviar", "Ofertas", "Contrato", "Duplicar", "Historial"]) {
      const buttons = page.locator("tbody").getByRole("button", { name: hiddenLabel });
      for (const b of await buttons.all()) await expect(b, hiddenLabel).toBeHidden();
    }
  });

  test("ficha de propiedad: se ve completa pero todo desactivado y sin guardar ni notas internas", async ({ page, go }) => {
    await go("/admin/propiedades");
    await page.locator("tbody tr.admin-row .admin-table__actions a").first().click();
    await expect(page.locator("fieldset.readonly-scope")).toBeVisible();
    await expect(page.locator("#p-title")).toBeDisabled();
    await expect(page.locator("form.admin-form button[type=submit]")).toHaveCount(0);
    // los pasos y «Siguiente» sí funcionan para poder recorrer toda la ficha
    await page.getByRole("button", { name: "Siguiente" }).click();
    await expect(page.locator("#p-step-1")).toBeVisible();
    await expect(page.locator("#p-address")).toBeDisabled();
    await expect(page.locator(".internal-notes")).toHaveCount(0);
  });

  test("crear no se puede: /nueva regresa a la lista", async ({ page, go }) => {
    for (const [nueva, lista] of [
      ["/admin/propiedades/nueva", "/admin/propiedades"],
      ["/admin/asesores/nuevo", "/admin/asesores"],
      ["/admin/blog/nuevo", "/admin/blog"],
    ]) {
      await go(nueva);
      await expect(page, nueva).toHaveURL(new RegExp(`${lista}$`));
    }
  });

  test("zonas y testimonios: se consultan, sin formularios de alta ni botones de guardar o borrar", async ({ page, go }) => {
    await go("/admin/zonas");
    await expect(page.locator("form.admin-form").first()).toBeHidden();
    await expect(page.locator(".btn-danger").first()).toBeHidden();
    await go("/admin/testimonios");
    await expect(page.locator("form.admin-form").first()).toBeHidden();
  });
});

test("el administrador demo sigue viendo y pudiendo todo", async ({ page, loginAdmin, go }) => {
  await loginAdmin();
  await expect(page.locator(".readonly-banner")).toHaveCount(0);
  await go("/admin/propiedades");
  await expect(page.getByRole("link", { name: "Nueva propiedad" })).toBeVisible();
  await expect(page.locator("tbody button.badge").first()).toBeVisible();
});

test("un rol de solo lectura se puede crear con cualquier apartado (clientes incluido)", async ({ page, loginAdmin, go }) => {
  await loginAdmin();
  await go("/admin/roles");
  await page.getByLabel("Solo lectura (visita)").first().check();
  const clientes = page.getByLabel("Clientes", { exact: true }).first();
  await expect(clientes).toBeVisible();
  await clientes.check();
  await page.locator("#role-new-name").fill("Auditor");
  await page.getByRole("button", { name: "Crear rol" }).click();
  const card = page.locator(".admin-zone-card", { has: page.getByRole("heading", { name: /Auditor/ }) });
  await expect(card).toBeVisible();
  await expect(card.getByText("Solo lectura")).toBeVisible();
  // La tarjeta también lista el menú que verá el rol (1163); aquí se revisa el resumen de apartados.
  await expect(card.locator("p.form-hint", { hasText: /^Clientes$/ })).toBeVisible();
});

// Accesibilidad de lo nuevo (aviso de modo visita, campos desactivados), en claro y oscuro.
for (const tema of ["light", "dark"]) {
  test(`accesibilidad de las pantallas de la visita · ${tema}`, async ({ page, go }) => {
    await page.addInitScript(
      ([email, t]) => {
        localStorage.setItem("acl_local_session", JSON.stringify({ user: { email } }));
        localStorage.setItem("acl_theme", t);
      },
      [VISITA.email, tema],
    );
    for (const ruta of ["/admin", "/admin/propiedades", "/admin/zonas"]) {
      await go(ruta);
      await expect(page.locator(".readonly-banner")).toBeVisible();
      const resultado = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
      const graves = resultado.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
      expect(graves.map((v) => `${v.id}: ${v.nodes.slice(0, 2).map((n) => n.target.join(" ")).join(" | ")}`), `axe en ${ruta}`).toEqual([]);
    }
  });
}
