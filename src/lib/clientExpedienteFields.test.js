import { describe, expect, it } from "vitest";
import { clientSheetData, clientSheetSections, hasClientValue, missingRequiredClient, requiredClientKeys, requiredExpedienteKeys, CLIENT_BASIC_REQUIRED_KEYS, CLIENT_EXPEDIENTE_KEYS } from "./clientExpedienteFields";

describe("clientSheetSections", () => {
  it("un vendedor solo tiene la sección de datos del cliente (sin empresa ni referencias)", () => {
    const sections = clientSheetSections({ type: "vendedor" });
    expect(sections).toHaveLength(1);
    expect(sections[0].key).toBe("cliente");
  });

  it("un comprador incluye identificación del derechohabiente, empresa y referencias como secciones opcionales", () => {
    const sections = clientSheetSections({ type: "comprador" });
    expect(sections.map((s) => s.key)).toEqual(["cliente", "derechohabiente", "empresa", "referencias"]);
    expect(sections.find((s) => s.key === "empresa").optional).toBe(true);
    expect(sections.find((s) => s.key === "derechohabiente").optional).toBe(true);
  });

  it("la sección de datos del cliente incluye los campos de crédito solo si no es vendedor", () => {
    const compradorFields = clientSheetSections({ type: "comprador" })[0].fields.map((f) => f.key);
    expect(compradorFields).toContain("nss");
    const vendedorFields = clientSheetSections({ type: "vendedor" })[0].fields.map((f) => f.key);
    expect(vendedorFields).not.toContain("nss");
    expect(vendedorFields).toContain("numero_credito");
  });
});

describe("clientSheetData", () => {
  it("deriva el rol legible a partir del tipo de cliente", () => {
    expect(clientSheetData({ type: "comprador" }).rol).toBe("Comprador");
    expect(clientSheetData({ type: "ambos" }).rol).toBe("Comprador y vendedor");
  });

  it("conserva el resto de los datos del cliente intactos", () => {
    const data = clientSheetData({ type: "vendedor", name: "Ana" });
    expect(data.name).toBe("Ana");
  });
});

const REFERENCIAS = ["referencia1_nombre", "referencia1_telefono", "referencia1_direccion", "referencia2_nombre", "referencia2_telefono", "referencia2_direccion"];

describe("requiredExpedienteKeys", () => {
  it("de contado (o sin elegir) no se exige nada del expediente de crédito", () => {
    expect(requiredExpedienteKeys({ type: "comprador", financiamiento: "" })).toEqual([]);
    expect(requiredExpedienteKeys({ type: "ambos", financiamiento: "contado" })).toEqual([]);
  });

  it("con INFONAVIT el comprador debe dar NSS, contraseña del portal, la empresa completa y las referencias", () => {
    expect(requiredExpedienteKeys({ type: "comprador", financiamiento: "infonavit" })).toEqual(["nss", "contrasena_portal", "razon_social", "registro_patronal", "tel_empresa", ...REFERENCIAS]);
  });

  it("con otro crédito el comprador debe dar la empresa (sin registro patronal) y las referencias", () => {
    expect(requiredExpedienteKeys({ type: "comprador", financiamiento: "fovissste" })).toEqual(["razon_social", "tel_empresa", ...REFERENCIAS]);
    expect(requiredExpedienteKeys({ type: "comprador", financiamiento: "bancario" })).toEqual(["razon_social", "tel_empresa", ...REFERENCIAS]);
  });

  it("con INFONAVIT el vendedor debe dar el número de crédito", () => {
    expect(requiredExpedienteKeys({ type: "vendedor", financiamiento: "infonavit" })).toEqual(["numero_credito"]);
    expect(requiredExpedienteKeys({ type: "vendedor", financiamiento: "bancario" })).toEqual([]);
  });

  it("un cliente «ambos» con INFONAVIT debe dar lo del comprador y el número de crédito", () => {
    expect(requiredExpedienteKeys({ type: "ambos", financiamiento: "infonavit" }).slice(0, 2)).toEqual(["nss", "contrasena_portal"]);
    expect(requiredExpedienteKeys({ type: "ambos", financiamiento: "infonavit" }).at(-1)).toBe("numero_credito");
  });
});

