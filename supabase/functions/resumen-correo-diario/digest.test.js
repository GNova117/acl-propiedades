import { describe, it, expect } from "vitest";
import { countsFor, digestEmail, wantsDigest } from "./digest.js";

const rows = { messages: [1, 2], prospects: [1], intakes: [], followUps: [{ advisor_id: "a" }, { advisor_id: "b" }], appointments: [{ advisor_id: "a" }] };

describe("resumen diario por correo (1159)", () => {
  it("solo llega a quien lo encendió", () => {
    expect(wantsDigest([{ email: "A@x.mx", muted: ["email_digest"] }, { email: "b@x.mx", muted: ["push_messages"] }])).toEqual(["a@x.mx"]);
  });
  it("cuenta según los apartados del rol y solo lo propio del asesor", () => {
    expect(countsFor({ sections: ["mensajes"], advisorId: "a" }, rows).map((c) => [c.id, c.n])).toEqual([["messages", 2], ["followups", 1], ["appointments", 1]]);
    expect(countsFor({ sections: [], advisorId: null }, rows)).toEqual([]);
  });
  it("el correo lleva cuentas y el enlace al panel", () => {
    const mail = digestEmail([{ id: "messages", n: 2, label: "mensajes nuevos" }], "https://ejemplo.mx/");
    expect(mail.html).toContain("https://ejemplo.mx/admin");
    expect(mail.text).toBe("2 mensajes nuevos");
  });
});
