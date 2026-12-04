import { describe, expect, it } from "vitest";
import { clientExtraFields, hasClientExtras, parseClientTags, saveClientWithFallback, tagCounts, upcomingFollowups, withoutClientExtras } from "./clientFollowup";

const NOW = new Date(2026, 11, 2, 9, 0, 0).getTime(); // 2 de diciembre de 2026

describe("etiquetas y campos extra", () => {
  it("etiquetas: coma, minúsculas, sin repetir, hasta 8", () => {
    expect(parseClientTags(" Inversionista, primera vivienda ,INVERSIONISTA, ")).toEqual(["inversionista", "primera vivienda"]);
    expect(parseClientTags(undefined)).toEqual([]);
  });
  it("solo manda lo que el formulario trajo (undefined = no tocar)", () => {
    expect(clientExtraFields({ name: "x" })).toEqual({});
    expect(clientExtraFields({ tags: "a, b", purchase_date: "2025-06-15" })).toEqual({ tags: ["a", "b"], purchase_date: "2025-06-15" });
    expect(clientExtraFields({ tags: [], purchase_date: "" })).toEqual({ tags: [], purchase_date: null });
    expect(clientExtraFields({ purchase_date: "15/06/2025" })).toEqual({ purchase_date: null });
  });
  it("respaldo si la base no tiene las columnas", async () => {
    const missing = (e) => e?.code === "42703";
    const calls = [];
    const run = async (row) => (calls.push(row), "tags" in row ? { error: { code: "42703" } } : { data: { ok: true } });
    expect(hasClientExtras({ tags: [] })).toBe(false);
    expect((await saveClientWithFallback({ name: "A", tags: [], purchase_date: null }, run, missing)).data).toEqual({ ok: true });
    expect(calls[1]).toEqual({ name: "A" });
    const withData = await saveClientWithFallback({ name: "A", tags: ["x"] }, async () => ({ error: { code: "42703" } }), missing);
    expect(withData.error.code).toBe("42703");
    expect(withoutClientExtras({ name: "A", tags: ["x"], purchase_date: "2025-01-01" })).toEqual({ name: "A" });
  });
  it("cuenta etiquetas, las más usadas primero", () => {
    expect(tagCounts([{ tags: ["a", "b"] }, { tags: ["b"] }, {}, null])).toEqual([{ tag: "b", count: 2 }, { tag: "a", count: 1 }]);
  });
});

describe("upcomingFollowups", () => {
  const client = (extra) => ({ id: extra.name, name: extra.name, active: true, ...extra });
  it("incluye cumpleaños y aniversarios de los próximos días, ordenados, con edad o años", () => {
    const list = upcomingFollowups(
      [
        client({ name: "Ana", fecha_nacimiento: "1990-12-05" }), // en 3 días, 36 años
        client({ name: "Beto", purchase_date: "2023-12-02" }), // hoy, 3 años
        client({ name: "Cata", fecha_nacimiento: "1985-12-30" }), // en 28 días: fuera
        client({ name: "Dani", purchase_date: "2025-12-10" }), // en 8 días, 1 año
      ],
      { now: NOW, days: 14 },
    );
    expect(list.map((f) => [f.client.name, f.kind, f.daysAway, f.years])).toEqual([
      ["Beto", "aniversario", 0, 3],
      ["Ana", "cumpleanos", 3, 36],
      ["Dani", "aniversario", 8, 1],
    ]);
    expect(list[0].on).toBe("2026-12-02");
  });
  it("cruza el fin de año", () => {
    const list = upcomingFollowups([client({ name: "Eva", fecha_nacimiento: "2000-01-03" })], { now: new Date(2026, 11, 28, 9).getTime(), days: 14 });
    expect(list[0]).toMatchObject({ daysAway: 6, years: 27, on: "2027-01-03" });
  });
  it("29 de febrero se celebra el 28 en años sin bisiesto", () => {
    const list = upcomingFollowups([client({ name: "Fer", fecha_nacimiento: "2000-02-29" })], { now: new Date(2027, 1, 20, 9).getTime(), days: 14 });
    expect(list[0]).toMatchObject({ daysAway: 8, years: 27, on: "2027-02-28" });
  });
  it("ignora inactivos, sin fecha, fechas raras y aniversarios de 0 años", () => {
    const list = upcomingFollowups(
      [
        client({ name: "Gus", active: false, fecha_nacimiento: "1990-12-03" }),
        client({ name: "Hugo" }),
        client({ name: "Ivo", fecha_nacimiento: "no es fecha" }),
        client({ name: "Jaz", purchase_date: "2026-12-03" }),
      ],
      { now: NOW, days: 14 },
    );
    expect(list).toEqual([]);
    expect(upcomingFollowups(undefined, { now: NOW })).toEqual([]);
  });
});
