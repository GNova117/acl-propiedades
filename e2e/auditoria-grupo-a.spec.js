import { test, expect } from "./fixtures.js";

// Grupo A de la auditoría 586-1219: lo que solo se ve en un navegador de verdad.

test("«Atrás» cierra el visor de fotos sin salir de la ficha (674)", async ({ page, go, press }) => {
  await go("/propiedades");
  await press(page.locator(".property-card a").first());
  await expect(page.locator(".gallery__main")).toBeVisible();
  const ficha = page.url();
  const visor = page.locator(".gallery-lightbox");

  await press(page.locator(".gallery__main"));
  await expect(visor).toBeVisible();
  await page.goBack();
  await expect(visor).toHaveCount(0);
  await expect(page).toHaveURL(ficha);

  // Cerrarlo con la × no deja una entrada de más: «Atrás» sale de la ficha a la primera.
  await press(page.locator(".gallery__main"));
  await press(page.locator(".gallery-lightbox__close"));
  await expect(visor).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => Boolean(window.history.state?.aclOverlay))).toBe(false);
  await page.goBack();
  await expect(page).toHaveURL(/\/propiedades$/);
});

test("«Atrás» cierra la ficha de un lote y se conserva el origen de la visita (696, 697)", async ({ page, go, press }) => {
  await go("/desarrollos");
  await press(page.locator(".developments-page__grid a").first());
  await expect(page.locator("#contacto")).toBeAttached();
  const url = new URL(page.url());
  await go(`${url.pathname}?utm_source=prueba`);
  const lote = page.locator("button.dev-unit").first();
  await press(lote);
  const ficha = page.getByRole("dialog");
  await expect(ficha).toBeVisible();
  await expect(page).toHaveURL(/utm_source=prueba/);
  await expect(page).toHaveURL(/(lote|depto)=/);
  await page.goBack();
  await expect(ficha).toHaveCount(0);
  await expect(page).toHaveURL(/\?utm_source=prueba$/);
});

test("en el teléfono la barra de abajo no tapa el precio (672)", async ({ page, go, press, isMobile }) => {
  test.skip(!isMobile, "la barra es solo del teléfono");
  await go("/propiedades");
  await press(page.locator(".property-card a").first());
  const precio = page.locator(".property-detail__price");
  const barra = page.locator(".mobile-contact-bar");
  await expect(precio).toBeVisible();
  const tapado = () =>
    page.evaluate(() => {
      const price = document.querySelector(".property-detail__price").getBoundingClientRect();
      const bar = document.querySelector(".mobile-contact-bar");
      return getComputedStyle(bar).visibility !== "hidden" && price.top < innerHeight && price.bottom > bar.getBoundingClientRect().top;
    });
  await expect.poll(tapado).toBe(false);
  await precio.evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().bottom + window.scrollY));
  await expect(barra).toBeVisible();
});

test("la calculadora empieza sin cifra inventada (726)", async ({ page, go }) => {
  await go("/calculadora");
  await expect(page.locator("#calc-land")).toHaveValue("");
  await expect(page.locator("#calc-zone")).toHaveValue("");
  await expect(page.locator(".calculator-card__value")).toHaveCount(0);
});
