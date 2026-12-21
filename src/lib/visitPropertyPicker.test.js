import { describe, expect, it } from "vitest";
import { filterVisitProperties, propertyLabel, todaysVisitCitas } from "./visitPropertyPicker";

const props = [
  { id: "1", code: "ACL-010", title: "Casa en Senderos", zone: "Senderos", address: "Av. Senderos 120", advisor_ids: ["a2"] },
  { id: "2", code: "ACL-002", title: "Departamento Torreón Jardín", zone: "Torreón Jardín", address: "Calle Ébano 5", advisor_ids: ["a1"] },
  { id: "3", code: "ACL-101", title: "Terreno La Rosita", zone: "La Rosita", address: "", advisor_ids: [] },
  { id: "4", code: "", title: "Bodega Centro", zone: "Centro", address: "Morelos 300", advisor_ids: ["a1"] },
];
const ids = (list) => list.map((p) => p.id);

describe("propertyLabel", () => {
  it("junta código y título; sin código, solo el título", () => {
    expect(propertyLabel(props[0])).toBe("ACL-010 · Casa en Senderos");
    expect(propertyLabel(props[3])).toBe("Bodega Centro");
    expect(propertyLabel(null)).toBe("");
  });
});

describe("filterVisitProperties", () => {
  it("sin texto: todas, las del asesor primero y luego por código", () => {
    expect(ids(filterVisitProperties(props, "", { advisorId: "a1" }))).toEqual(["2", "4", "1", "3"]);
    expect(ids(filterVisitProperties(props, ""))).toEqual(["2", "1", "3", "4"]);
  });

  it("busca por colonia y dirección sin importar acentos ni mayúsculas", () => {
    expect(ids(filterVisitProperties(props, "torreon"))).toEqual(["2"]);
    expect(ids(filterVisitProperties(props, "EBANO"))).toEqual(["2"]);
    expect(ids(filterVisitProperties(props, "rosita"))).toEqual(["3"]);
  });

  it("cada palabra debe aparecer, en cualquier orden y en cualquier dato", () => {
    expect(ids(filterVisitProperties(props, "senderos casa"))).toEqual(["1"]);
    expect(ids(filterVisitProperties(props, "senderos depa"))).toEqual([]);
  });

  it("lo escrito en el código va antes que las propias; basta el número", () => {
    const mix = [
      { id: "mia", code: "ACL-300", title: "Casa", address: "Calle 101", advisor_ids: ["a1"] },
      { id: "codigo", code: "ACL-101", title: "Terreno", advisor_ids: [] },
    ];
    expect(ids(filterVisitProperties(mix, "101", { advisorId: "a1" }))).toEqual(["codigo", "mia"]);
    expect(ids(filterVisitProperties(props, "acl-1"))).toEqual(["3"]);
    expect(ids(filterVisitProperties(props, "acl 010"))).toEqual(["1"]);
  });

  it("respeta el límite e ignora entradas vacías", () => {
    expect(filterVisitProperties([...props, null, {}], "", { limit: 2 })).toHaveLength(2);
    expect(filterVisitProperties(null, "x")).toEqual([]);
  });
});

describe("todaysVisitCitas", () => {
  const now = new Date();
  now.setHours(12, 0, 0, 0);
  const today = now.toLocaleDateString("en-CA");
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);

  it("solo las de hoy con propiedad y pendientes, por hora y las de todo el día al final", () => {
    const citas = [
      { id: "tarde", fecha: today, hora: "17:00", property_id: "1" },
      { id: "todo-el-dia", fecha: today, hora: null, property_id: "2" },
      { id: "temprano", fecha: today, hora: "09:30", property_id: "3", status: "confirmada" },
      { id: "sin-propiedad", fecha: today, hora: "10:00" },
      { id: "cancelada", fecha: today, hora: "11:00", property_id: "1", status: "cancelada" },
      { id: "realizada", fecha: today, hora: "08:00", property_id: "1", status: "realizada" },
      { id: "solicitud", fecha: today, hora: "13:00", property_id: "1", status: "solicitada" },
      { id: "manana", fecha: tomorrow.toLocaleDateString("en-CA"), hora: "09:00", property_id: "1" },
    ];
    expect(todaysVisitCitas(citas, now).map((c) => c.id)).toEqual(["temprano", "tarde", "todo-el-dia"]);
  });

  it("sin citas no truena", () => {
    expect(todaysVisitCitas(undefined, now)).toEqual([]);
  });
});
