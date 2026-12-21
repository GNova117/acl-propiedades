import { describe, expect, it } from "vitest";
import { freeDaySuggestions, namesPreview } from "./freeDaySuggestions";

const now = new Date("2026-12-21T12:00:00");
const daysAgo = (n) => new Date(now.getTime() - n * 86400000).toISOString();

// Una ficha completa: 5 fotos, descripción larga, ubicación, precio, área, recámaras, zona, asesor, video, amenidades y plano.
const complete = (extra = {}) => ({
  type: "casa",
  status: "disponible",
  images: ["1", "2", "3", "4", "5"],
  description: "x".repeat(150),
  lat: 25.5,
  lng: -103.4,
  address: "Calle 1",
  price: 1000000,
  area_m2: 120,
  bedrooms: 3,
  bathrooms: 2,
  parking: 1,
  zone: "Centro",
  advisor_ids: ["a1"],
  videos: ["v"],
  amenities: ["alberca"],
  floor_plan_url: "plano.pdf",
  ...extra,
});

// Sin fotos ni descripción la ficha baja a 65 %: ya no cuenta como completa (80 %).
const holes = { images: [], description: "" };

describe("freeDaySuggestions", () => {
  it("prospectos sin seguimiento 7+ días, del más olvidado al más reciente", () => {
    const prospects = [
      { id: "reciente", stage: "contactado", last_contact_at: daysAgo(2) },
      { id: "diez", stage: "contactado", last_contact_at: daysAgo(10) },
      { id: "treinta", stage: "interesado", created_at: daysAgo(30) },
      { id: "con-seguimiento", stage: "contactado", last_contact_at: daysAgo(20), next_followup_at: "2026-12-30" },
      { id: "cerrado", stage: "ganado", last_contact_at: daysAgo(40) },
    ];
    const { forgotten } = freeDaySuggestions({ prospects, now });
    expect(forgotten.map((p) => p.id)).toEqual(["treinta", "diez"]);
  });

  it("fichas incompletas: del asesor, disponibles y sin naves; la más incompleta primero", () => {
    const properties = [
      complete({ id: "completa" }),
      complete({ id: "sin-fotos", ...holes }),
      complete({ id: "casi-vacia", ...holes, videos: [], amenities: [] }),
      complete({ id: "de-otro", ...holes, advisor_ids: ["a2"] }),
      complete({ id: "vendida", ...holes, status: "vendida" }),
      complete({ id: "nave", type: "nave_industrial", ...holes }),
      complete({ id: "sin-estatus", ...holes, status: undefined }),
    ];
    const { incomplete } = freeDaySuggestions({ properties, advisorId: "a1", now });
    expect(incomplete.map((e) => e.property.id)).toEqual(["casi-vacia", "sin-fotos", "sin-estatus"]);
    expect(freeDaySuggestions({ properties: [complete({ id: "solo-sin-fotos", images: [] })], advisorId: "a1", now }).incomplete).toEqual([]);
    expect(incomplete[0].percent).toBeLessThan(incomplete[1].percent);
  });

  it("la oficina (sin asesor) ve las fichas de todos", () => {
    const properties = [complete({ id: "mia", ...holes }), complete({ id: "de-otro", ...holes, advisor_ids: ["a2"] })];
    expect(freeDaySuggestions({ properties, now }).incomplete).toHaveLength(2);
  });

  it("sin nada que sugerir, isEmpty", () => {
    expect(freeDaySuggestions({ now }).isEmpty).toBe(true);
    expect(freeDaySuggestions({ properties: [complete({ id: "c" })], advisorId: "a1", now }).isEmpty).toBe(true);
  });
});

describe("namesPreview", () => {
  it("muestra los primeros y cuenta el resto", () => {
    expect(namesPreview(["Ana", "Beto", "Caro", "Dani"])).toEqual({ shown: ["Ana", "Beto"], rest: 2 });
    expect(namesPreview(["Ana", "", null])).toEqual({ shown: ["Ana"], rest: 0 });
  });
});
