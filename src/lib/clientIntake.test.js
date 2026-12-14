import { describe, expect, it } from "vitest";
import {
  emptyIntakeForm,
  generateIntakeToken,
  INTAKE_TOKEN_PATTERN,
  INTAKE_VALID_DAYS,
  intakeExpiry,
  intakeAdvisorContact,
  intakeAdvisorUrl,
  intakeFieldKeys,
  intakeGroups,
  intakeMessage,
  intakePayload,
  intakeState,
  intakeUrl,
  validateIntake,
} from "./clientIntake";

const NOW = new Date("2026-11-19T12:00:00Z");
const valid = { name: "Ana López", phone: "618 123 4567" };

describe("enlace y vigencia", () => {
  it("el token es de 32 hex y la dirección es /registro/<token>", () => {
    const token = generateIntakeToken();
    expect(token).toMatch(INTAKE_TOKEN_PATTERN);
    expect(generateIntakeToken()).not.toBe(token);
    expect(intakeUrl("https://acl.mx", token)).toBe(`https://acl.mx/registro/${token}`);
  });

  it("vence a los 7 días", () => {
    expect(INTAKE_VALID_DAYS).toBe(7);
    expect(intakeExpiry(NOW)).toBe("2026-11-26T12:00:00.000Z");
  });

  it("estado: pendiente, usado, vencido o desactivado (desactivado gana sobre lo demás)", () => {
    const base = { expires_at: "2026-11-25T00:00:00Z", submitted_at: null, revoked_at: null };
    expect(intakeState(base, NOW)).toBe("pending");
    expect(intakeState({ ...base, submitted_at: "2026-11-19T10:00:00Z" }, NOW)).toBe("used");
    expect(intakeState({ ...base, expires_at: "2026-11-18T00:00:00Z" }, NOW)).toBe("expired");
    expect(intakeState({ ...base, revoked_at: "2026-11-19T10:00:00Z", submitted_at: "2026-11-19T10:00:00Z" }, NOW)).toBe("revoked");
  });

  it("el mensaje de WhatsApp lleva el enlace y saluda por el primer nombre si lo hay", () => {
    expect(intakeMessage("https://acl.mx/registro/x", { name: "Ana López" })).toMatch(/^Hola Ana, soy de ACL Propiedades.*https:\/\/acl\.mx\/registro\/x$/);
    expect(intakeMessage("https://acl.mx/registro/x")).toMatch(/^Hola, soy de ACL Propiedades/);
  });
});

describe("qué se le pide según el tipo", () => {
  it("comprador: personales, crédito, empresa y referencias; sin número de crédito del vendedor", () => {
    expect(intakeGroups("comprador").map((g) => g.key)).toEqual(["personal", "domicilio", "credito", "empresa", "referencias"]);
    expect(intakeFieldKeys("comprador")).toContain("nss");
    expect(intakeFieldKeys("comprador")).not.toContain("numero_credito");
  });

  it("vendedor: personales y datos de la venta, sin nada de comprador", () => {
    expect(intakeGroups("vendedor").map((g) => g.key)).toEqual(["personal", "domicilio", "venta"]);
    expect(intakeFieldKeys("vendedor")).toContain("numero_credito");
    expect(intakeFieldKeys("vendedor")).not.toContain("nss");
  });

  it("ambos: todo", () => {
    expect(intakeGroups("ambos").map((g) => g.key)).toEqual(["personal", "domicilio", "credito", "empresa", "referencias", "venta"]);
  });

  it("nunca se pide la contraseña del portal de crédito; de la identificación del derechohabiente solo el domicilio por partes", () => {
    for (const type of ["comprador", "vendedor", "ambos"]) {
      const keys = intakeFieldKeys(type);
      expect(keys).not.toContain("contrasena_portal");
      expect(keys.filter((k) => k.startsWith("dh_"))).toEqual(["dh_calle_numero", "dh_colonia", "dh_municipio", "dh_estado", "dh_codigo_postal", "dh_telefono_casa"]);
    }
  });

  it("el formulario vacío trae nombre, teléfono, correo y los campos del tipo", () => {
    const form = emptyIntakeForm("vendedor");
    expect(Object.keys(form)).toEqual(expect.arrayContaining(["name", "phone", "email", "dh_calle_numero", "dh_codigo_postal", "numero_credito"]));
    expect(form).not.toHaveProperty("nss");
  });
});

