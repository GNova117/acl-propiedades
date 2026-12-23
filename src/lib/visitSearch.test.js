import { describe, expect, it } from "vitest";
import { visitMatches } from "./visitSearch";

const visit = {
  prospect_name: "María José Pérez",
  prospect_phone: "871 123-4567",
  comments: "Le gustó la cocina; pidió ver la recámara principal otra vez",
  looking_for: "3 recámaras con jardín",
};

describe("visitMatches", () => {
  it("sin búsqueda, toda visita cuenta", () => {
    expect(visitMatches(visit, "")).toBe(true);
    expect(visitMatches(visit, "   ")).toBe(true);
  });

  it("encuentra por nombre sin acentos ni mayúsculas", () => {
    expect(visitMatches(visit, "maria perez")).toBe(true);
    expect(visitMatches(visit, "PÉREZ")).toBe(true);
  });

  it("encuentra por teléfono con o sin espacios y guiones", () => {
    expect(visitMatches(visit, "8711234567")).toBe(true);
    expect(visitMatches(visit, "123-4567")).toBe(true);
  });

  it("encuentra por la propiedad, el comentario o lo que busca", () => {
    expect(visitMatches(visit, "acl-1001", "ACL-1001 · Casa en Senderos")).toBe(true);
    expect(visitMatches(visit, "senderos", "ACL-1001 · Casa en Senderos")).toBe(true);
    expect(visitMatches(visit, "cocina")).toBe(true);
    expect(visitMatches(visit, "jardin")).toBe(true);
  });

  it("cada palabra debe aparecer: si una no está, no coincide", () => {
    expect(visitMatches(visit, "maria fuentes", "ACL-1001 · Casa en Senderos")).toBe(false);
  });

  it("una visita sin datos de contacto no truena", () => {
    expect(visitMatches({}, "algo")).toBe(false);
    expect(visitMatches({}, "")).toBe(true);
  });
});
