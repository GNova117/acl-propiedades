import { describe, expect, it } from "vitest";
import { showsHeaderSearch, withLanguage } from "./publicNav";

describe("publicNav", () => {
  it("609: la lupa sale donde no hay buscador", () => {
    for (const path of ["/", "/propiedades", "/propiedades/zona/torreon", "/terrenos", "/rentas"]) expect(showsHeaderSearch(path)).toBe(false);
    for (const path of ["/blog", "/calculadora", "/propiedades/abc", "/contacto"]) expect(showsHeaderSearch(path)).toBe(true);
  });

  it("604: agrega o quita el idioma sin perder lo demás", () => {
    expect(withLanguage("https://x.mx/propiedades/1?utm_source=a", "en-US")).toBe("https://x.mx/propiedades/1?utm_source=a&lang=en");
    expect(withLanguage("/blog?lang=en#a", "es")).toBe("/blog#a");
  });
});
