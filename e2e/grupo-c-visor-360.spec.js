import { deflateSync } from "node:zlib";
import { test, expect } from "./fixtures.js";

// Auditoría 235: el visor 360° ya no usa three.js, es WebGL propio. Aquí se comprueba con una foto panorámica de prueba (degradado:
// rojo crece hacia la derecha de la foto) que se ve, que no sale en espejo y que arrastrar, el teclado y la rueda funcionan.

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const body = Buffer.concat([Buffer.from(type), data]);
  const out = Buffer.alloc(8 + data.length + 4);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body), 8 + data.length);
  return out;
};
// PNG 2:1 en el que el rojo va de 0 a 255 de izquierda a derecha y el azul al revés.
function panoramaPng(width = 256, height = 128) {
  const raw = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y++) {
    const row = y * (width * 3 + 1);
    for (let x = 0; x < width; x++) {
      const u = x / (width - 1);
      raw[row + 1 + x * 3] = Math.round(u * 255);
      raw[row + 2 + x * 3] = 60;
      raw[row + 3 + x * 3] = Math.round((1 - u) * 255);
    }
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8; // 8 bits
  header[9] = 2; // RGB
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", header), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}

const ahora = () => new Date().toISOString();
const propiedad = () => ({
  id: "pano-1", code: "ACL-P360", title: "Casa Recorrido QA", type: "casa", operation_type: "venta", status: "disponible", active: true, price: 2100000,
  area_m2: 140, bedrooms: 3, bathrooms: 2, parking: 2, zone: "Torreón", address: "Calle QA 360", lat: 25.54, lng: -103.4, advisor_ids: [],
  images: [], tour_360_images: ["/e2e-pano-a.png", "/e2e-pano-b.png"], created_at: ahora(), updated_at: ahora(),
});

// Color (rojo) del centro de lo que muestra el visor.
const rojoDelCentro = (page) =>
  page.evaluate(() => {
    const gl = document.querySelector("[data-testid=panorama-canvas]");
    const copy = document.createElement("canvas");
    copy.width = gl.width;
    copy.height = gl.height;
    const ctx = copy.getContext("2d");
    ctx.drawImage(gl, 0, 0);
    return ctx.getImageData(Math.floor(gl.width / 2), Math.floor(gl.height / 2), 1, 1).data[0];
  });

test.describe("Visor 360°", () => {
  test.beforeEach(async ({ page }) => {
    await page.route("**/e2e-pano-*.png", (route) => route.fulfill({ status: 200, contentType: "image/png", body: panoramaPng() }));
    await page.addInitScript((p) => localStorage.setItem("acl_local_properties", JSON.stringify([p])), propiedad());
  });

  test("abre, muestra la foto sin espejo y se mueve con el teclado, el arrastre y la rueda; Escape lo cierra", async ({ page, go, press, isMobile }) => {
    await go("/propiedades/pano-1");
    await press(page.getByRole("button", { name: /Ver recorrido 360°/ }));
    const canvas = page.getByTestId("panorama-canvas");
    await expect(canvas).toBeVisible();
    await expect(page.locator(".panorama-modal__canvas")).toHaveAttribute("data-status", "ready");

    // Al inicio se ve el centro de la foto: rojo a la mitad.
    const inicio = await rojoDelCentro(page);
    expect(inicio).toBeGreaterThan(105);
    expect(inicio).toBeLessThan(150);

    // Flecha a la derecha: se mira hacia la derecha de la foto (más rojo), no al revés.
    await canvas.focus();
    for (let i = 0; i < 12; i++) await page.keyboard.press("ArrowRight");
    await expect.poll(() => rojoDelCentro(page)).toBeGreaterThan(inicio + 25);
    for (let i = 0; i < 36; i++) await page.keyboard.press("ArrowLeft");
    await expect.poll(() => rojoDelCentro(page)).toBeLessThan(inicio - 25);

    // Arrastrar «agarra» la foto: llevarla a la izquierda mira hacia la derecha.
    if (!isMobile) {
      const caja = await canvas.boundingBox();
      const antes = await rojoDelCentro(page);
      await page.mouse.move(caja.x + caja.width * 0.7, caja.y + caja.height / 2);
      await page.mouse.down();
      await page.mouse.move(caja.x + caja.width * 0.2, caja.y + caja.height / 2, { steps: 8 });
      await page.mouse.up();
      await expect.poll(() => rojoDelCentro(page)).toBeGreaterThan(antes + 20);

      // La rueda acerca sin mover la página.
      const scrollAntes = await page.evaluate(() => window.scrollY);
      await page.mouse.wheel(0, -400);
      expect(await page.evaluate(() => window.scrollY)).toBe(scrollAntes);
    }

    // Cambiar de foto reinicia la vista (otra vez el centro).
    await press(page.getByRole("option").nth(1));
    await expect(page.getByRole("option").nth(1)).toHaveAttribute("aria-selected", "true");
    await expect.poll(() => rojoDelCentro(page)).toBeGreaterThan(105);
    await expect.poll(() => rojoDelCentro(page)).toBeLessThan(150);

    await page.keyboard.press("Escape");
    await expect(page.locator(".panorama-modal")).toHaveCount(0);
  });

  test("si la foto no carga, avisa en lugar de dejar el visor negro", async ({ page, go, press }) => {
    await page.route("**/e2e-pano-*.png", (route) => route.abort());
    await go("/propiedades/pano-1");
    await press(page.getByRole("button", { name: /Ver recorrido 360°/ }));
    await expect(page.locator(".panorama-modal__canvas")).toHaveAttribute("data-status", "error");
    await expect(page.getByRole("alert")).toContainText("No se pudo cargar la foto 360°");
  });
});
