import { test, expect } from "./fixtures.js";

// 1050: marcar un informe del mes como enviado queda guardado (antes tronaba al marcarlo).
test("marcar un informe mensual como enviado", async ({ page, seedAdminSession, go }) => {
  const errores = [];
  page.on("pageerror", (error) => errores.push(error.message));
  await seedAdminSession();
  await go("/admin/visitas");
  await page.evaluate(() => {
    const ahora = new Date();
    const mesPasado = new Date(ahora.getFullYear(), ahora.getMonth() - 1, 15, 12).toISOString();
    const visitas = JSON.parse(localStorage.getItem("acl_local_visits") || "[]");
    visitas.push({ id: "visita-informe-qa", property_id: "prop-3", advisor_id: "advisor-1", visited_at: mesPasado, prospect_name: "Ana Informe QA", interest: "medio", created_at: mesPasado });
    localStorage.setItem("acl_local_visits", JSON.stringify(visitas));
  });
  await go("/admin/visitas/informes");
  const casilla = page.getByRole("checkbox").first();
  await casilla.check();
  await expect(casilla).toBeChecked();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("acl_report_sends") || "[]").length)).toBe(1);
  expect(errores).toEqual([]);
});
