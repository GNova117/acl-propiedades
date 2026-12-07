import { test, expect } from "./fixtures.js";

// Privadas residenciales dentro de Desarrollos: la privada de ejemplo del modo demo («Privada Los Encinos», 4 manzanas,
// 40 lotes, 3 modelos de casa y 4 lotes sin casa) y el alta de una privada desde el panel pegando la lista de lotes.

const PRIVADA = "/desarrollos/privada-los-encinos";

test.describe("Privadas en el sitio", () => {
  test("el plano va por manzana y tocar un lote abre su ficha con enlace propio", async ({ page, go, press }) => {
    await go(PRIVADA);
    await expect(page.locator("h1")).toContainText("Privada Los Encinos");
    const plano = page.locator(".dev-map--privada");
    await expect(plano.locator(".dev-map__row")).toHaveCount(4);
    await expect(plano.locator(".dev-map__cell")).toHaveCount(40);
    await expect(plano.locator(".dev-map__floor").first()).toHaveText("Manzana 1");
    // La leyenda explica la marca de esquina / área verde.
    await expect(plano.locator(".dev-map__legend")).toContainText("Esquina o frente a área verde");

    const lote = plano.getByRole("button", { name: /^2 Solo terreno, Manzana 4/ });
    await lote.scrollIntoViewIfNeeded();
    await press(lote);
    const ficha = page.getByRole("dialog");
    await expect(ficha).toBeVisible();
    await expect(page).toHaveURL(/\?lote=4-2$/);
    await expect(ficha.getByRole("heading", { level: 2 })).toHaveText("Lote 2");
    await expect(ficha).toContainText("Manzana 4");
    await expect(ficha).toContainText("180 m² de terreno");
    await expect(ficha).toContainText("Lote para construir");
    // Un terreno no trae mensualidad de crédito de vivienda.
    await expect(ficha.locator(".dev-dialog__monthly")).toHaveCount(0);
    const whatsapp = await ficha.locator("a[href*='wa.me']").getAttribute("href");
    expect(decodeURIComponent(whatsapp)).toContain("el lote 2 de la manzana 4 (solo terreno)");
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });

  test("un enlace con ?lote= abre la casa directo, con su modelo y su terreno", async ({ page, go }) => {
    await go(`${PRIVADA}?lote=3-6`);
    const ficha = page.getByRole("dialog");
    await expect(ficha).toBeVisible();
    await expect(ficha).toContainText("Modelo Nogal");
    await expect(ficha).toContainText("160 m² de terreno");
    await expect(ficha).toContainText("196 m² construidos");
    await expect(ficha).toContainText("2 plantas");
    await expect(ficha).toContainText("Frente a área verde");
  });

  test("filtros: solo terreno, manzana y esquinas o área verde", async ({ page, go }) => {
    await go(PRIVADA);
    const lista = page.locator("#lotes");
    const conteo = lista.locator(".dev-results-bar > span");
    // El <label> envuelve al <select>, así que su nombre accesible incluye la opción elegida («Modelo Todos»):
    // se ubica el filtro por el texto visible de su etiqueta.
    const filtro = (texto) => lista.locator("label", { has: page.locator("span", { hasText: new RegExp(`^${texto}$`) }) }).locator("select");
    await expect(conteo).toHaveText("21 lotes");
    await filtro("Modelo").selectOption({ label: "Solo terreno" });
    await expect(conteo).toHaveText("3 lotes");
    await expect(lista.locator(".dev-unit").first()).toContainText("Solo terreno");
    await lista.getByRole("button", { name: "Quitar filtros" }).click();
    await filtro("Manzana").selectOption("3");
    await expect(conteo).toHaveText("11 lotes");
    await lista.getByLabel("Solo esquinas o frente a área verde").check();
    await expect(conteo).toHaveText("4 lotes");
  });

  test("/desarrollos separa torres y privadas", async ({ page, go, press }) => {
    await go("/desarrollos");
    const tarjetas = page.locator(".developments-page__grid .development-card");
    await expect(tarjetas).toHaveCount(2);
    await press(page.getByRole("button", { name: "Privadas", exact: true }));
    await expect(page).toHaveURL(/\?tipo=privadas$/);
    await expect(tarjetas).toHaveCount(1);
    await expect(tarjetas.first()).toContainText("Privada Los Encinos");
    await expect(tarjetas.first().locator(".development-card__badge")).toHaveText("Privada");
    await expect(tarjetas.first()).toContainText("Terreno 126 a 220 m²");
    await press(page.getByRole("button", { name: "Torres", exact: true }));
    await expect(tarjetas).toHaveCount(1);
    await expect(tarjetas.first()).toContainText("Torre Aurora");
  });
});

test.describe("Privadas en el panel", () => {
  test.beforeEach(async ({ seedAdminSession }) => {
    await seedAdminSession();
  });

  test("alta de una privada: tipo, modelo y lista de lotes pegada desde Excel", async ({ page, go, press }) => {
    test.setTimeout(60_000);
    await go("/admin/desarrollos/nuevo");
    await page.locator("#dev-kind").selectOption("privada");
    await page.fill("#dev-name", "Privada QA Nogales");
    await page.fill("#dev-developer", "Constructora QA");
    await page.fill("#dev-zone", "Gómez Palacio");
    await press(page.getByRole("button", { name: "+ Agregar modelo" }));
    await expect(page.getByText("m² de construcción")).toBeVisible();
    await expect(page.getByText("Plantas", { exact: true })).toBeVisible();

    await page.fill(
      "#dev-csv",
      "manzana\tlote\tmodelo\tterreno\tprecio\testatus\tesquina\n1\t1\tModelo A\t160\t$2,400,000\tdisponible\tsí\n1\t2\tModelo A\t126\t2,150,000\tvendido\t\n2\t1\tterreno\t200\t1,250,000\t\t"
    );
    await press(page.getByRole("button", { name: "Cargar lotes" }));
    await expect(page.getByText("3 lotes cargados.")).toBeVisible();
    const tabla = page.locator(".dev-admin-table");
    await expect(tabla.locator("thead")).toContainText("Manzana");
    await expect(tabla.locator("tbody tr")).toHaveCount(3);
    await expect(tabla.locator("tbody tr").nth(2)).toContainText("Solo terreno");

    await page.locator("label", { hasText: "Publicado en el sitio" }).locator("input").check();
    await press(page.locator("main form button[type=submit]").last());
    await page.waitForURL(/\/admin\/desarrollos$/);
    const tarjeta = page.locator(".admin-zone-card", { hasText: "Privada QA Nogales" });
    await expect(tarjeta).toContainText("Privada o fraccionamiento residencial");
    await expect(tarjeta).toContainText("3 lotes");

    await go("/desarrollos/privada-qa-nogales");
    await expect(page.locator(".dev-map--privada .dev-map__cell")).toHaveCount(3);
    await expect(page.getByRole("heading", { name: "Disponibilidad por manzana" })).toBeVisible();
  });

  test("cambiar el tipo con unidades cargadas avisa y vacía la lista", async ({ page, go }) => {
    await go("/admin/desarrollos/dev-torre-aurora");
    await expect(page.locator(".dev-admin-table tbody tr")).toHaveCount(38);
    await page.locator("#dev-kind").selectOption("privada");
    await expect(page.locator(".dev-admin-table")).toHaveCount(0);
    await expect(page.getByText("Pega aquí los lotes")).toBeVisible();
  });
});
