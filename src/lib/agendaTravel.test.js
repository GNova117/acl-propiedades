import { describe, expect, it } from "vitest";
import { OTHER_ZONE_MIN, SAME_ZONE_MIN, travelConflicts, travelMinutes } from "./agendaTravel";

const zones = { a: "Senderos", b: "Las Villas", c: "senderos" };
const zoneOf = (cita) => zones[cita.zoneKey] ?? null;
const cita = (extra) => ({ id: "x", advisor_id: "ase", fecha: "2026-12-10", hora: "10:00", duracion_min: 60, status: "confirmada", ...extra });

describe("travelMinutes", () => {
  it("misma zona (sin importar acentos o mayúsculas), otra zona, o no se sabe", () => {
    expect(travelMinutes("Senderos", "senderos")).toBe(SAME_ZONE_MIN);
    expect(travelMinutes("Senderos", "Las Villas")).toBe(OTHER_ZONE_MIN);
    expect(travelMinutes("Senderos", "")).toBeNull();
    expect(travelMinutes(null, "Senderos")).toBeNull();
  });
});

describe("travelConflicts", () => {
  const nueva = cita({ id: "nueva", hora: "11:00", zoneKey: "a" });
  it("avisa si la cita anterior termina en otra zona con menos tiempo del necesario", () => {
    const anterior = cita({ id: "ant", hora: "10:00", zoneKey: "b" }); // termina 11:00 → hueco 0 < 30
    const out = travelConflicts(nueva, [anterior], zoneOf);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ position: "before", gapMin: 0, needMin: OTHER_ZONE_MIN });
  });
  it("no avisa si alcanza el tiempo o si es la misma zona con hueco suficiente", () => {
    expect(travelConflicts(nueva, [cita({ id: "ant", hora: "09:00", zoneKey: "b" })], zoneOf)).toEqual([]); // hueco 60
    expect(travelConflicts(nueva, [cita({ id: "ant", hora: "09:45", duracion_min: 60, zoneKey: "c" })], zoneOf)).toEqual([]); // misma zona, hueco 15 ≥ 10
  });
  it("también mira la cita siguiente", () => {
    const siguiente = cita({ id: "sig", hora: "12:10", zoneKey: "b" }); // la nueva termina 12:00 → hueco 10 < 30
    const out = travelConflicts(nueva, [siguiente], zoneOf);
    expect(out[0]).toMatchObject({ position: "after", gapMin: 10 });
  });
  it("ignora otras fechas, otros asesores, canceladas, sin hora y zonas desconocidas", () => {
    const otras = [
      cita({ id: "1", fecha: "2026-12-11", hora: "10:00", zoneKey: "b" }),
      cita({ id: "2", advisor_id: "otro", hora: "10:00", zoneKey: "b" }),
      cita({ id: "3", status: "cancelada", hora: "10:00", zoneKey: "b" }),
      cita({ id: "4", hora: null, zoneKey: "b" }),
      cita({ id: "5", hora: "10:00", zoneKey: "zzz" }),
    ];
    expect(travelConflicts(nueva, otras, zoneOf)).toEqual([]);
  });
  it("sin hora o sin asesor no hay nada que revisar", () => {
    expect(travelConflicts(cita({ hora: "" }), [cita({})], zoneOf)).toEqual([]);
    expect(travelConflicts(cita({ advisor_id: "" }), [cita({})], zoneOf)).toEqual([]);
  });
});
