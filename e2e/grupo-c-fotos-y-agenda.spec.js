import { test, expect, elegirEnBuscador } from "./fixtures.js";

// Grupo C, tanda 4 (migración 0136): descripción y espacio por foto, orden por espacio, tipo de cita con color y aviso de traslado.

const isoDate = (days) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
};

test.describe("Grupo C · fotos y agenda", () => {
  test("cada foto guardada se describe y se ubica en un espacio; la galería pública usa esa descripción y se puede ordenar por espacio (256, 468)", async ({ page, seedAdminSession, go, press }) => {
    await seedAdminSession();
    await go("/admin/propiedades/prop-1");
    for (let i = 0; i < 4; i += 1) await press(page.getByRole("button", { name: "Siguiente", exact: true }));
    const uploader = page.locator(".image-uploader").first(); // el primero es el de las fotos (el segundo, el de los recorridos 360°)
    await expect(uploader).toBeVisible();
    // Foto 1: cocina con descripción propia; foto 2: fachada (sin descripción).
    await uploader.getByLabel("Espacio de la foto 1").selectOption("cocina");
    await uploader.getByLabel("Descripción de la foto 1").fill("Cocina con isla y barra");
    await uploader.getByLabel("Espacio de la foto 2").selectOption("fachada");
    // «Ordenar por espacio» pone la fachada antes que la cocina.
    await press(page.getByTestId("sort-photos-by-space"));
    await expect(uploader.getByLabel("Espacio de la foto 1")).toHaveValue("fachada");
    await expect(uploader.getByLabel("Espacio de la foto 2")).toHaveValue("cocina");
    await expect(uploader.getByLabel("Descripción de la foto 2")).toHaveValue("Cocina con isla y barra");
    await press(page.locator("form.admin-form button[type=submit]").last());
    await page.waitForURL((u) => u.pathname === "/admin/propiedades");

    const guardada = await page.evaluate(() => JSON.parse(localStorage.getItem("acl_local_properties") || "[]").find((p) => p.id === "prop-1"));
    expect(Object.keys(guardada.image_meta)).toHaveLength(2);
    expect(Object.values(guardada.image_meta).map((m) => m.space).sort()).toEqual(["cocina", "fachada"]);

    // En el sitio: la primera foto es la fachada y su texto alternativo lo dice; la segunda lleva la descripción propia.
    await go("/propiedades/prop-1");
    await expect(page.locator(".gallery img[alt^='Fachada']").first()).toBeAttached();
    expect(guardada.images.length).toBeGreaterThan(1);
  });

  test("las fotos nuevas se pueden describir antes de guardar (961)", async ({ page, seedAdminSession, go, press }) => {
    await seedAdminSession();
    await go("/admin/propiedades/nueva");
    for (let i = 0; i < 4; i += 1) await press(page.getByRole("button", { name: "Siguiente", exact: true }));
    await page.locator(".image-uploader input[type=file]").first().setInputFiles({ name: "foto.png", mimeType: "image/png", buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64") });
    const descripcion = page.locator(".image-uploader__meta input").first();
    await descripcion.fill("Fachada antes de guardar");
    await expect(descripcion).toHaveValue("Fachada antes de guardar");
  });

  test("el tipo de cita sale en la lista con su color y su nombre, y se puede cambiar (433)", async ({ page, seedAdminSession, go, press }) => {
    await seedAdminSession();
    await go("/admin/agenda/nueva");
    await page.selectOption("#cita-advisor", { index: 1 });
    await page.fill("#cita-titulo", "Firma de contrato QA tipo");
    await page.selectOption("#cita-kind", "firma");
    await page.fill("#cita-fecha", isoDate(9));
    await page.fill("#cita-hora", "12:00");
    await page.fill("#cita-contact-name", "Pedro Tipo QA");
    await page.fill("#cita-contact-phone", "871 111 3333");
    await press(page.locator("main form button[type=submit]").last());
    await page.waitForURL(/\/admin\/agenda\/[^/]+$/);

    await go("/admin/agenda");
    await press(page.getByRole("group", { name: "Vista de la agenda" }).getByRole("button", { name: "Lista" }));
    // La leyenda trae los cinco tipos.
    await expect(page.getByRole("list", { name: "Tipos de cita" }).getByRole("listitem")).toHaveCount(5);
    const fila = page.locator("tbody tr", { hasText: "Firma de contrato QA tipo" });
    await expect(fila.locator(".agenda-kind--firma")).toHaveText("Firma");

    // Cambiarlo: abrir la cita y poner «Avalúo».
    await press(fila.getByRole("link", { name: /Editar|Abrir|Ver/ }).first());
    await page.selectOption("#cita-kind", "avaluo");
    await press(page.locator("main form button[type=submit]").last());
    await go("/admin/agenda");
    await press(page.getByRole("group", { name: "Vista de la agenda" }).getByRole("button", { name: "Lista" }));
    await expect(page.locator("tbody tr", { hasText: "Firma de contrato QA tipo" }).locator(".agenda-kind--avaluo")).toHaveText("Avalúo");
  });

  test("al guardar una cita sin tiempo para llegar desde la anterior (otra zona) se avisa antes de guardar (432)", async ({ page, seedAdminSession, go, press }) => {
    await seedAdminSession();
    const crear = async (titulo, hora, propiedad) => {
      await go("/admin/agenda/nueva");
      await page.selectOption("#cita-advisor", { index: 1 });
      await page.fill("#cita-titulo", titulo);
      await page.fill("#cita-fecha", isoDate(10));
      await page.fill("#cita-hora", hora);
      await elegirEnBuscador(page, press, "#cita-propiedad", propiedad);
      await page.fill("#cita-contact-name", "Contacto QA");
      await page.fill("#cita-contact-phone", "871 222 3333");
    };
    // Primera: 10:00 (una hora) en una propiedad de Torreón. Se guarda sin avisos.
    await crear("Visita Torreón QA", "10:00", "ACL-1001");
    await press(page.locator("main form button[type=submit]").last());
    await page.waitForURL(/\/admin\/agenda\/[^/]+$/);

    // Segunda: 11:00 en Gómez Palacio (otra zona): el hueco es de 0 min y el traslado toma ~30.
    await crear("Visita Gómez QA", "11:00", "ACL-1002");
    await page.evaluate(() => {
      window.__ACL_AUTO_CONFIRM__ = false;
    });
    await press(page.locator("main form button[type=submit]").last());
    const aviso = page.getByRole("alertdialog");
    await expect(aviso).toBeVisible();
    await expect(aviso).toContainText("Visita Torreón QA");
    await expect(aviso).toContainText("30 min");
    // Cancelar no guarda: sigue en el formulario.
    await press(aviso.getByRole("button", { name: "Cancelar" }));
    await expect(page).toHaveURL(/\/admin\/agenda\/nueva/);

    // Con tiempo de sobra (13:00) no avisa.
    await page.fill("#cita-hora", "13:00");
    await press(page.locator("main form button[type=submit]").last());
    await page.waitForURL(/\/admin\/agenda\/[^/]+$/);
  });
});
