import { describe, expect, it } from "vitest";
import { blockTargets, isBlockedContact, isSpam, newBlockTargets, normalizeEmail, normalizePhone } from "./contactBlocking";

describe("normalización", () => {
  it("el correo va en minúsculas y sin espacios", () => expect(normalizeEmail("  Spam@Correo.COM ")).toBe("spam@correo.com"));
  it("el teléfono se compara por sus últimos 10 dígitos", () => {
    expect(normalizePhone("+52 (871) 123-4567")).toBe("8711234567");
    expect(normalizePhone("871 123 4567")).toBe("8711234567");
  });
  it("menos de 7 dígitos no es teléfono", () => {
    expect(normalizePhone("12345")).toBe("");
    expect(normalizePhone(null)).toBe("");
  });
});

describe("blockTargets / isBlockedContact", () => {
  it("bloquea el correo y el teléfono que tenga el mensaje", () => {
    expect(blockTargets({ email: "A@b.com", phone: "871-123-4567" })).toEqual([
      { kind: "email", value: "a@b.com" },
      { kind: "phone", value: "8711234567" },
    ]);
    expect(blockTargets({ email: "", phone: null })).toEqual([]);
  });
  it("coincide por correo o por teléfono, con otro formato", () => {
    const blocked = [{ kind: "phone", value: "8711234567" }];
    expect(isBlockedContact({ email: "x@y.com", phone: "+52 871 123 4567" }, blocked)).toBe(true);
    expect(isBlockedContact({ email: "x@y.com", phone: "8719999999" }, blocked)).toBe(false);
    expect(isBlockedContact({ email: "x@y.com" }, [])).toBe(false);
  });
  it("no mezcla correo con teléfono", () => {
    expect(isBlockedContact({ email: "8711234567" }, [{ kind: "phone", value: "8711234567" }])).toBe(false);
  });
  it("newBlockTargets deja solo lo que falta por bloquear", () => {
    expect(newBlockTargets({ email: "a@b.com", phone: "8711234567" }, [{ kind: "email", value: "a@b.com" }])).toEqual([{ kind: "phone", value: "8711234567" }]);
  });
  it("isSpam mira el estado", () => {
    expect(isSpam({ status: "spam" })).toBe(true);
    expect(isSpam({ status: "nuevo" })).toBe(false);
  });
});
