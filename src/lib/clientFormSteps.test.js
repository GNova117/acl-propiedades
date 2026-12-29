import { describe, expect, it } from "vitest";
import {
  clientFormSteps,
  clientFormToRecord,
  composeDomicilio,
  draftableForm,
  furthestReachableStep,
  isValidPhone,
  isValidRegistroPatronal,
  prefillNameParts,
  recordToClientForm,
  requiredFormKeys,
  stepIndexOfField,
  stepsWithErrors,
  validateClientForm,
  validateClientStep,
} from "./clientFormSteps";

const NOW = new Date("2026-12-14T12:00:00").getTime();

// Un comprador con INFONAVIT con todo capturado.
const completo = {
  name: "Manuel Alejandro Chacón Orta",
  type: "comprador",
  phone: "871 555 0101",
  email: "manuel@correo.mx",
  financiamiento: "infonavit",
  dh_apellido_paterno: "CHACÓN",
  dh_apellido_materno: "ORTA",
  dh_nombres: "MANUEL ALEJANDRO",
  fecha_nacimiento: "1990-05-17",
  estado_civil: "Casado",
  rfc: "CAOM900517AB1",
  curp: "CAOM900517HCLHRN05",
  identificacion_oficial: "1234567890123",
  dh_calle_numero: "AV. JUÁREZ 123",
  dh_colonia: "CENTRO",
  dh_municipio: "TORREÓN",
  dh_estado: "COAHUILA",
  dh_codigo_postal: "27000",
  dh_telefono_casa: "",
  nss: "12345678901",
  contrasena_portal: "Clave-1",
  razon_social_nombre: "AUTOMOTRIZ ELFER",
  razon_social_tipo: "S.A. de C.V.",
  registro_patronal: "A4081503104",
  tel_empresa: "871 712 3456",
  referencia1_nombre: "Ana López",
  referencia1_telefono: "8711112222",
  referencia1_correo: "",
  referencia1_direccion: "Calle 1",
  referencia2_nombre: "Luis Pérez",
  referencia2_telefono: "8713334444",
  referencia2_correo: "luis@correo.mx",
  referencia2_direccion: "Calle 2",
};

describe("clientFormSteps", () => {
  it("el comprador captura por pasos y el NSS y la contraseña van en pasos distintos", () => {
    expect(clientFormSteps({ type: "comprador" }).map((s) => s.key)).toEqual(["basicos", "personales", "domicilio", "nss", "contrasena", "empresa", "referencias", "seguimiento"]);
  });

  it("el vendedor no ve la empresa, pero sí NSS, contraseña y referencias; «ambos» ve todo", () => {
    expect(clientFormSteps({ type: "vendedor" }).map((s) => s.key)).toEqual(["basicos", "personales", "domicilio", "nss", "contrasena", "referencias", "venta", "seguimiento"]);
    expect(clientFormSteps({ type: "ambos" }).map((s) => s.key)).toContain("venta");
    expect(clientFormSteps({ type: "ambos" }).map((s) => s.key)).toContain("contrasena");
  });

  it("los pasos del expediente salen con cualquier financiamiento, no solo con INFONAVIT", () => {
    for (const financiamiento of ["", "infonavit", "fovissste", "bancario", "contado"]) {
      expect(clientFormSteps({ type: "comprador", financiamiento }).map((s) => s.key)).toEqual(expect.arrayContaining(["nss", "contrasena", "empresa"]));
    }
  });

  it("ubica cada campo en su paso", () => {
    const steps = clientFormSteps({ type: "comprador" });
    expect(stepIndexOfField(steps, "name")).toBe(0);
    expect(stepIndexOfField(steps, "curp")).toBe(1);
    expect(stepIndexOfField(steps, "dh_codigo_postal")).toBe(2);
    expect(stepIndexOfField(steps, "contrasena_portal")).toBe(4);
    expect(stepIndexOfField(steps, "numero_credito")).toBeNull();
  });
});

