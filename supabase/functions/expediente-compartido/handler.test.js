import { describe, it, expect, vi } from "vitest";
import { handleShare } from "./handler.js";

const token = "a".repeat(64);
const deps = (over = {}) => ({
  open: vi.fn(async () => ({ client_id: "c1", expires_at: "2030-01-01" })),
  getClient: vi.fn(async () => ({ name: "Ana", deleted_at: null })),
  getDocuments: vi.fn(async () => [{ id: "d1", doc_type: "ine", captured_at: "2026-01-01", file_path: "c1/ine.jpg", extracted_data: { curp: "X" } }]),
  sign: vi.fn(async () => ["https://firmada"]),
  ...over,
});

describe("expediente compartido (1122)", () => {
  it("sin código de 6 números ni toca la base", async () => {
    const d = deps();
    expect((await handleShare({ token, code: "12" }, d)).status).toBe(400);
    expect(d.open).not.toHaveBeenCalled();
  });
  it("con código malo no entrega nada", async () => {
    const d = deps({ open: async () => ({ error: "invalid_code" }) });
    expect(await handleShare({ token, code: "000000" }, d)).toEqual({ status: 403, body: { error: "invalid_code" } });
    expect(d.sign).not.toHaveBeenCalled();
  });
  it("entrega solo nombre y documentos con enlace temporal, sin datos extraídos", async () => {
    const res = await handleShare({ token, code: "123456" }, deps());
    expect(res.body.documents).toEqual([{ id: "d1", doc_type: "ine", captured_at: "2026-01-01", url: "https://firmada" }]);
  });
  it("cliente en la papelera: ya no existe", async () => {
    const res = await handleShare({ token, code: "123456" }, deps({ getClient: async () => ({ name: "Ana", deleted_at: "2026-01-01" }) }));
    expect(res.status).toBe(404);
  });
});