describe("datos básicos obligatorios", () => {
  it("nombre, teléfono, correo, financiamiento, nombre separado, datos personales y domicilio por partes, con cualquier tipo", () => {
    expect(CLIENT_BASIC_REQUIRED_KEYS).toEqual([
      "name", "phone", "email", "financiamiento", "dh_apellido_paterno", "dh_nombres",
      "fecha_nacimiento", "estado_civil", "rfc", "curp", "identificacion_oficial",
      "dh_calle_numero", "dh_colonia", "dh_municipio", "dh_estado", "dh_codigo_postal",
    ]);
    for (const type of ["comprador", "vendedor", "ambos"]) {
      expect(requiredClientKeys({ type, financiamiento: "contado" })).toEqual(CLIENT_BASIC_REQUIRED_KEYS);
    }
  });

  it("con INFONAVIT se suman los datos de crédito, después de los básicos", () => {
    expect(requiredClientKeys({ type: "comprador", financiamiento: "infonavit" }).slice(0, CLIENT_BASIC_REQUIRED_KEYS.length + 2)).toEqual([...CLIENT_BASIC_REQUIRED_KEYS, "nss", "contrasena_portal"]);
  });
});

describe("missingRequiredClient", () => {
  const basicos = {
    name: "Ana", phone: "8711234567", email: "a@b.mx", financiamiento: "contado", dh_apellido_paterno: "LÓPEZ", dh_nombres: "ANA",
    fecha_nacimiento: "1990-01-01", estado_civil: "Soltero", rfc: "XAXX010101000", curp: "XEXX010101HNEXXXA4", identificacion_oficial: "123",
    dh_calle_numero: "CALLE 1", dh_colonia: "CENTRO", dh_municipio: "TORREÓN", dh_estado: "COAHUILA", dh_codigo_postal: "27000",
  };

  it("un cliente vacío debe todo, empezando por el nombre", () => {
    expect(missingRequiredClient({ type: "comprador" })).toEqual(CLIENT_BASIC_REQUIRED_KEYS);
  });

  it("lista lo que falta y no cuenta los espacios como dato", () => {
    expect(missingRequiredClient({ type: "comprador", ...basicos, email: "  ", curp: "" })).toEqual(["email", "curp"]);
  });

  it("con INFONAVIT también pide lo de crédito", () => {
    const client = { type: "vendedor", ...basicos, financiamiento: "infonavit", numero_credito: "" };
    expect(missingRequiredClient(client)).toEqual(["numero_credito"]);
  });

  it("la contraseña guardada (cifrada, sin viajar a la pantalla) cuenta como capturada", () => {
    const client = { type: "comprador", ...basicos, financiamiento: "infonavit", nss: "12345678901", razon_social: "X, S.A.", registro_patronal: "A4081503104", tel_empresa: "8711234567" };
    for (const key of REFERENCIAS) client[key] = "x";
    expect(missingRequiredClient(client)).toEqual(["contrasena_portal"]);
    expect(missingRequiredClient({ ...client, tiene_contrasena_portal: true })).toEqual([]);
    expect(hasClientValue({ contrasena_portal: "  " }, "contrasena_portal")).toBe(false);
  });

  it("completo → nada falta", () => {
    expect(missingRequiredClient({ type: "vendedor", ...basicos })).toEqual([]);
  });
});

describe("CLIENT_EXPEDIENTE_KEYS", () => {
  it("guarda el domicilio de una línea, el domicilio por partes y la razón social completa (no sus dos partes)", () => {
    expect(CLIENT_EXPEDIENTE_KEYS).toEqual(expect.arrayContaining(["domicilio", "dh_calle_numero", "dh_codigo_postal", "razon_social", "registro_patronal", "tel_empresa"]));
    expect(CLIENT_EXPEDIENTE_KEYS).not.toContain("razon_social_nombre");
    expect(new Set(CLIENT_EXPEDIENTE_KEYS).size).toBe(CLIENT_EXPEDIENTE_KEYS.length);
  });
});
