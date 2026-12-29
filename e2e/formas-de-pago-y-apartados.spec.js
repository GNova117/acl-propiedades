import { test, expect } from "./fixtures.js";

// Formas de pago y apartados de desarrollos (modo demo). Torre Aurora y Privada Los Encinos traen tres formas de pago y
// el monto y los días del apartado; hay apartados de ejemplo sobre unidades «apartadas»: uno de la torre vencido hace 2
// días, uno de la privada que vence en 2 y otro que vence en 6.

const TORRE = "/desarrollos/torre-aurora";
const PRIVADA_ADMIN = "/admin/desarrollos/dev-privada-los-encinos";

test.describe("Formas de pago en el sitio", () => {
  test("la torre muestra sus formas de pago con montos de ejemplo y lo que cuesta apartar", async ({ page, go }) => {
    await go(TORRE);
    const seccion = page.getByRole("region", { name: "Formas de pago" });
    await expect(seccion.getByRole("heading", { level: 3 })).toHaveText(["Contado", "Enganche y mensualidades", "Crédito bancario"]);
    await expect(seccion).toContainText("6% de descuento");
    await expect(seccion).toContainText("18 mensualidades");
    await expect(seccion).toContainText("Montos de ejemplo con el precio desde $1,925,000.");
    await expect(seccion).toContainText("Apártalo con $30,000; se abona a tu enganche y te lo guardamos 10 días.");
  });

  test("la ficha desglosa cada forma de pago con el precio de la unidad y la menciona en WhatsApp", async ({ page, go, press }) => {
    await go(`${TORRE}?depto=902`);
    const ficha = page.getByRole("dialog");
    await expect(ficha.locator(".dev-dialog__price")).toHaveText("$2,630,000");
    const plan = ficha.locator(".dev-pay");
    await expect(ficha.getByRole("button", { name: "Contado" })).toHaveAttribute("aria-pressed", "true");
    await expect(plan).toContainText("Pago único");
    await expect(plan).toContainText("Con el descuento pagas $2,472,200.");
    const whatsapp = ficha.getByRole("link", { name: "Preguntar por WhatsApp" });
    expect(decodeURIComponent(await whatsapp.getAttribute("href"))).not.toContain("forma de pago");

    await press(ficha.getByRole("button", { name: "Enganche y mensualidades" }));
    await expect(ficha.getByRole("button", { name: "Enganche y mensualidades" })).toHaveAttribute("aria-pressed", "true");
    // 20 % de enganche, 30 % en 18 mensualidades (redondeadas) y lo demás a la entrega: las partes suman el precio.
    await expect(plan).toContainText("$526,000");
    await expect(plan).toContainText("$43,833 cada una");
    await expect(plan).toContainText("$1,315,006");
    await expect(plan).toContainText("Lo apartas con $30,000, que se abona al enganche: del enganche quedan $496,000.");
    expect(decodeURIComponent(await whatsapp.getAttribute("href"))).toContain("Me interesa la forma de pago «Enganche y mensualidades».");
  });
});