describe("obligatorios", () => {
  it("con INFONAVIT: NSS, contraseña, la empresa completa (con registro patronal) y las referencias", () => {
    const keys = requiredFormKeys({ type: "comprador", financiamiento: "infonavit" });
    expect(keys).toEqual(expect.arrayContaining(["nss", "contrasena_portal", "razon_social_nombre", "razon_social_tipo", "registro_patronal", "tel_empresa", "referencia1_nombre", "referencia2_direccion"]));
    expect(keys).not.toContain("referencia1_correo");
    expect(keys).not.toContain("dh_apellido_materno");
    expect(keys).not.toContain("dh_telefono_casa");
  });

  it("con otro crédito: empresa y referencias sí, NSS, contraseña y registro patronal no", () => {
    const keys = requiredFormKeys({ type: "comprador", financiamiento: "bancario" });
    expect(keys).toEqual(expect.arrayContaining(["razon_social_nombre", "tel_empresa", "referencia1_nombre"]));
    expect(keys).not.toEqual(expect.arrayContaining(["nss"]));
    expect(keys).not.toContain("contrasena_portal");
    expect(keys).not.toContain("registro_patronal");
  });

  it("de contado no se exige NSS, contraseña ni la empresa, pero sí su teléfono y las referencias", () => {
    const keys = requiredFormKeys({ type: "comprador", financiamiento: "contado" });
    expect(keys.filter((k) => ["nss", "contrasena_portal", "razon_social_nombre", "registro_patronal"].includes(k))).toEqual([]);
    expect(keys).toEqual(expect.arrayContaining(["tel_empresa", "referencia1_nombre", "referencia2_telefono"]));
  });

  it("el vendedor con INFONAVIT: NSS, contraseña, referencias y número de crédito; nada de la empresa", () => {
    const keys = requiredFormKeys({ type: "vendedor", financiamiento: "infonavit" });
    expect(keys).toEqual(expect.arrayContaining(["nss", "contrasena_portal", "referencia1_nombre", "referencia2_telefono", "numero_credito"]));
    expect(keys).not.toContain("tel_empresa");
    expect(keys).not.toContain("razon_social_nombre");
  });
});

describe("validateClientForm", () => {
  it("un comprador completo no tiene errores", () => {
    expect(validateClientForm(completo, { now: NOW })).toEqual({});
  });

  it("marca lo vacío como obligatorio y el primer error es el primer campo del formulario", () => {
    const errors = validateClientForm({ type: "comprador", financiamiento: "infonavit" }, { now: NOW });
    expect(Object.keys(errors)[0]).toBe("name");
    expect(errors.nss).toBe("required");
    expect(errors.contrasena_portal).toBe("required");
    expect(errors.dh_calle_numero).toBe("required");
  });

  it("la contraseña ya guardada cuenta aunque no se haya mostrado en pantalla", () => {
    expect(validateClientForm({ ...completo, contrasena_portal: "" }, { now: NOW, passwordSaved: true })).toEqual({});
    expect(validateClientForm({ ...completo, contrasena_portal: "" }, { now: NOW })).toEqual({ contrasena_portal: "required" });
  });

  it("revisa el formato de lo capturado", () => {
    const errors = validateClientForm(
      { ...completo, tel_empresa: "2323", registro_patronal: "AEL820331SD7", nss: "123", dh_codigo_postal: "270", rfc: "XYZ", fecha_nacimiento: "2999-01-01", referencia2_correo: "luis@" },
      { now: NOW },
    );
    expect(errors).toEqual({ tel_empresa: "phone", registro_patronal: "registroPatronal", nss: "nss", dh_codigo_postal: "cp", rfc: "rfc", fecha_nacimiento: "date", referencia2_correo: "email" });
  });

  it("un dato opcional con formato malo también se marca (aunque no sea obligatorio)", () => {
    expect(validateClientForm({ ...completo, financiamiento: "contado", registro_patronal: "AEL820331SD7" }, { now: NOW })).toEqual({ registro_patronal: "registroPatronal" });
  });

  it("solo los errores del paso pedido", () => {
    const form = { ...completo, phone: "", curp: "" };
    expect(validateClientStep(form, 0, { now: NOW })).toEqual({ phone: "required" });
    expect(validateClientStep(form, 1, { now: NOW })).toEqual({ curp: "required" });
    expect(validateClientStep(form, 2, { now: NOW })).toEqual({});
  });

  it("no se puede llegar más allá del primer paso incompleto", () => {
    expect(furthestReachableStep({ ...completo, dh_colonia: "" }, { now: NOW })).toBe(2);
    expect(furthestReachableStep(completo, { now: NOW })).toBe(clientFormSteps(completo).length - 1);
    const steps = clientFormSteps(completo);
    expect(stepsWithErrors(steps, { tel_empresa: "phone", name: "required" })).toEqual([0, 5]);
  });
});

