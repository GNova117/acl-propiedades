import { describe, expect, it } from "vitest";
import { CITA_KINDS, citaKind, cleanKind } from "./citaKinds";

describe("citaKind", () => {
  it("usa el tipo guardado", () => {
    for (const kind of CITA_KINDS) expect(citaKind({ kind })).toBe(kind);
  });
  it("sin tipo guardado: con propiedad es visita, sin propiedad es «otro»", () => {
    expect(citaKind({ property_id: "p1" })).toBe("visita");
    expect(citaKind({})).toBe("otro");
    expect(citaKind({ kind: "cumpleaños", property_id: "p1" })).toBe("visita");
    expect(citaKind(null)).toBe("otro");
  });
  it("cleanKind solo deja un tipo válido", () => {
    expect(cleanKind("firma")).toBe("firma");
    expect(cleanKind("nada")).toBeUndefined();
    expect(cleanKind(undefined)).toBeUndefined();
  });
});
