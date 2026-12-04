import { beforeEach, describe, expect, it } from "vitest";

// 500: el modo demo usa las mismas reglas compartidas (backendRules) que Supabase. Aquí se comprueba con el backend de demo real.
const store = new Map();
globalThis.window = {
  localStorage: {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  },
};

const { localBackend: db } = await import("./localBackend");
const { PROPERTIES } = await import("./seedData");
const { pricePerM2 } = await import("./propertyExtras");

const base = PROPERTIES.find((p) => p.active && p.status === "disponible");
const form = (extra = {}) => ({
  title: base.title, type: base.type, description: base.description, price: base.price, area_m2: base.area_m2, bedrooms: "", bathrooms: "", parking: "",
  zone: base.zone, address: base.address, lat: base.lat, lng: base.lng, status: "disponible", active: true, existingImages: base.images, ...extra,
});

beforeEach(() => store.clear());

describe("modo demo: reglas compartidas", () => {
  it("al editar una propiedad se guarda también la ubicación aproximada", async () => {
    await db.updateProperty(base.id, form({ location_approximate: true }));
    expect((await db.getPropertyById(base.id)).location_approximate).toBe(true);
    await db.updateProperty(base.id, form({ location_approximate: false }));
    expect((await db.getPropertyById(base.id)).location_approximate).toBe(false);
  });

  it("testimonio: se recorta y la calificación vacía vale 5", async () => {
    const t = await db.addTestimonial({ name: " Ana ", role: " ", quote: " Muy bien ", rating: "" });
    expect(t).toMatchObject({ name: "Ana", role: null, quote: "Muy bien", rating: 5, active: true });
  });

  it("comisión inválida se rechaza con el mismo código que en Supabase", async () => {
    await expect(db.saveCommission(base.id, { advisor_id: "", concept: "venta", amount: 10 })).rejects.toThrow("commission:invalid");
  });

  it("los datos extra de la propiedad (0133) se guardan, se filtran por privada y se ordenan por precio por m²", async () => {
    await db.updateProperty(base.id, form({ gated_community: true, land_m2: "250", maintenance_fee: "1800", credit_types: ["infonavit", "otro"], has_elevator: "no" }));
    const saved = await db.getPropertyById(base.id);
    expect(saved).toMatchObject({ gated_community: true, land_m2: 250, maintenance_fee: 1800, credit_types: ["infonavit"], has_elevator: false, built_m2: null });

    const gated = await db.getProperties({ gated: true });
    expect(gated.map((p) => p.id)).toEqual([base.id]);

    const ordered = await db.getProperties({ sortBy: "price_per_m2" });
    const values = ordered.map((p) => pricePerM2(p) ?? Infinity);
    expect(values).toEqual([...values].sort((a, b) => a - b));
  });

  it("filtros «solo rebajadas» y «acepta crédito» (340 y 344)", async () => {
    const [a, b] = (await db.getProperties({})).filter((p) => p.active && p.status === "disponible");
    // `a` bajó de precio hace poco y acepta Fovissste; `b` no.
    await db.updateProperty(a.id, form({ ...a, price: Math.round(a.price * 0.9), credit_types: ["fovissste"], existingImages: a.images }));
    const dropped = await db.getProperties({ dropped: true });
    expect(dropped.map((p) => p.id)).toContain(a.id);
    expect(dropped.map((p) => p.id)).not.toContain(b.id);
    expect((await db.getProperties({ credit: "fovissste" })).map((p) => p.id)).toEqual([a.id]);
    expect(await db.getProperties({ credit: "infonavit" })).toEqual([]);
  });

  it("conteo por zona: solo lo que se ofrece", async () => {
    const counts = await db.getZoneCounts();
    const offered = (await db.getProperties({})).filter((p) => p.active && ["disponible", "apartada"].includes(p.status));
    const total = Object.values(counts).reduce((sum, byType) => sum + Object.values(byType).reduce((a, n) => a + n, 0), 0);
    expect(total).toBe(offered.length);
  });

  it("testimonio con origen, fecha, propiedad y video (374 y 419): lo inválido se limpia", async () => {
    const t = await db.addTestimonial({ name: "Ana", quote: "Muy bien", source: "google", testimonial_date: "2026-03-10", property_id: base.id, video_url: "https://youtu.be/abc" });
    expect(t).toMatchObject({ source: "google", testimonial_date: "2026-03-10", property_id: base.id, video_url: "https://youtu.be/abc", photo_url: null });
    const bad = await db.addTestimonial({ name: "Beto", quote: "ok", source: "tiktok", video_url: "http://inseguro.example/v.mp4", testimonial_date: "mañana" });
    expect(bad).toMatchObject({ source: "directo", video_url: null, testimonial_date: null });
    const edited = await db.updateTestimonial(t.id, { name: "Ana", quote: "Muy bien", source: "whatsapp", removePhoto: true });
    expect(edited).toMatchObject({ source: "whatsapp", photo_url: null, property_id: null });
  });

  it("la fecha del precio por m² de una zona se actualiza al cambiarlo (444)", async () => {
    const zone = await db.addZone({ name: "Zona fecha QA", price_per_m2: 1000 });
    expect(Date.parse(zone.updated_at)).toBeGreaterThan(Date.now() - 60_000);
    const updated = await db.updateZonePrice(zone.id, 1200);
    expect(updated.price_per_m2).toBe(1200);
    expect(Date.parse(updated.updated_at)).toBeGreaterThan(Date.now() - 60_000);
  });

  it("clientes: etiquetas y fecha de compra se guardan y un guardado parcial no las borra (435 y 436)", async () => {
    const client = await db.addClient({ name: "Cliente QA", type: "comprador", tags: " Inversionista, inversionista, Reubicación ", purchase_date: "2025-06-15" });
    expect(client).toMatchObject({ tags: ["inversionista", "reubicación"], purchase_date: "2025-06-15" });
    // Otra pantalla guarda el cliente sin mandar etiquetas ni fecha (p. ej. activar o desactivar): se conservan.
    const updated = await db.updateClient(client.id, { name: "Cliente QA", type: "comprador", active: false });
    expect(updated).toMatchObject({ tags: ["inversionista", "reubicación"], purchase_date: "2025-06-15", active: false });
    // El formulario sí las manda: se pueden quitar.
    const cleared = await db.updateClient(client.id, { name: "Cliente QA", type: "comprador", tags: "", purchase_date: "" });
    expect(cleared).toMatchObject({ tags: [], purchase_date: null });
  });
});

