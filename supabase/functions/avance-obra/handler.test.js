import { describe, expect, it, vi } from "vitest";
import { handleAvance, linkState, shareableEntries } from "./handler";

const TOKEN = "0123456789abcdef0123456789abcdef";
const NOW = new Date("2026-12-10T12:00:00Z").getTime();
const link = { token: TOKEN, remodel_project_id: "p1", expires_at: "2026-12-30T00:00:00Z", revoked_at: null };

const deps = (over = {}) => ({
  getLink: vi.fn(async () => link),
  getProject: vi.fn(async () => ({ name: "Cocina y baño" })),
  getEntries: vi.fn(async () => [
    { id: "e2", entry_type: "avance", file_path: "p1/avance-2.jpg", note: "Ya está el piso", created_at: "2026-12-05T10:00:00Z" },
    { id: "e1", entry_type: "avance", file_path: "p1/avance-1.jpg", note: null, created_at: "2026-12-01T10:00:00Z" },
    { id: "r1", entry_type: "recibo", file_path: "p1/recibo-1.jpg", note: "Cemento $4,500", created_at: "2026-12-02T10:00:00Z" },
  ]),
  sign: vi.fn(async (paths) => paths.map((p) => `https://firmada.test/${p}`)),
  now: NOW,
  ...over,
});

describe("linkState", () => {
  it("distingue inexistente, revocado, vencido y vigente", () => {
    expect(linkState(null, NOW)).toBe("missing");
    expect(linkState({ ...link, revoked_at: "2026-12-02T00:00:00Z" }, NOW)).toBe("revoked");
    expect(linkState({ ...link, expires_at: "2026-12-01T00:00:00Z" }, NOW)).toBe("expired");
    expect(linkState({ ...link, expires_at: "no es fecha" }, NOW)).toBe("expired");
    expect(linkState(link, NOW)).toBe("ok");
  });
});

describe("shareableEntries", () => {
  it("solo fotos de avance, de la más antigua a la más reciente, sin recibos", () => {
    const out = shareableEntries([
      { id: "a", entry_type: "avance", file_path: "x", created_at: "2026-12-05" },
      { id: "r", entry_type: "recibo", file_path: "y", created_at: "2026-12-04" },
      { id: "b", entry_type: "avance", file_path: "z", created_at: "2026-12-01" },
      { id: "sin-foto", entry_type: "avance", file_path: "", created_at: "2026-12-02" },
    ]);
    expect(out.map((e) => e.id)).toEqual(["b", "a"]);
  });
  it("no deja pasar campos de más", () => {
    const [entry] = shareableEntries([{ id: "a", entry_type: "avance", file_path: "x", created_at: "2026-12-05", note: "n", remodel_project_id: "p1", secret: "s" }]);
    expect(Object.keys(entry).sort()).toEqual(["created_at", "file_path", "id", "note"]);
  });
});

describe("handleAvance", () => {
  it("devuelve el nombre, la vigencia y las fotos de avance con URL firmada, sin recibos ni rutas", async () => {
    const d = deps();
    const out = await handleAvance({ token: ` ${TOKEN} ` }, d);
    expect(out.status).toBe(200);
    expect(out.body.project).toEqual({ name: "Cocina y baño" });
    expect(out.body.expires_at).toBe(link.expires_at);
    expect(out.body.entries.map((e) => e.id)).toEqual(["e1", "e2"]);
    expect(out.body.entries[1]).toEqual({ id: "e2", created_at: "2026-12-05T10:00:00Z", note: "Ya está el piso", url: "https://firmada.test/p1/avance-2.jpg" });
    expect(JSON.stringify(out.body)).not.toContain("recibo");
    expect(JSON.stringify(out.body)).not.toContain("Cemento");
    expect(d.sign).toHaveBeenCalledWith(["p1/avance-1.jpg", "p1/avance-2.jpg"]);
  });
  it("un token mal formado ni siquiera consulta la base", async () => {
    const d = deps();
    expect((await handleAvance({ token: "abc" }, d)).status).toBe(400);
    expect((await handleAvance({}, d)).status).toBe(400);
    expect(d.getLink).not.toHaveBeenCalled();
  });
  it("inexistente, vencido y revocado se contestan igual (404) y no firman nada", async () => {
    for (const row of [null, { ...link, revoked_at: "2026-12-02T00:00:00Z" }, { ...link, expires_at: "2026-12-01T00:00:00Z" }]) {
      const d = deps({ getLink: vi.fn(async () => row) });
      const out = await handleAvance({ token: TOKEN }, d);
      expect(out).toEqual({ status: 404, body: { error: "not_found" } });
      expect(d.sign).not.toHaveBeenCalled();
      expect(d.getEntries).not.toHaveBeenCalled();
    }
  });
  it("si el proyecto ya no existe, 404", async () => {
    const out = await handleAvance({ token: TOKEN }, deps({ getProject: vi.fn(async () => null) }));
    expect(out.status).toBe(404);
  });
  it("una foto que no se pudo firmar se omite", async () => {
    const out = await handleAvance({ token: TOKEN }, deps({ sign: vi.fn(async () => [null, "https://firmada.test/ok"]) }));
    expect(out.body.entries.map((e) => e.id)).toEqual(["e2"]);
  });
  it("sin fotos devuelve una lista vacía sin firmar", async () => {
    const d = deps({ getEntries: vi.fn(async () => []) });
    const out = await handleAvance({ token: TOKEN }, d);
    expect(out.body.entries).toEqual([]);
    expect(d.sign).not.toHaveBeenCalled();
  });
});
