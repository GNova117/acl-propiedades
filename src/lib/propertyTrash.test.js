import { describe, expect, it } from "vitest";
import { archivePatch, daysInTrash, isArchived, isTrashed, propertyShelf, restorePatch, trashPatch, visibleInShelf } from "./propertyTrash";

const NOW = new Date("2026-12-02T12:00:00Z");

describe("papelera y archivo", () => {
  it("clasifica la propiedad", () => {
    expect(propertyShelf({})).toBe("normal");
    expect(propertyShelf({ deleted_at: NOW.toISOString() })).toBe("papelera");
    expect(propertyShelf({ archived_at: NOW.toISOString() })).toBe("archivada");
    // En la papelera gana sobre archivada.
    expect(propertyShelf({ deleted_at: "x", archived_at: "y" })).toBe("papelera");
    expect(isTrashed(null)).toBe(false);
    expect(isArchived({ archived_at: "y", deleted_at: "x" })).toBe(false);
  });

  it("los parches inactivan al mandar a la papelera o al archivar, y restaurar la deja inactiva", () => {
    expect(trashPatch(NOW)).toEqual({ active: false, deleted_at: "2026-12-02T12:00:00.000Z" });
    expect(archivePatch(NOW)).toEqual({ active: false, archived_at: "2026-12-02T12:00:00.000Z" });
    expect(restorePatch()).toEqual({ active: false, deleted_at: null, archived_at: null });
  });

  it("días en la papelera", () => {
    expect(daysInTrash({ deleted_at: "2026-11-20T12:00:00Z" }, NOW.getTime())).toBe(12);
    expect(daysInTrash({ deleted_at: "2026-12-03T12:00:00Z" }, NOW.getTime())).toBe(0);
    expect(daysInTrash({}, NOW.getTime())).toBeNull();
  });

  it("cada vista muestra lo suyo", () => {
    const normal = {};
    const borrada = { deleted_at: "x" };
    const archivada = { archived_at: "y" };
    expect([normal, borrada, archivada].map((p) => visibleInShelf(p))).toEqual([true, false, true]);
    expect([normal, borrada, archivada].map((p) => visibleInShelf(p, "papelera"))).toEqual([false, true, false]);
    expect([normal, borrada, archivada].map((p) => visibleInShelf(p, "archivadas"))).toEqual([false, false, true]);
  });
});