describe("modo demo: la venta pasa de «compra» a «venta» (481)", () => {
  it("una sola vez, lo guardado antes del cambio se renombra (propiedades, alertas y prospectos)", async () => {
    const { migrateOperationNames } = await import("./backend/local/shared");
    store.set("acl_local_properties", JSON.stringify([{ id: "a", operation_type: "compra" }, { id: "b", operation_type: "renta" }]));
    store.set("acl_local_property_alerts", JSON.stringify([{ id: "x", criteria: { operation_type: "compra", zone: "Centro" } }]));
    store.set("acl_local_prospectos", JSON.stringify([{ id: "y", search_criteria: { operation_type: "compra" } }, { id: "z", search_criteria: null }]));
    migrateOperationNames();
    expect(JSON.parse(store.get("acl_local_properties")).map((p) => p.operation_type)).toEqual(["venta", "renta"]);
    expect(JSON.parse(store.get("acl_local_property_alerts"))[0].criteria).toEqual({ operation_type: "venta", zone: "Centro" });
    expect(JSON.parse(store.get("acl_local_prospectos"))[0].search_criteria.operation_type).toBe("venta");
    // No vuelve a tocar nada: lo que se guarde después con «compra» ya no se reescribe aquí (la lectura lo tolera).
    store.set("acl_local_properties", JSON.stringify([{ id: "c", operation_type: "compra" }]));
    migrateOperationNames();
    expect(JSON.parse(store.get("acl_local_properties"))[0].operation_type).toBe("compra");
  });

  it("no inventa llaves que no existían", async () => {
    const { migrateOperationNames } = await import("./backend/local/shared");
    migrateOperationNames();
    expect(store.has("acl_local_properties")).toBe(false);
  });
});
