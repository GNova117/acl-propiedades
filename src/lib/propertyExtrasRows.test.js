import { describe, expect, it } from "vitest";
import { extraDetailRows } from "./propertyExtrasRows";

const t = (key) => key.split(".").pop();
const labels = (rows) => rows.map(([label]) => label);

describe("extraDetailRows", () => {
  it("una propiedad sin datos extra no saca filas", () => {
    expect(extraDetailRows({}, t)).toEqual([]);
    expect(extraDetailRows({ gated_community: false, has_elevator: null }, t)).toEqual([]);
  });
  it("saca solo lo capturado, con unidades", () => {
    const rows = extraDetailRows({ land_m2: 250, built_m2: 160, maintenance_fee: 1800, power_kva: 500, highway_distance_km: 2.5, lot_front_m: 10, gated_community: true, floor_number: 0 }, t);
    expect(labels(rows)).toEqual(["landM2", "builtM2", "lotFront", "maintenanceFee", "gatedShort", "floor", "powerKva", "highwayKm"]);
    const value = (label) => rows.find(([l]) => l === label)[1];
    expect(value("landM2")).toMatch(/250/);
    expect(value("powerKva")).toBe("500 kVA");
    expect(value("highwayKm")).toBe("2.5 km");
    expect(value("floor")).toBe(0); // planta baja es un dato
  });
  it("un «no» es un dato; un vacío no", () => {
    const rows = extraDetailRows({ has_elevator: false, pets_allowed: true, furnished: null }, t);
    expect(rows).toEqual([["elevator", "no"], ["pets", "yes"]]);
  });
  it("la fecha de disponibilidad sale escrita en el idioma", () => {
    const es = extraDetailRows({ available_from: "2027-01-15" }, t, "es")[0][1];
    const en = extraDetailRows({ available_from: "2027-01-15" }, t, "en")[0][1];
    expect(es).toMatch(/enero/i);
    expect(en).toMatch(/January/);
  });
});
