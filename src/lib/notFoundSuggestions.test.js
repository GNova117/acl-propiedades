import { describe, expect, it } from "vitest";
import { suggestForPath } from "./notFoundSuggestions";

const p = (id, type) => ({ id, type, status: "disponible" });
const pool = [p(1, "nave_industrial"), p(2, "nave_industrial"), p(3, "casa"), p(4, "terreno")];

describe("suggestForPath (619)", () => {
  it("usa la dirección buscada", () => {
    expect(suggestForPath(pool, "/terrenos-baratos").map((x) => x.id)).toEqual([4]);
  });

  it("sin pista mezcla tipos", () => {
    expect(suggestForPath(pool, "/xyz").map((x) => x.id)).toEqual([1, 3, 4]);
  });
});
