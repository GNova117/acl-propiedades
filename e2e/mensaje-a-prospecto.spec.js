import { test, expect } from "./fixtures.js";

// Cada mensaje del sitio se vuelve prospecto solo (migración 0169; en demo, src/lib/messagePromotion.js).
const leer = (page, clave) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || "[]"), clave);

test("un mensaje de /contacto entra solo a Prospectos con asesor, y el segundo no lo duplica", async ({ page, seedAdminSession, go, press }) => {
  await seedAdminSession();
  const enviar = async (texto) => {
    await go("/contacto");
    await page.fill("#contact-name", "Luis Interesado");
    await page.fill("#contact-email", "luis.interesado@correo.com");
    await page.fill("#contact-message", texto);
    const antes = (await leer(page, "acl_local_messages")).length;
    await press(page.locator("form", { has: page.locator("#contact-message") }).locator("button[type=submit]"));
    await expect.poll(async () => (await leer(page, "acl_local_messages")).filter((m) => m.prospecto_id).length).toBe(antes + 1);
  };
  await enviar("Busco casa en Torreón");
  await page.evaluate(() => localStorage.removeItem("acl_contact_last_submit")); // como si ya hubiera pasado el freno de envíos seguidos
  await enviar("¿Siguen ahí?");

  const luis = (await leer(page, "acl_local_prospectos")).filter((p) => p.email === "luis.interesado@correo.com");
  expect(luis).toHaveLength(1);
  expect(luis[0].advisor_id).toBeTruthy();
  expect(luis[0].notes).toContain("¿Siguen ahí?");

  // En Mensajes ya no ofrece «Pasar a prospecto»: lleva a su ficha. El primer renglón: en el teléfono el «+» flotante tapa el «Más» del segundo.
  await go("/admin/mensajes");
  const fila = page.locator("tbody tr", { hasText: "¿Siguen ahí?" });
  await press(fila.locator("details.row-more summary"));
  await expect(fila.getByRole("button", { name: "Pasar a prospecto" })).toHaveCount(0);
  await press(fila.getByRole("link", { name: "Ya es prospecto" }));
  await expect(page).toHaveURL(new RegExp(`/admin/prospectos/${luis[0].id}$`));
  await expect(page.locator("main, .admin-content").first()).toContainText("Luis Interesado");
});
