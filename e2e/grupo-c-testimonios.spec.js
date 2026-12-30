import { test, expect } from "./fixtures.js";

// Grupo C, tanda 6 (migración 0138): testimonios con foto, origen, fecha, propiedad y video (374, 419) y antigüedad del precio por m² (444).

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

test.describe("Grupo C · testimonios y zonas", () => {
  test("un testimonio con foto, origen, fecha, propiedad y video se captura en el panel y se ve completo en el sitio (374, 419)", async ({ page, seedAdminSession, go, press }) => {
    await seedAdminSession();
    await go("/admin/testimonios");
    await press(page.getByRole("button", { name: "Nuevo testimonio" }));
    const form = page.locator("form.admin-form");
    await form.locator("#testimonial-new-name").fill("Rosa Compradora QA");
    await form.locator("#testimonial-new-role").fill("Compró en Torreón");
    await form.locator("#testimonial-new-quote").fill("Nos acompañaron en todo el proceso, súper recomendados.");
    await form.locator("#testimonial-new-source").selectOption("google");
    await form.locator("#testimonial-new-date").fill("2026-03-10");
    await form.locator("#testimonial-new-property").selectOption({ index: 1 });
    await form.locator("#testimonial-new-video").fill("https://www.youtube.com/watch?v=abc123");
    await form.locator("#testimonial-new-photo").setInputFiles({ name: "rosa.png", mimeType: "image/png", buffer: PNG });
    await press(form.locator("button[type=submit]"));

    // El guardado es asíncrono (comprime la foto): se espera a que la tarjeta aparezca antes de leer lo guardado.
    await expect(page.locator(".admin-zone-card", { hasText: "Rosa Compradora QA" })).toBeVisible();
    const guardado = await page.evaluate(() => JSON.parse(localStorage.getItem("acl_local_testimonials") || "[]").find((t) => t.name === "Rosa Compradora QA"));
    expect(guardado).toMatchObject({ source: "google", testimonial_date: "2026-03-10", video_url: "https://www.youtube.com/watch?v=abc123" });
    expect(guardado.property_id).toBeTruthy();
    expect(guardado.photo_url).toMatch(/^data:image\//);
    await expect(page.locator(".admin-zone-card", { hasText: "Rosa Compradora QA" }).getByTestId("testimonial-meta")).toContainText("Reseña de Google");

    await go("/testimonios");
    const tarjeta = page.locator(".testimonial-card", { hasText: "Rosa Compradora QA" });
    await expect(tarjeta).toBeVisible();
    await expect(tarjeta.locator(".testimonial-card__photo")).toBeVisible();
    await expect(tarjeta).toContainText("Reseña de Google");
    await expect(tarjeta).toContainText(/marzo de 2026/i);
    await expect(tarjeta.getByRole("link", { name: /^(?!Ver el video)/ }).first()).toBeVisible();
    await expect(tarjeta.getByText(/Compró:/)).toBeVisible();
    const video = tarjeta.getByRole("link", { name: "Ver el video en YouTube" });
    await expect(video).toHaveAttribute("href", "https://www.youtube.com/watch?v=abc123");
    await expect(video).toHaveAttribute("rel", /noopener/);
  });

  test("el enlace del video debe ser https: lo demás se rechaza al guardar (374)", async ({ page, seedAdminSession, go, press }) => {
    await seedAdminSession();
    await go("/admin/testimonios");
    await press(page.getByRole("button", { name: "Nuevo testimonio" }));
    const form = page.locator("form.admin-form");
    await form.locator("#testimonial-new-name").fill("Beto Video QA");
    await form.locator("#testimonial-new-quote").fill("Probando el enlace.");
    await form.locator("#testimonial-new-video").fill("http://inseguro.example/v.mp4");
    await expect(form.getByRole("alert")).toContainText("https://");
    await press(form.locator("button[type=submit]"));
    const existe = await page.evaluate(() => JSON.parse(localStorage.getItem("acl_local_testimonials") || "[]").some((t) => t.name === "Beto Video QA"));
    expect(existe).toBe(false);
  });

  test("un testimonio sin extras se ve como siempre (sin origen, fecha, propiedad ni video)", async ({ page, seedAdminSession, go, press }) => {
    await seedAdminSession();
    await go("/admin/testimonios");
    await press(page.getByRole("button", { name: "Nuevo testimonio" }));
    const form = page.locator("form.admin-form");
    await form.locator("#testimonial-new-name").fill("Sin Extras QA");
    await form.locator("#testimonial-new-quote").fill("Solo texto.");
    await press(form.locator("button[type=submit]"));
    await go("/testimonios");
    const tarjeta = page.locator(".testimonial-card", { hasText: "Sin Extras QA" });
    await expect(tarjeta).toBeVisible();
    await expect(tarjeta.locator(".testimonial-card__extras")).toHaveCount(0);
    await expect(tarjeta.locator(".testimonial-card__photo")).toHaveCount(0);
  });

  test("las zonas muestran cuándo se actualizó su precio y avisan si pasaron más de 6 meses (444)", async ({ page, seedAdminSession, go, press }) => {
    await seedAdminSession();
    await go("/admin/zonas");
    // Una zona con el precio de hace 9 meses.
    await page.evaluate(() => {
      const zones = JSON.parse(localStorage.getItem("acl_local_zones") || "null");
      const base = zones || [];
      if (base.length) {
        base[0].updated_at = new Date(Date.now() - 270 * 86400000).toISOString();
        localStorage.setItem("acl_local_zones", JSON.stringify(base));
      }
    });
    await go("/admin/zonas");
    const cuenta = await page.evaluate(() => (JSON.parse(localStorage.getItem("acl_local_zones") || "[]")).length);
    test.skip(cuenta === 0, "sin zonas guardadas en esta sesión");
    await expect(page.getByTestId("zone-stale-notice")).toContainText("más de 6 meses");
    await expect(page.locator(".zone-price-stale").first()).toContainText("meses: conviene revisarlos");
    // Al actualizar el precio, la fecha se renueva.
    const tarjeta = page.locator(".admin-zone-card").first();
    await tarjeta.locator("input[id^='zone-built-']").fill("15500");
    await press(tarjeta.locator("button.btn-primary").first());
    await expect(tarjeta.getByTestId("zone-price-date")).not.toHaveClass(/zone-price-stale/);
  });
});
