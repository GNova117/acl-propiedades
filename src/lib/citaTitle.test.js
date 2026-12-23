import { describe, expect, it } from "vitest";
import { autoCitaTitle } from "./citaTitle";

const strings = {
  "agenda.autoTitle": "{{kind}}: {{subject}}",
  "agenda.autoTitleOther": "Cita",
  "agenda.kind.visita": "Visita",
  "agenda.kind.firma": "Firma",
  "prospects.schedulePrefill.meeting": "Cita con {{name}}",
};
const t = (key, vars = {}) => (strings[key] ?? key).replace(/\{\{(\w+)\}\}/g, (_, name) => vars[name] ?? "");

describe("autoCitaTitle", () => {
  it("sin propiedad ni persona no propone nada", () => {
    expect(autoCitaTitle({ kind: "visita", propertyTitle: "", name: "  " }, t)).toBe("");
  });

  it("una visita lleva la propiedad y, si la hay, la persona", () => {
    expect(autoCitaTitle({ kind: "visita", propertyTitle: "Casa en Senderos" }, t)).toBe("Visita: Casa en Senderos");
    expect(autoCitaTitle({ kind: "visita", propertyTitle: "Casa en Senderos", name: "Ana López" }, t)).toBe("Visita: Casa en Senderos · Ana López");
  });

  it("los demás tipos usan su nombre", () => {
    expect(autoCitaTitle({ kind: "firma", name: "Ana López" }, t)).toBe("Firma: Ana López");
  });

  it("«Otro» con solo la persona dice «Cita con …»", () => {
    expect(autoCitaTitle({ kind: "otro", name: "Ana López" }, t)).toBe("Cita con Ana López");
    expect(autoCitaTitle({ kind: "otro", propertyTitle: "Casa en Senderos", name: "Ana" }, t)).toBe("Cita: Casa en Senderos · Ana");
  });
});
