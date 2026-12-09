import { test, expect } from "./fixtures.js";

// Privadas residenciales dentro de Desarrollos: la privada de ejemplo del modo demo («Privada Los Encinos», 4 manzanas en
// 2 etapas, 40 lotes, 3 modelos de casa y 4 lotes sin casa, con su plano de lotificación, cuota de mantenimiento y créditos
// que acepta) y el alta de una privada desde el panel pegando la lista de lotes y ubicándolos en el plano.

const PRIVADA = "/desarrollos/privada-los-encinos";
const PNG_1X1 = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

test.describe("Privadas en el sitio", () => {
  test("el plano de lotificación: un punto por lote; tocarlo abre su ficha y la pestaña «Ubicación» lo resalta", async ({ page, go, press }) => {
    await go(PRIVADA);
    await expect(page.getByRole("heading", { name: "Plano de la privada" })).toBeVisible();
    await expect(page.getByRole("button", { name: "En el plano" })).toHaveAttribute("aria-pressed", "true");
    const plano = page.locator(".dev-plan").first();
    await expect(plano.getByRole("img", { name: "Plano de lotificación de Privada Los Encinos" })).toBeVisible();
    await expect(plano.locator(".dev-plan__lot")).toHaveCount(40);
    await expect(plano.locator(".dev-map__legend")).toContainText("Esquina o frente a área verde");

    const lote = plano.getByRole("button", { name: /^6 Modelo Nogal, Manzana 3, Etapa 2, 160 m² de terreno, Frente a área verde, Disponible/ });
    await lote.scrollIntoViewIfNeeded();
    await press(lote);
    const ficha = page.getByRole("dialog");
    await expect(page).toHaveURL(/\?lote=3-6$/);
    await press(ficha.getByRole("tab", { name: "Ubicación" }));
    await expect(ficha.getByRole("img", { name: "Ubicación del lote 6 de la manzana 3 en el plano de Privada Los Encinos" })).toBeVisible();
    await expect(ficha.locator(".dev-plan__lot--here")).toHaveCount(1);
    await expect(ficha).toContainText("El punto grande es este lote");
  });

  test("la vista por manzana: tocar un lote abre su ficha con enlace propio", async ({ page, go, press }) => {
    await go(PRIVADA);
    await expect(page.locator("h1")).toContainText("Privada Los Encinos");
    await press(page.getByRole("button", { name: "Por manzana" }));
    await expect(page.getByRole("heading", { name: "Disponibilidad por manzana" })).toBeVisible();
    const plano = page.locator(".dev-map--privada");
    await expect(plano.locator(".dev-map__row")).toHaveCount(4);
    await expect(plano.locator(".dev-map__cell")).toHaveCount(40);
    await expect(plano.locator(".dev-map__floor").first()).toHaveText("Manzana 1");
    // Las manzanas van bajo el título de su etapa.
    await expect(plano.getByRole("heading", { level: 3 })).toHaveText(["Etapa 1", "Etapa 2"]);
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
    await expect(ficha.locator(".dev-dialog__sub")).toContainText("Manzana 4 · Etapa 2");
    // La cuota y los créditos de la privada también salen en la ficha.
    await expect(ficha).toContainText("Cuota de mantenimiento: $950 al mes");
    await expect(ficha).toContainText("Créditos que acepta: Infonavit, Fovissste y Bancario");
    const whatsapp = await ficha.locator("a[href*='wa.me']").getAttribute("href");
    expect(decodeURIComponent(whatsapp)).toContain("el lote 2 de la manzana 4, Etapa 2 (solo terreno)");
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

  test("cuota de mantenimiento y créditos que acepta, junto a los datos de la privada", async ({ page, go }) => {
    await go(PRIVADA);
    const condiciones = page.getByRole("region", { name: "Cuota y créditos" });
    await expect(condiciones).toContainText("Cuota de mantenimiento");
    await expect(condiciones).toContainText("$950 al mes");
    await expect(condiciones.getByRole("listitem")).toHaveText(["Infonavit", "Fovissste", "Bancario"]);
    await expect(condiciones.getByRole("link", { name: "Comparar créditos" })).toHaveAttribute("href", "/comparar-creditos");
  });

  test("filtros: etapa, solo terreno, manzana y esquinas o área verde", async ({ page, go, press }) => {
    await go(PRIVADA);
    const lista = page.locator("#lotes");
    await expect(lista.locator(".dev-results-bar > span")).toHaveText("21 lotes");
    // 527: en celular los filtros van plegados tras «Filtrar lotes».
    if (await lista.locator(".dev-filters__toggle").isVisible()) await press(lista.getByRole("button", { name: "Filtrar lotes" }));
    const conteo = lista.locator(".dev-results-bar > span");
    // El <label> envuelve al <select>, así que su nombre accesible incluye la opción elegida («Modelo Todos»):
    // se ubica el filtro por el texto visible de su etiqueta.
    const filtro = (texto) => lista.locator("label", { has: page.locator("span", { hasText: new RegExp(`^${texto}$`) }) }).locator("select");
    await expect(conteo).toHaveText("21 lotes");
    await filtro("Modelo").selectOption({ label: "Solo terreno" });
    await expect(conteo).toHaveText("3 lotes");
    await expect(lista.locator(".dev-unit").first()).toContainText("Solo terreno");
    await lista.getByRole("button", { name: "Quitar filtros" }).click();
    // La etapa deja en el filtro «Manzana» solo las manzanas de esa etapa.
    await filtro("Etapa").selectOption("Etapa 2");
    await expect(conteo).toHaveText("18 lotes");
    await expect(filtro("Manzana").locator("option")).toHaveText(["Todos", "3", "4"]);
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
      "manzana\tlote\tmodelo\tterreno\tprecio\testatus\tesquina\tetapa\n1\t1\tModelo A\t160\t$2,400,000\tdisponible\tsí\tEtapa 1\n1\t2\tModelo A\t126\t2,150,000\tvendido\t\tEtapa 1\n2\t1\tterreno\t200\t1,250,000\t\t\tEtapa 2"
    );
    await press(page.getByRole("button", { name: "Cargar lotes" }));
    await expect(page.getByText("3 lotes cargados.")).toBeVisible();
    const tabla = page.locator(".dev-admin-table");
    await expect(tabla.locator("thead")).toContainText("Etapa");
    await expect(tabla.locator("thead")).toContainText("Manzana");
    await expect(tabla.locator("tbody tr")).toHaveCount(3);
    await expect(tabla.locator("tbody tr").nth(2)).toContainText("Solo terreno");

    // Cuota, créditos y una amenidad sugerida agregada con un clic.
    await page.getByLabel("Cuota de mantenimiento", { exact: true }).fill("1200");
    const creditos = page.getByRole("group", { name: "Créditos que acepta" });
    await creditos.getByLabel("Infonavit").check();
    await creditos.getByLabel("Bancario").check();
    const sugerencias = page.getByRole("group", { name: "Sugerencias:" });
    await press(sugerencias.getByRole("button", { name: "Casa club", exact: true }));
    await press(sugerencias.getByRole("button", { name: "Alberca", exact: true }));
    await expect(page.locator("#dev-amenities")).toHaveValue("Casa club\nAlberca");
    await expect(sugerencias.getByRole("button", { name: "Casa club", exact: true })).toHaveCount(0);

    await page.locator("label", { hasText: "Publicado en el sitio" }).locator("input").check();
    await press(page.locator("main form button[type=submit]").last());
    await page.waitForURL(/\/admin\/desarrollos$/);
    const tarjeta = page.locator(".admin-zone-card", { hasText: "Privada QA Nogales" });
    await expect(tarjeta).toContainText("Privada o fraccionamiento residencial");
    await expect(tarjeta).toContainText("3 lotes");

    await go("/desarrollos/privada-qa-nogales");
    await expect(page.locator(".dev-map--privada .dev-map__cell")).toHaveCount(3);
    await expect(page.getByRole("heading", { name: "Disponibilidad por manzana" })).toBeVisible();
    await expect(page.locator(".dev-map--privada").getByRole("heading", { level: 3 })).toHaveText(["Etapa 1", "Etapa 2"]);
    const condiciones = page.getByRole("region", { name: "Cuota y créditos" });
    await expect(condiciones).toContainText("$1,200 al mes");
    await expect(condiciones.getByRole("listitem")).toHaveText(["Infonavit", "Bancario"]);
    await expect(page.locator(".dev-amenities")).toContainText("Casa club");
  });

  test("plano de lotificación: subir la imagen y ubicar lotes con clic, flechas y Suprimir", async ({ page, go, press }) => {
    test.setTimeout(60_000);
    await go("/admin/desarrollos/nuevo");
    await page.locator("#dev-kind").selectOption("privada");
    await page.fill("#dev-name", "Privada QA Plano");
    await page.fill("#dev-developer", "Constructora QA");
    await page.fill("#dev-zone", "Lerdo");
    await page.fill("#dev-csv", "manzana,lote,modelo,terreno,precio\n1,1,terreno,160,1000000\n1,2,terreno,160,1000000\n1,3,terreno,160,1000000");
    await press(page.getByRole("button", { name: "Cargar lotes" }));
    await expect(page.getByText("3 lotes cargados.")).toBeVisible();

    await page.locator("#dev-site-plan").setInputFiles({ name: "plano.png", mimeType: "image/png", buffer: PNG_1X1 });
    const editor = page.locator(".dev-plan-editor");
    const conteo = editor.locator(".dev-plan-editor__count");
    await expect(conteo).toHaveText("0 de 3 lotes ubicados");
    const elegido = page.getByLabel("Lote a ubicar");
    await expect(elegido).toHaveValue("1-1");
    const lienzo = editor.locator(".dev-plan-editor__canvas");
    await lienzo.scrollIntoViewIfNeeded();
    await lienzo.click({ position: { x: 80, y: 60 } });
    await expect(conteo).toHaveText("1 de 3 lotes ubicados");
    // Se elige solo el siguiente sin ubicar.
    await expect(elegido).toHaveValue("1-2");
    await lienzo.click({ position: { x: 240, y: 60 } });
    await expect(conteo).toHaveText("2 de 3 lotes ubicados");

    // Con teclado: el punto se mueve con las flechas y Suprimir lo quita del plano.
    const punto = editor.getByRole("button", { name: /^1-1: Lote 1, Manzana 1/ });
    const antes = await punto.evaluate((el) => parseFloat(el.style.left));
    await punto.focus();
    await page.keyboard.press("ArrowRight");
    await expect.poll(() => punto.evaluate((el) => parseFloat(el.style.left))).toBeCloseTo(antes + 0.5, 1);
    await page.keyboard.press("Delete");
    await expect(conteo).toHaveText("1 de 3 lotes ubicados");
    await expect(elegido).toHaveValue("1-1");
    // «Poner en el centro» lo regresa al plano sin mouse.
    await press(editor.getByRole("button", { name: "Poner en el centro" }));
    await expect(conteo).toHaveText("2 de 3 lotes ubicados");

    await page.locator("label", { hasText: "Publicado en el sitio" }).locator("input").check();
    await press(page.locator("main form button[type=submit]").last());
    await page.waitForURL(/\/admin\/desarrollos$/);

    await go("/desarrollos/privada-qa-plano");
    await expect(page.getByRole("heading", { name: "Plano de la privada" })).toBeVisible();
    await expect(page.locator(".dev-plan__lot")).toHaveCount(2);
    await expect(page.getByText("1 lote todavía no está en el plano")).toBeVisible();
  });

  test("cambiar el tipo con unidades cargadas avisa y vacía la lista", async ({ page, go }) => {
    await go("/admin/desarrollos/dev-torre-aurora");
    await expect(page.locator(".dev-admin-table tbody tr")).toHaveCount(38);
    await page.locator("#dev-kind").selectOption("privada");
    await expect(page.locator(".dev-admin-table")).toHaveCount(0);
    await expect(page.getByText("Pega aquí los lotes")).toBeVisible();
  });
});
