import { beforeEach, describe, expect, it } from "vitest";
import { addRecentSearch, readRecentSearches } from "./recentSearches";

const store = new Map();
beforeEach(() => {
  store.clear();
  globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
});

describe("búsquedas recientes (643)", () => {
  it("guarda las tres últimas sin repetir", () => {
    for (const n of [1, 2, 3, 4, 3]) addRecentSearch({ url: `/propiedades?min=${n}`, label: `desde ${n}` });
    expect(readRecentSearches().map((s) => s.label)).toEqual(["desde 3", "desde 4", "desde 2"]);
  });
});
