import { describe, expect, it } from "vitest";
import { expedienteStatus } from "./clientExpedienteStatus";

// Un vendedor con todo lo obligatorio (ver requiredClientKeys): datos básicos y 2 referencias personales.
const full = {
  type: "vendedor",
  name: "Ana Pérez",
  fecha_nacimiento: "1990-01-01",
  estado_civil: "Soltero",
  domicilio: "Calle 1",
  referencia1_nombre: "Luis",
  referencia1_telefono: "8711111111",
  referencia2_nombre: "Rosa",
  referencia2_telefono: "8712222222",
};

describe("expedienteStatus", () => {
  it("completo → verde", () => {
    const s = expedienteStatus(full);
    expect(s.level).toBe("ok");
    expect(s.missing).toEqual([]);
    expect(s.filled).toBe(s.total);
  });
  it("faltan uno o dos datos → amarillo, con sus etiquetas", () => {
    const s = expedienteStatus({ ...full, fecha_nacimiento: "", domicilio: " " });
    expect(s.level).toBe("mid");
    expect(s.missing.map((m) => m.label)).toEqual(["Fecha de nacimiento", "Domicilio"]);
  });
  it("el comprador además debe dar teléfono, RFC, CURP y teléfono de su empresa", () => {
    const s = expedienteStatus({ ...full, type: "comprador" });
    expect(s.missing.map((m) => m.key)).toEqual(["phone", "rfc", "curp", "tel_empresa"]);
  });
  it("faltan muchos → rojo", () => {
    expect(expedienteStatus({ name: "Ana", type: "vendedor" }).level).toBe("low");
  });
  it("con INFONAVIT también se exigen número de crédito, NSS y contraseña, de comprador y vendedor", () => {
    for (const type of ["comprador", "vendedor"]) {
      const s = expedienteStatus({ ...full, type, financiamiento: "infonavit" });
      expect(s.missing.map((m) => m.key)).toEqual(expect.arrayContaining(["numero_credito", "nss", "contrasena_portal"]));
    }
  });
  it("sin datos del cliente no truena", () => {
    expect(expedienteStatus(null).level).toBe("low");
  });
});
