import { describe, expect, it } from "vitest";
import { fromLocalInput, formatOpenHouse, googleCalendarUrl, openHouseFields, openHouseInProgress, toLocalInput, upcomingOpenHouses, validateOpenHouse } from "./openHouses";

const NOW = new Date("2026-12-10T12:00:00Z").getTime();
const h = (hours) => new Date(NOW + hours * 3600e3).toISOString();

describe("validateOpenHouse (371)", () => {
  it("acepta un horario normal a futuro", () => {
    expect(validateOpenHouse({ starts_at: h(24), ends_at: h(28) }, NOW)).toBe("");
  });
  it("rechaza lo incompleto, invertido, muy largo, pasado o con nota larga", () => {
    expect(validateOpenHouse({ ends_at: h(2) }, NOW)).toBe("start_required");
    expect(validateOpenHouse({ starts_at: h(1) }, NOW)).toBe("end_required");
    expect(validateOpenHouse({ starts_at: h(3), ends_at: h(2) }, NOW)).toBe("end_before_start");
    expect(validateOpenHouse({ starts_at: h(1), ends_at: h(14) }, NOW)).toBe("too_long");
    expect(validateOpenHouse({ starts_at: h(-5), ends_at: h(-2) }, NOW)).toBe("past");
    expect(validateOpenHouse({ starts_at: h(1), ends_at: h(2), notes: "x".repeat(201) }, NOW)).toBe("notes_long");
  });
  it("una en curso todavía vale", () => {
    expect(validateOpenHouse({ starts_at: h(-1), ends_at: h(2) }, NOW)).toBe("");
  });
});

describe("upcomingOpenHouses", () => {
  it("quita las pasadas y ordena por inicio", () => {
    const list = [
      { id: "tarde", starts_at: h(48), ends_at: h(50) },
      { id: "pasada", starts_at: h(-10), ends_at: h(-8) },
      { id: "en-curso", starts_at: h(-1), ends_at: h(1) },
      { id: "pronto", starts_at: h(5), ends_at: h(7) },
      { id: "rota", starts_at: "x", ends_at: "y" },
    ];
    expect(upcomingOpenHouses(list, NOW).map((x) => x.id)).toEqual(["en-curso", "pronto", "tarde"]);
    expect(upcomingOpenHouses(null, NOW)).toEqual([]);
  });
  it("sabe cuál está en curso", () => {
    expect(openHouseInProgress({ starts_at: h(-1), ends_at: h(1) }, NOW)).toBe(true);
    expect(openHouseInProgress({ starts_at: h(1), ends_at: h(2) }, NOW)).toBe(false);
  });
});

describe("formato y enlaces", () => {
  it("escribe el día y el horario", () => {
    const text = formatOpenHouse({ starts_at: "2026-12-13T16:00:00Z", ends_at: "2026-12-13T20:00:00Z" }, "es-MX");
    expect(text).toMatch(/diciembre/);
    expect(text).toContain("–");
  });
  it("arma el enlace de Google Calendar", () => {
    const url = googleCalendarUrl({ starts_at: "2026-12-13T16:00:00Z", ends_at: "2026-12-13T20:00:00Z", notes: "Portón azul" }, { title: "Casa abierta", location: "Calle 1" });
    expect(url).toContain("calendar.google.com/calendar/render");
    expect(url).toContain("dates=20261213T160000Z%2F20261213T200000Z");
    expect(url).toContain("text=Casa+abierta");
  });
  it("convierte hacia y desde el campo de fecha y hora", () => {
    const iso = "2026-12-13T16:30:00.000Z";
    expect(fromLocalInput(toLocalInput(iso))).toBe(iso);
    expect(toLocalInput("nada")).toBe("");
    expect(fromLocalInput("")).toBe("");
  });
  it("normaliza lo que se guarda", () => {
    expect(openHouseFields({ property_id: "p1", starts_at: "2026-12-13T16:00:00Z", ends_at: "2026-12-13T18:00:00Z", notes: "  " })).toEqual({
      property_id: "p1", starts_at: "2026-12-13T16:00:00.000Z", ends_at: "2026-12-13T18:00:00.000Z", notes: null,
    });
  });
});
