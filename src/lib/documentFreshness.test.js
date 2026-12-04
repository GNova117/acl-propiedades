import { describe, expect, it } from "vitest";
import { documentAgeDays, documentFreshness, documentsToRenew } from "./documentFreshness";

const NOW = new Date("2026-12-01T12:00:00Z").getTime();
const daysAgo = (n) => new Date(NOW - n * 86400000).toISOString();
const doc = (doc_type, days, extra = {}) => ({ id: `${doc_type}-${days}`, doc_type, captured_at: daysAgo(days), ...extra });

describe("documentFreshness", () => {
  it("cuenta los días desde la captura", () => {
    expect(documentAgeDays(doc("agua", 10), NOW)).toBe(10);
    expect(documentAgeDays({ doc_type: "agua" }, NOW)).toBeNull();
  });

  it("clasifica en ok / por vencer / vencido", () => {
    expect(documentFreshness(doc("agua", 30), NOW)).toBe("ok");
    expect(documentFreshness(doc("agua", 75), NOW)).toBe("ok");
    expect(documentFreshness(doc("agua", 76), NOW)).toBe("soon");
    expect(documentFreshness(doc("agua", 90), NOW)).toBe("soon");
    expect(documentFreshness(doc("luz", 91), NOW)).toBe("stale");
    expect(documentFreshness(doc("cuenta_bancaria", 200), NOW)).toBe("stale");
    expect(documentFreshness(doc("cedula_fiscal", 120), NOW)).toBe("stale");
  });

  it("los tipos que no caducan por antigüedad no se evalúan", () => {
    expect(documentFreshness(doc("ine", 900), NOW)).toBeNull();
    expect(documentFreshness(doc("escrituras", 900), NOW)).toBeNull();
    expect(documentFreshness(null, NOW)).toBeNull();
  });

  it("documentsToRenew mira solo el más reciente de cada tipo", () => {
    const list = [doc("agua", 200), doc("agua", 10), doc("luz", 120), doc("cedula_fiscal", 80), doc("ine", 999)];
    const out = documentsToRenew(list, NOW);
    expect(out.map((x) => [x.docType, x.state])).toEqual([["luz", "stale"], ["cedula_fiscal", "soon"]]);
  });

  it("ignora las fotos de respaldo y listas vacías", () => {
    expect(documentsToRenew([doc("agua", 300, { file_kind: "backup_image" })], NOW)).toEqual([]);
    expect(documentsToRenew(undefined, NOW)).toEqual([]);
  });

  it("ordena primero los vencidos, del más viejo al más nuevo", () => {
    const out = documentsToRenew([doc("agua", 100), doc("luz", 85), doc("cuenta_bancaria", 300)], NOW);
    expect(out.map((x) => x.docType)).toEqual(["cuenta_bancaria", "agua", "luz"]);
  });
});