describe("formatos", () => {
  it("teléfono: 10 dígitos con lada; acepta +52, espacios y extensión", () => {
    for (const ok of ["8711234567", "871 123 4567", "+52 871 555 0199", "(871) 123-4567 ext. 12"]) expect(isValidPhone(ok), ok).toBe(true);
    for (const bad of ["2323", "871123456", "87112345678"]) expect(isValidPhone(bad), bad).toBe(false);
  });

  it("registro patronal: 11 caracteres, el primero letra o número y los demás dígitos (un RFC no pasa)", () => {
    for (const ok of ["A4081503104", "32123456789", "a40-8150310 4"]) expect(isValidRegistroPatronal(ok), ok).toBe(true);
    for (const bad of ["AEL820331SD7", "A408150310", "AB081503104", "A40815031045"]) expect(isValidRegistroPatronal(bad), bad).toBe(false);
  });
});

describe("del cliente guardado al formulario y de vuelta", () => {
  it("parte el nombre completo en apellidos y nombre(s) si aún no se capturaron", () => {
    expect(prefillNameParts({ name: "Manuel Alejandro Chacon Orta" })).toMatchObject({ dh_nombres: "MANUEL ALEJANDRO", dh_apellido_paterno: "CHACON", dh_apellido_materno: "ORTA" });
    const yaCapturado = { name: "Manuel Alejandro Chacon Orta", dh_nombres: "MANUEL", dh_apellido_paterno: "", dh_apellido_materno: "" };
    expect(prefillNameParts(yaCapturado)).toBe(yaCapturado);
  });

  it("separa la razón social guardada en nombre y tipo", () => {
    expect(recordToClientForm({ name: "Ana", razon_social: "AUTOMOTRIZ ELFER, S.A. DE C.V." })).toMatchObject({ razon_social_nombre: "AUTOMOTRIZ ELFER", razon_social_tipo: "S.A. de C.V." });
    expect(recordToClientForm({ name: "Ana", razon_social: "AUTOMOTRIZ ELFER" })).toMatchObject({ razon_social_nombre: "AUTOMOTRIZ ELFER", razon_social_tipo: "" });
  });

  it("al guardar: razón social completa, domicilio armado y la identificación del derechohabiente copiada de los datos personales", () => {
    const record = clientFormToRecord({ ...completo, rfc: "caom900517ab1", nss: "123-456-789 01", registro_patronal: "a408150310-4" });
    expect(record.razon_social).toBe("AUTOMOTRIZ ELFER, S.A. DE C.V.");
    expect(record.domicilio).toBe("AV. JUÁREZ 123, CENTRO, TORREÓN, COAHUILA, C.P. 27000");
    expect(record).toMatchObject({ rfc: "CAOM900517AB1", dh_rfc: "CAOM900517AB1", dh_curp: completo.curp, dh_telefono_celular: "871 555 0101", dh_telefono_trabajo: "871 712 3456", nss: "12345678901", registro_patronal: "A4081503104" });
    expect(record).not.toHaveProperty("razon_social_nombre");
    expect(record).not.toHaveProperty("razon_social_tipo");
  });

  it("sin domicilio por partes se respeta el que ya tenía", () => {
    expect(clientFormToRecord({ domicilio: "Calle vieja 1, Torreón" }).domicilio).toBe("Calle vieja 1, Torreón");
    expect(composeDomicilio({ dh_calle_numero: "CALLE 1", dh_codigo_postal: "27000" })).toBe("CALLE 1, C.P. 27000");
  });

  it("el borrador del navegador nunca lleva la contraseña del portal", () => {
    expect(draftableForm({ name: "Ana", contrasena_portal: "secreta" })).toEqual({ name: "Ana" });
  });
});
