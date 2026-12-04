import { describe, expect, it } from "vitest";
import { allZones, buysSoon, emptyProfileForm, hasProfile, profileFields, profileToForm, urgencyRank } from "./prospectProfile";

describe("profileFields", () => {
  it("sin nada y sin perfil previo no manda ningún campo (no depende de las columnas nuevas)", () => {
    expect(profileFields(emptyProfileForm())).toEqual({});
    expect(profileFields({ credit_type: "", preapproved_amount: " ", purchase_urgency: "", interest_zones: ["", "  "] })).toEqual({});
  });
  it("con perfil previo manda lo vacío para poder borrarlo", () => {
    expect(profileFields(emptyProfileForm(), { had: true })).toEqual({ credit_type: null, preapproved_amount: null, purchase_urgency: null, interest_zones: [] });
  });
  it("normaliza lo capturado", () => {
    expect(profileFields({ credit_type: "infonavit", preapproved_amount: "1450000.6", purchase_urgency: "1_3_meses", interest_zones: [" Senderos ", "senderos", "Las Villas"] })).toEqual({
      credit_type: "infonavit", preapproved_amount: 1450001, purchase_urgency: "1_3_meses", interest_zones: ["Senderos", "Las Villas"],
    });
  });
  it("descarta lo inválido y limita las zonas", () => {
    const f = profileFields({ credit_type: "cripto", preapproved_amount: "-5", purchase_urgency: "ayer", interest_zones: Array.from({ length: 9 }, (_, i) => `Z${i}`) });
    expect(f).toMatchObject({ credit_type: null, preapproved_amount: null, purchase_urgency: null });
    expect(f.interest_zones).toHaveLength(6);
  });
  it("un monto de 0 es un dato", () => {
    expect(profileFields({ preapproved_amount: "0" }).preapproved_amount).toBe(0);
  });
});

describe("lectura y orden", () => {
  it("ida y vuelta con el formulario", () => {
    const saved = { credit_type: "contado", preapproved_amount: 900000, purchase_urgency: "inmediata", interest_zones: ["Lerdo"] };
    expect(profileToForm(saved)).toEqual({ credit_type: "contado", preapproved_amount: "900000", purchase_urgency: "inmediata", interest_zones: ["Lerdo"] });
    expect(profileFields(profileToForm(saved))).toEqual(saved);
    expect(profileToForm()).toEqual(emptyProfileForm());
  });
  it("urgencia: la compra pronto es inmediata o de 1 a 3 meses", () => {
    expect(["inmediata", "1_3_meses", "3_6_meses", "sin_prisa", undefined].map((u) => urgencyRank({ purchase_urgency: u }))).toEqual([3, 2, 1, 0, 0]);
    expect(buysSoon({ purchase_urgency: "1_3_meses" })).toBe(true);
    expect(buysSoon({ purchase_urgency: "3_6_meses" })).toBe(false);
  });
  it("hasProfile y todas las zonas (la de «qué busca» primero, sin repetir)", () => {
    expect(hasProfile({})).toBe(false);
    expect(hasProfile({ preapproved_amount: 0 })).toBe(true);
    expect(allZones({ search_criteria: { zone: "Senderos" }, interest_zones: ["senderos", "Lerdo"] })).toEqual(["Senderos", "Lerdo"]);
    expect(allZones({})).toEqual([]);
  });
});
