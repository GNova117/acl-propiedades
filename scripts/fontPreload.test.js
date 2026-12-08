import { describe, expect, it } from "vitest";
import { fontPreloadTags } from "./fontPreload.js";

describe("precarga de fuentes (522)", () => {
  it("precarga Inter y Rajdhani 700 con su nombre con huella, y nada más", () => {
    const files = [
      "assets/index-abc.js",
      "assets/inter-latin-wght-normal-Dx4kXJAl.woff2",
      "assets/rajdhani-latin-500-normal-B1.woff2",
      "assets/rajdhani-latin-700-normal-Cq_9z.woff2",
    ];
    expect(fontPreloadTags(files).map((tag) => tag.attrs.href)).toEqual(["/assets/inter-latin-wght-normal-Dx4kXJAl.woff2", "/assets/rajdhani-latin-700-normal-Cq_9z.woff2"]);
    // Sin crossorigin el navegador descarga la fuente dos veces.
    expect(fontPreloadTags(files)[0].attrs).toMatchObject({ rel: "preload", as: "font", type: "font/woff2", crossorigin: "" });
  });

  it("si una fuente no está en el paquete, no inventa la etiqueta", () => {
    expect(fontPreloadTags(["assets/index-abc.js"])).toEqual([]);
  });
});