describe("validateIntake", () => {
  it("acepta lo mínimo: nombre, teléfono de 10 dígitos y el aviso de privacidad", () => {
    expect(validateIntake(valid, { consent: true, now: NOW })).toBeNull();
  });

  it("pide el nombre (3 letras o más), el teléfono (10 dígitos) y el aviso", () => {
    expect(validateIntake({ ...valid, name: " A " }, { consent: true })).toEqual({ field: "name", code: "name_required" });
    expect(validateIntake({ ...valid, phone: "12345" }, { consent: true })).toEqual({ field: "phone", code: "phone_invalid" });
    expect(validateIntake(valid, { consent: false })).toEqual({ field: "consent", code: "consent_required" });
  });

  it("el correo es opcional pero si viene debe ser válido", () => {
    expect(validateIntake({ ...valid, email: "" }, { consent: true })).toBeNull();
    expect(validateIntake({ ...valid, email: "ana@correo" }, { consent: true })).toEqual({ field: "email", code: "email_invalid" });
    expect(validateIntake({ ...valid, email: "ana@correo.mx" }, { consent: true })).toBeNull();
  });

  it("RFC y CURP se aceptan en minúsculas y se rechazan si no tienen el formato", () => {
    expect(validateIntake({ ...valid, rfc: "lopa900520ab1", curp: "lopa900520mdgpnn01" }, { consent: true })).toBeNull();
    expect(validateIntake({ ...valid, rfc: "XYZ" }, { consent: true })).toEqual({ field: "rfc", code: "rfc_invalid" });
    expect(validateIntake({ ...valid, curp: "XYZ" }, { consent: true })).toEqual({ field: "curp", code: "curp_invalid" });
  });

  it("la fecha de nacimiento no puede ser futura ni anterior a 1900", () => {
    expect(validateIntake({ ...valid, fecha_nacimiento: "1990-05-20" }, { consent: true, now: NOW })).toBeNull();
    expect(validateIntake({ ...valid, fecha_nacimiento: "2999-01-01" }, { consent: true, now: NOW })).toEqual({ field: "fecha_nacimiento", code: "date_invalid" });
    expect(validateIntake({ ...valid, fecha_nacimiento: "1800-01-01" }, { consent: true, now: NOW })).toEqual({ field: "fecha_nacimiento", code: "date_invalid" });
  });
});

describe("intakePayload", () => {
  it("manda solo los campos del tipo, recortados y sin vacíos, con RFC y CURP en mayúsculas", () => {
    const payload = intakePayload(
      { name: "  Beto Ruiz ", phone: "6189999999", email: "", rfc: " ruab800101ab1 ", numero_credito: "C-77", nss: "999", type: "comprador", contrasena_portal: "x", active: false },
      "vendedor",
    );
    expect(payload).toEqual({ name: "Beto Ruiz", phone: "6189999999", rfc: "RUAB800101AB1", numero_credito: "C-77" });
  });

  it("arma la razón social completa y el domicilio de una línea con sus partes", () => {
    const payload = intakePayload(
      { name: "Ana", phone: "8711234567", dh_calle_numero: "av. juárez 12", dh_colonia: "centro", dh_codigo_postal: "27000", razon_social_nombre: "AUTOMOTRIZ ELFER", razon_social_tipo: "SA de CV", nss: "123 456 789 01" },
      "comprador",
    );
    expect(payload).toEqual({
      name: "Ana",
      phone: "8711234567",
      dh_calle_numero: "AV. JUÁREZ 12",
      dh_colonia: "CENTRO",
      dh_codigo_postal: "27000",
      domicilio: "AV. JUÁREZ 12, CENTRO, C.P. 27000",
      razon_social: "AUTOMOTRIZ ELFER, S.A. DE C.V.",
      nss: "12345678901",
    });
  });
});

describe("validateIntake: datos del trámite", () => {
  const base = { name: "Ana López", phone: "8711234567" };
  it("revisa código postal, NSS, registro patronal y teléfono de la empresa si los llenó", () => {
    expect(validateIntake({ ...base, dh_codigo_postal: "270" }, { consent: true })).toEqual({ field: "dh_codigo_postal", code: "cp_invalid" });
    expect(validateIntake({ ...base, nss: "123" }, { consent: true })).toEqual({ field: "nss", code: "nss_invalid" });
    expect(validateIntake({ ...base, registro_patronal: "AEL820331SD7" }, { consent: true })).toEqual({ field: "registro_patronal", code: "registro_patronal_invalid" });
    expect(validateIntake({ ...base, tel_empresa: "2323" }, { consent: true })).toEqual({ field: "tel_empresa", code: "tel_empresa_invalid" });
    expect(validateIntake({ ...base, dh_codigo_postal: "27000", nss: "12345678901", registro_patronal: "A4081503104", tel_empresa: "8717123456" }, { consent: true })).toBeNull();
  });
});

describe("avisarle al asesor al terminar", () => {
  const laura = { name: "Laura Asesora", whatsapp: "871 111 2222", phone: "8719999999" };

  it("va al WhatsApp del asesor que mandó el enlace, con el mensaje ya escrito", () => {
    const url = intakeAdvisorUrl(laura, "Ana López");
    expect(url).toMatch(/^https:\/\/wa\.me\/528711112222\?text=/);
    const text = decodeURIComponent(url.split("?text=")[1]);
    expect(text).toBe("Hola Laura, soy Ana López. Ya llené mi registro con mis datos.");
  });

  it("si el asesor no tiene WhatsApp usa su teléfono", () => {
    expect(intakeAdvisorContact({ name: "Beto", whatsapp: "", phone: "871 555 0000" })).toEqual({ name: "Beto", phone: "871 555 0000" });
  });

  it("sin asesor, o con un número que no sirve, va a la oficina", () => {
    for (const advisor of [null, undefined, { name: "Sin número", whatsapp: "123", phone: "" }]) {
      const contact = intakeAdvisorContact(advisor);
      expect(contact.isOffice).toBe(true);
      expect(intakeAdvisorUrl(advisor, "Ana")).toMatch(/^https:\/\/wa\.me\/52\d{10}\?text=/);
    }
    expect(decodeURIComponent(intakeAdvisorUrl(null, "").split("?text=")[1])).toBe("Hola, soy tu cliente. Ya llené mi registro con mis datos.");
  });
});
