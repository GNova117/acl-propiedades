import { beforeEach, describe, expect, it } from "vitest";
import { effectiveOnlyMine, loadOnlyMine, saveOnlyMine } from "./onlyMinePreference";

describe("Solo mis propiedades", () => {
  beforeEach(() => {
    const mem = new Map();
    globalThis.localStorage = {
      getItem: (k) => (mem.has(k) ? mem.get(k) : null),
      setItem: (k, v) => mem.set(k, String(v)),
      removeItem: (k) => mem.delete(k),
    };
  });

  it("la oficina (sin asesor) nunca filtra", () => {
    expect(effectiveOnlyMine({ advisorId: null, pref: true, ownCount: 5 })).toBe(false);
  });

  it("un asesor que nunca lo tocó lo ve encendido solo si tiene propiedades", () => {
    expect(effectiveOnlyMine({ advisorId: "a1", pref: null, ownCount: 3 })).toBe(true);
    expect(effectiveOnlyMine({ advisorId: "a1", pref: null, ownCount: 0 })).toBe(false);
  });

  it("lo elegido manda y se recuerda por asesor", () => {
    expect(loadOnlyMine("a1")).toBeNull();
    saveOnlyMine("a1", false);
    expect(loadOnlyMine("a1")).toBe(false);
    expect(loadOnlyMine("a2")).toBeNull();
    expect(effectiveOnlyMine({ advisorId: "a1", pref: loadOnlyMine("a1"), ownCount: 3 })).toBe(false);
    saveOnlyMine("a1", true);
    expect(effectiveOnlyMine({ advisorId: "a1", pref: loadOnlyMine("a1"), ownCount: 0 })).toBe(true);
  });

  it("sin almacenamiento no truena", () => {
    globalThis.localStorage = {
      getItem: () => {
        throw new Error("bloqueado");
      },
      setItem: () => {
        throw new Error("bloqueado");
      },
    };
    expect(loadOnlyMine("a1")).toBeNull();
    expect(() => saveOnlyMine("a1", true)).not.toThrow();
  });
});
