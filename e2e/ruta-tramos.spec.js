import { test, expect, expectHealthyPage } from "./fixtures.js";

// Tramos de «Ruta de hoy» (Mi día): entre una visita y la siguiente, los km y minutos estimados y un aviso cuando no alcanza el
// tiempo («No alcanzas») o va justo. La ruta y su enlace a Google Maps ya los cubre cliente-y-asesor-3.spec.js.
// El reloj se fija a las 8:00 para que «las que faltan» no dependa de la hora a la que corre la prueba.

const poner = (page, clave, valor) => page.evaluate(([k, v]) => localStorage.setItem(k, JSON.stringify(v)), [clave, valor]);
const hoy = () => new Date().toLocaleDateString("en-CA");
const ahora = () => new Date().toISOString();

const propiedad = (id, title, address, lat, lng) => ({
  id,
  code: id.toUpperCase(),
  title,
  type: "casa",
  description: "Casa de prueba",
  price: 1500000,
  area_m2: 120,
  bedrooms: 3,
  bathrooms: 2,
  parking: 1,
  zone: "Torreón",
  address,
  lat,
  lng,
  status: "disponible",
  operation_type: "compra",
  active: true,
  main_image: "",
  images: [],
  advisor_ids: ["advisor-1"],
  created_at: "2026-01-01T00:00:00.000Z",
  updated_at: "2026-01-01T00:00:00.000Z",
});

const cita = (id, titulo, hora, extra = {}) => ({
  id,
  advisor_id: "advisor-1",
  client_id: null,
  property_id: null,
  titulo,
  fecha: hoy(),
  hora,
  duracion_min: 60,
  actividades: null,
  lugar: null,
  contact_name: "Cliente QA",
  contact_phone: "8715550199",
  contact_email: null,
  status: "confirmada",
  source: "admin",
  booking_token: id.padEnd(32, "0").slice(0, 32),
  created_at: ahora(),
  updated_at: ahora(),
  ...extra,
});

// Dos casas a ~4 km una de otra (≈ 10 min en auto).
const CASA_A = propiedad("prop-a", "Casa Morelos QA", "Calle Morelos 100, Torreón", 25.5428, -103.4068);
const CASA_B = propiedad("prop-b", "Casa Revolución QA", "Blvd. Revolución 500, Torreón", 25.5428, -103.3668);

test.describe("Tramos de la ruta del día", () => {
  test.beforeEach(async ({ page, seedAdminSession }) => {
    await seedAdminSession();
    const ocho = new Date();
    ocho.setHours(8, 0, 0, 0);
    await page.clock.setFixedTime(ocho);
  });

  test("cada parada dice cuánto cuesta llegar desde la anterior y avisa cuando no alcanza o va justo", async ({ page, go }) => {
    await go("/admin/mi-dia");
    await poner(page, "acl_local_properties", [CASA_A, CASA_B]);
    await poner(page, "acl_local_agenda_citas", [
      cita("c-1", "Visita Morelos QA", "10:00", { property_id: "prop-a" }),
      cita("c-2", "Visita Revolución QA", "11:05", { property_id: "prop-b" }), // 5 min de hueco para ≈10 de camino
      cita("c-3", "Cafe Galerías QA", "13:00", { lugar: "Café Plaza Galerías" }),
      cita("c-4", "Casa Morelos otra vez QA", "16:00", { property_id: "prop-a" }),
    ]);
    await go("/admin/mi-dia");

    const ruta = page.locator("section", { has: page.getByRole("heading", { name: /Ruta de hoy/ }) });
    await expect(ruta).toBeVisible();
    const paradas = ruta.locator("ol > li");
    await expect(paradas).toHaveCount(4);
    // La primera no trae tramo.
    await expect(paradas.nth(0).locator("[data-leg]")).toHaveCount(0);
    // 10:00–11:00 y la siguiente a las 11:05: no alcanza.
    await expect(paradas.nth(1).locator("[data-leg='late']")).toContainText("No alcanzas: hay 5 min");
    await expect(paradas.nth(1).locator("[data-leg]")).toContainText(/\d+(\.\d)? km · ≈ \d+ min en auto/);
    // Entre una casa y un lugar escrito a mano no hay ubicación exacta: sin tramo estimado, ni de ahí a la siguiente.
    await expect(paradas.nth(2).locator("[data-leg]")).toHaveCount(0);
    await expect(paradas.nth(3).locator("[data-leg]")).toHaveCount(0);
    await expect(ruta.getByText(/Distancias y tiempos aproximados/)).toBeVisible();
    await expectHealthyPage(page);
  });

  test("con tiempo de sobra el tramo se muestra sin aviso", async ({ page, go }) => {
    await go("/admin/mi-dia");
    await poner(page, "acl_local_properties", [CASA_A, CASA_B]);
    await poner(page, "acl_local_agenda_citas", [cita("c-1", "Visita Morelos QA", "10:00", { property_id: "prop-a" }), cita("c-2", "Visita Revolución QA", "13:00", { property_id: "prop-b" })]);
    await go("/admin/mi-dia");
    const tramo = page.locator("section", { has: page.getByRole("heading", { name: /Ruta de hoy/ }) }).locator("[data-leg]");
    await expect(tramo).toHaveCount(1);
    await expect(tramo).toHaveAttribute("data-leg", "ok");
    await expect(tramo).not.toContainText("No alcanzas");
    await expect(tramo).not.toContainText("Va justo");
  });
});
