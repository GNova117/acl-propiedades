import { describe, expect, it } from "vitest";
import middleware from "../middleware.js";
import { heroPhoto, heroPreloadLink } from "../src/lib/heroMedia.js";

// 547: el inicio avisa al navegador que pida la foto de la portada desde el HTML; las demás páginas no.
const visit = (path) => new Request(`https://acl.example${path}`, { headers: { "user-agent": "Mozilla/5.0 (Linux; Android 14) Chrome/131.0 Mobile" } });

describe("precarga de la foto de la portada", () => {
  it("en «/» manda el encabezado Link con la foto", async () => {
    const response = await middleware(visit("/"));
    expect(response.headers.get("link")).toBe(heroPreloadLink(heroPhoto({})));
  });
  it("también con ?lang=en", async () => {
    expect((await middleware(visit("/?lang=en"))).headers.get("link")).toMatch(/rel=preload; as=image/);
  });
  it("en otras páginas no", async () => {
    for (const path of ["/propiedades", "/propiedades/casa-ACL-1001", "/desarrollos"]) {
      expect((await middleware(visit(path))).headers.get("link")).toBeNull();
    }
  });
});