test.describe("Formas de pago y apartados en el panel", () => {
  test.beforeEach(async ({ seedAdminSession }) => {
    await seedAdminSession();
  });

  test("agregar una forma de pago desde una plantilla, con validación, y verla en el sitio", async ({ page, go, press }) => {
    await go(PRIVADA_ADMIN);
    const seccion = page.locator(".dev-admin-payment");
    await expect(seccion.getByLabel("Monto del apartado")).toHaveValue("20,000");
    await expect(seccion.locator("fieldset")).toHaveCount(3);
    const plantillas = seccion.getByRole("group", { name: "Plantillas:" });
    // Las plantillas que ya están (Contado, Enganche y mensualidades) no se ofrecen otra vez.
    await expect(plantillas.getByRole("button")).toHaveText(["+ Crédito hipotecario"]);
    await press(plantillas.getByRole("button", { name: "Crédito hipotecario" }));
    const nuevo = seccion.locator("fieldset").last();
    await expect(nuevo.getByLabel("Nombre del plan")).toHaveValue("Crédito hipotecario");
    await expect(nuevo).toContainText("A la entrega: 90%");

    await nuevo.getByLabel("% de descuento", { exact: true }).fill("50");
    await press(page.locator("main form button[type=submit]").last());
    await expect(seccion).toContainText("El descuento va de 0 a 30 %.");
    await expect(page).toHaveURL(new RegExp(`${PRIVADA_ADMIN}$`));

    await nuevo.getByLabel("% de descuento", { exact: true }).fill("2");
    await press(page.locator("main form button[type=submit]").last());
    await page.waitForURL(/\/admin\/desarrollos$/);

    await go("/desarrollos/privada-los-encinos");
    const publica = page.getByRole("region", { name: "Formas de pago" });
    await expect(publica.getByRole("heading", { level: 3 })).toHaveText(["Contado", "Enganche y mensualidades", "Infonavit o Fovissste", "Crédito hipotecario"]);
    await expect(publica).toContainText("2% de descuento");
  });

  test("apartar una unidad la deja apartada en el sitio; liberarla la regresa; concretarla la deja vendida", async ({ page, go, press }) => {
    test.setTimeout(60_000);
    await go(PRIVADA_ADMIN);
    const tabla = page.locator(".dev-admin-units");
    await press(tabla.locator("summary"));
    const fila = tabla.locator("tbody tr").nth(21); // manzana 3, lote 2
    await expect(fila).toContainText("$2,950,000");
    await press(fila.getByRole("button", { name: "Apartar: Lote 2, Manzana 3" }));
    const dialogo = page.getByRole("dialog", { name: "Apartado · Lote 2, Manzana 3" });
    await expect(dialogo.getByLabel("Monto del apartado")).toHaveValue("20,000");
    await expect(dialogo.getByLabel("Fecha límite")).not.toHaveValue("");
    await dialogo.getByLabel("Quién aparta").fill("Compradora QA");
    await dialogo.getByLabel("Teléfono (opcional)").fill("871 555 0199");
    await press(dialogo.getByRole("button", { name: "Registrar apartado" }));
    await expect(dialogo).toContainText("Compradora QA");
    await expect(dialogo.getByRole("button", { name: "Liberar" })).toBeVisible();
    await press(dialogo.getByRole("button", { name: "Cerrar" }));

    const estatus = fila.getByRole("combobox");
    await expect(estatus).toHaveValue("apartada");
    await expect(estatus).toBeDisabled();
    await expect(fila).toContainText("Compradora QA");

    // En el sitio la unidad sale apartada, sin los datos de quien la apartó.
    await go("/desarrollos/privada-los-encinos?lote=3-2");
    await expect(page.getByRole("dialog").locator(".dev-dialog__head .dev-status")).toHaveText("Apartado");
    await expect(page.locator("body")).not.toContainText("Compradora QA");

    // Liberar: vuelve a disponible y queda en el historial.
    await go(PRIVADA_ADMIN);
    await press(tabla.locator("summary"));
    await press(fila.locator(".dev-admin-hold"));
    await press(dialogo.getByRole("button", { name: "Liberar" }));
    await expect(dialogo.getByRole("button", { name: "Registrar apartado" })).toBeVisible();
    await expect(dialogo).toContainText("Compradora QA · $20,000 · Cancelado");
    await expect(estatus).toHaveValue("disponible");

    // Concretar: queda vendida.
    await dialogo.getByLabel("Quién aparta").fill("Comprador Final QA");
    await press(dialogo.getByRole("button", { name: "Registrar apartado" }));
    await press(dialogo.getByRole("button", { name: "Se concretó" }));
    await expect(dialogo).toContainText("Esta unidad ya está vendida.");
    await press(dialogo.getByRole("button", { name: "Cerrar" }));
    await expect(estatus).toHaveValue("vendida");
    await expect(estatus).toBeEnabled();

    await go("/desarrollos/privada-los-encinos?lote=3-2");
    await expect(page.getByRole("dialog").locator(".dev-dialog__head .dev-status")).toHaveText("Vendido");
  });

  test("la lista de desarrollos cuenta los apartados vigentes y los vencidos", async ({ page, go }) => {
    await go("/admin/desarrollos");
    await expect(page.locator(".admin-zone-card", { hasText: "Torre Aurora" }).locator(".admin-dev-holds")).toHaveText(/1 apartado vigente\s*1 vencido/);
    await expect(page.locator(".admin-zone-card", { hasText: "Privada Los Encinos" }).locator(".admin-dev-holds")).toHaveText("2 apartados vigentes");
  });

  test("Mi día avisa de los apartados de desarrollos y los cierra con un clic", async ({ page, go, press }) => {
    await go("/admin/mi-dia");
    const panel = page.locator("section", { has: page.getByRole("heading", { name: /Apartados por vencer/ }) });
    await expect(panel).toContainText("Torre Aurora · Depto. 1001");
    await expect(panel).toContainText("Venció hace 2 días");
    await expect(panel).toContainText("Privada Los Encinos · Lote 5, Manzana 3");
    await expect(panel).toContainText("Vence en 2 días");
    await expect(panel).not.toContainText("Jorge Salinas"); // vence en 6 días: todavía no avisa

    await press(panel.getByRole("button", { name: "Se concretó: Torre Aurora · Depto. 1001" }));
    await expect(panel).not.toContainText("Torre Aurora");
    await press(panel.getByRole("button", { name: "Liberar: Privada Los Encinos · Lote 5, Manzana 3" }));
    await expect(panel).toHaveCount(0);

    await go(`${TORRE}?depto=1001`);
    await expect(page.getByRole("dialog").locator(".dev-dialog__head .dev-status")).toHaveText("Vendido");
    await go("/desarrollos/privada-los-encinos?lote=3-5");
    await expect(page.getByRole("dialog").locator(".dev-dialog__head .dev-status")).toHaveText("Disponible");
  });
});
