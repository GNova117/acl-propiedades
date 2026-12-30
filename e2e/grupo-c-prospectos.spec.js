import { test, expect } from "./fixtures.js";

// Grupo C, tanda 8 (migración 0140): perfil de compra del prospecto — tipo de crédito, monto preaprobado, urgencia y varias zonas de interés (413).

const prospectos = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("acl_local_prospectos") || "[]"));

const capturar = async (page, press, { nombre, telefono, credito, monto, urgencia, zonas = 0 }) => {
  await page.goto("/admin/prospectos/nuevo");
  await page.fill("#pr-name", nombre);
  await page.fill("#pr-phone", telefono);
  // El perfil de compra viene plegado al dar de alta (cuarta tanda del panel del asesor).
  if (credito || monto || urgencia || zonas) await press(page.locator("details.prospect-form__more > summary"));
  if (credito) await page.selectOption("#pr-credit", credito);
  if (monto) await page.fill("#pr-preapproved", monto);
  if (urgencia) await page.selectOption("#pr-urgency", urgencia);
  const elegidas = [];
  for (let i = 0; i < zonas; i += 1) {
    const valor = await page.locator("#pr-more-zones option").nth(1).getAttribute("value");
    elegidas.push(valor);
    await page.selectOption("#pr-more-zones", valor);
  }
  await press(page.getByRole("button", { name: "Guardar" }));
  // 998: al guardar se queda en la ficha de la persona; de ahí se vuelve al tablero.
  await expect(page).toHaveURL(/\/admin\/prospectos\/[^/]+$/);
  await page.goto("/admin/prospectos");
  return elegidas;
};

test.describe("Grupo C · prospectos", () => {
  test("el perfil de compra se captura, se guarda, sale en la tarjeta y se puede limpiar (413)", async ({ page, seedAdminSession, press }) => {
    await seedAdminSession();
    const zonas = await capturar(page, press, { nombre: "Prospecto Perfil QA", telefono: "8711234501", credito: "infonavit", monto: "1850000", urgencia: "1_3_meses", zonas: 2 });

    const [guardado] = (await prospectos(page)).filter((p) => p.name === "Prospecto Perfil QA");
    expect(guardado.credit_type).toBe("infonavit");
    expect(guardado.preapproved_amount).toBe(1850000);
    expect(guardado.purchase_urgency).toBe("1_3_meses");
    expect(guardado.interest_zones).toEqual(zonas);
    expect(new Set(zonas).size).toBe(2); // no se repiten

    const tarjeta = page.locator(".prospect-card", { hasText: "Prospecto Perfil QA" }).first();
    await expect(tarjeta).toContainText("Infonavit");
    await expect(tarjeta).toContainText("En 1 a 3 meses");
    await expect(tarjeta).toContainText("1,850,000");

    // Al editar vuelve lo guardado; quitar una zona y vaciar el resto lo borra de verdad.
    await page.goto(`/admin/prospectos/${guardado.id}`);
    await press(page.locator("details.prospect-edit > summary")); // la edición viene plegada
    await expect(page.locator("#pr-credit")).toHaveValue("infonavit");
    await expect(page.locator("#pr-preapproved")).toHaveValue("1850000");
    await expect(page.locator(".interest-zones__item")).toHaveCount(2);
    await press(page.locator(".interest-zones__item button").first());
    await expect(page.locator(".interest-zones__item")).toHaveCount(1);
    await page.selectOption("#pr-credit", "");
    await page.fill("#pr-preapproved", "");
    await page.selectOption("#pr-urgency", "");
    await press(page.getByRole("button", { name: "Guardar" }));
    await expect(page).toHaveURL(/\/admin\/prospectos\/[^/]+$/);
    await page.goto("/admin/prospectos");
    const [limpio] = (await prospectos(page)).filter((p) => p.name === "Prospecto Perfil QA");
    expect(limpio.credit_type).toBeNull();
    expect(limpio.preapproved_amount).toBeNull();
    expect(limpio.purchase_urgency).toBeNull();
    expect(limpio.interest_zones).toHaveLength(1);
  });

  test("el filtro «Compran pronto» deja solo a los de compra inmediata o de 1 a 3 meses (413)", async ({ page, seedAdminSession, press }) => {
    await seedAdminSession();
    await capturar(page, press, { nombre: "Prospecto Urgente QA", telefono: "8711234502", urgencia: "inmediata" });
    await capturar(page, press, { nombre: "Prospecto Tranquilo QA", telefono: "8711234503", urgencia: "sin_prisa" });
    await capturar(page, press, { nombre: "Prospecto Sin Dato QA", telefono: "8711234504" });

    await expect(page.locator(".prospect-card", { hasText: "Prospecto Tranquilo QA" })).toHaveCount(1);
    const filtros = page.getByRole("button", { name: /^Filtros/ });
    if (await filtros.isVisible()) await press(filtros);
    await page.getByLabel("Compran pronto").check();
    await expect(page.locator(".prospect-card", { hasText: "Prospecto Urgente QA" })).toHaveCount(1);
    await expect(page.locator(".prospect-card", { hasText: "Prospecto Tranquilo QA" })).toHaveCount(0);
    await expect(page.locator(".prospect-card", { hasText: "Prospecto Sin Dato QA" })).toHaveCount(0);
  });

  test("guardar sin perfil no manda ningún campo nuevo (compatibilidad con bases sin la migración)", async ({ page, seedAdminSession, press }) => {
    await seedAdminSession();
    await capturar(page, press, { nombre: "Prospecto Sin Perfil QA", telefono: "8711234505" });
    const [p] = (await prospectos(page)).filter((x) => x.name === "Prospecto Sin Perfil QA");
    expect("credit_type" in p).toBe(false);
    expect("interest_zones" in p).toBe(false);
  });
});
