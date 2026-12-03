import { describe, expect, it } from "vitest";
import { DEFAULT_REMODEL_LINK_DAYS, isRemodelToken, newRemodelToken, remodelShareExpiry, remodelSharePath, shareLinkStatus, shareableCount } from "./remodelShare";

const NOW = new Date("2026-12-10T12:00:00Z").getTime();

describe("enlace de avance de obra (451)", () => {
  it("el token nuevo es válido y la ruta lo lleva", () => {
    const token = newRemodelToken();
    expect(isRemodelToken(token)).toBe(true);
    expect(remodelSharePath(token)).toBe(`/avance/${token}`);
    expect(isRemodelToken("corto")).toBe(false);
    expect(isRemodelToken(undefined)).toBe(false);
  });
  it("la vigencia solo admite las opciones y cae a la de siempre", () => {
    const day = (iso) => Math.round((new Date(iso).getTime() - NOW) / 86400000);
    expect(day(remodelShareExpiry(30, NOW))).toBe(30);
    expect(day(remodelShareExpiry(180, NOW))).toBe(180);
    expect(day(remodelShareExpiry(7, NOW))).toBe(DEFAULT_REMODEL_LINK_DAYS);
    expect(day(remodelShareExpiry(undefined, NOW))).toBe(DEFAULT_REMODEL_LINK_DAYS);
  });
  it("estado del enlace", () => {
    expect(shareLinkStatus({ expires_at: "2026-12-30T00:00:00Z" }, NOW)).toBe("activo");
    expect(shareLinkStatus({ expires_at: "2026-12-01T00:00:00Z" }, NOW)).toBe("vencido");
    expect(shareLinkStatus({ expires_at: "2026-12-30T00:00:00Z", revoked_at: "2026-12-02T00:00:00Z" }, NOW)).toBe("revocado");
    expect(shareLinkStatus(null, NOW)).toBe("vencido");
  });
  it("cuenta solo fotos de avance", () => {
    expect(shareableCount([{ entry_type: "avance" }, { entry_type: "recibo" }, { entry_type: "avance" }])).toBe(2);
    expect(shareableCount(undefined)).toBe(0);
  });
});
