import { test, expect } from "./fixtures.js";

const leer = (page, key) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || "[]"), key);

// 1010: un cliente con solo nombre y teléfono se guarda y queda marcado como incompleto.
test("guardar un cliente y completar después", async ({ page, seedAdminSession, go }) => {
  await seedAdminSession();
  await go("/admin/clientes/nuevo");
  await page.getByRole("button", { name: "Guardar y completar después" }).click();
  await expect(page.locator("#c-phone-error")).toBeVisible();
  await page.locator("#c-name").fill("Rosa Rápida QA");
  await page.locator("#c-phone").fill("8711234567");
  await page.getByRole("button", { name: "Guardar y completar después" }).click();
  await expect(page).toHaveURL(/\/admin\/clientes$/);
  await expect(page.getByRole("row", { name: /Rosa Rápida QA/ })).toContainText("Incompleto");
});

// 955 y 956: el mapa pone las coordenadas y el dueño se da de alta ahí mismo.
test("marcar la ubicación en el mapa y agregar al dueño", async ({ page, seedAdminSession, go }) => {
  const errores = [];
  page.on("pageerror", (error) => errores.push(error.message));
  await seedAdminSession();
  await go("/admin/propiedades/nueva");
  await page.locator(".form-steps__tab").nth(1).click();
  const mapa = page.getByRole("group", { name: "Mapa de la ubicación" });
  await mapa.click({ position: { x: 120, y: 100 } });
  await expect(page.locator("#p-lat")).toHaveValue(/^25\./);
  await expect(page.locator("#p-lng")).toHaveValue(/^-103\./);
  await page.locator(".form-steps__tab").nth(3).click();
  await page.getByRole("button", { name: "Agregar dueño nuevo" }).click();
  await page.locator("#p-owner-name").fill("Dueña Exprés QA");
  await page.locator("#p-owner-phone").fill("8717654321");
  await page.locator("#p-owner-phone").press("Enter");
  await expect(page.locator("#p-owner-name")).toHaveCount(0);
  await expect.poll(async () => (await leer(page, "acl_local_clients")).filter((c) => c.name === "Dueña Exprés QA").length).toBe(1);
  expect(errores).toEqual([]);
});

// 1060: el folio es consecutivo y no se edita.
test("el folio de inspección no se escribe a mano", async ({ page, seedAdminSession, go }) => {
  await seedAdminSession();
  await go("/admin/inspecciones/nueva");
  await expect(page.locator("#insp-folio")).toHaveAttribute("readonly", "");
  await expect(page.locator("#insp-folio")).toHaveValue("");
});
