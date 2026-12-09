import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import middleware from "../middleware.js";

// 525/526: lo que ve WhatsApp al compartir un desarrollo o un lote (el robot no ejecuta JavaScript; middleware.js le arma el HTML).
const PRIVADA = {
  name: "Privada Los Encinos",
  slug: "privada-los-encinos",
  kind: "privada",
  zone: "Torreón",
  tagline: "Casas con jardín",
  hero_image: "/fotos/encinos.jpg",
  delivery_date: "2027-06-01",
  models: [{ key: "roble", name: "Modelo Roble", area_m2: 148, bedrooms: 3, images: ["https://cdn.x/roble.jpg"] }],
  units: [
    { number: "2-6", block: "2", lot: "6", model: "roble", price: 3040000, status: "disponible", land_m2: 126 },
    { number: "3-1", block: "3", lot: "1", model: "", price: 1135000, status: "vendida", land_m2: 180 },
  ],
};

const whatsapp = (path) => new Request(`https://acl.example${path}`, { headers: { "user-agent": "WhatsApp/2.23.20 A" } });
const meta = (html, property) => html.match(new RegExp(`<meta property="${property}" content="([^"]*)"`))?.[1];

describe("vista previa de desarrollos para WhatsApp", () => {
  beforeEach(() => {
    vi.stubEnv("VITE_SUPABASE_URL", "https://db.example");
    vi.stubEnv("VITE_SUPABASE_ANON_KEY", "anon");
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify([PRIVADA]), { headers: { "content-type": "application/json" } })));
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("el desarrollo dice qué es, desde cuánto y cuántos lotes quedan (antes: «Departamentos en desarrollo»)", async () => {
    const html = await (await middleware(whatsapp("/desarrollos/privada-los-encinos"))).text();
    expect(meta(html, "og:title")).toBe("Privada Los Encinos | ACL Propiedades");
    expect(meta(html, "og:description")).toMatch(/^Privada Los Encinos: privada residencial en Torreón\. Casas desde \$3,040,000; 1 de 2 lotes disponibles\./);
    expect(meta(html, "og:image")).toMatch(/^https?:\/\/.+\/fotos\/encinos\.jpg$/);
    expect(fetch.mock.calls[0][0]).toMatch(/select=name,slug,kind,zone,tagline,description,hero_image,delivery_date,models,units/);
  });

  it("con ?lote= la vista previa es la de ese lote, con la foto de su modelo", async () => {
    const html = await (await middleware(whatsapp("/desarrollos/privada-los-encinos?lote=2-6"))).text();
    expect(meta(html, "og:title")).toBe("Lote 6, manzana 2 · Privada Los Encinos | ACL Propiedades");
    expect(meta(html, "og:description")).toMatch(/^Modelo Roble · 126 m² de terreno · 148 m² construidos · 3 recámaras · Disponible: \$3,040,000\./);
    expect(meta(html, "og:url")).toMatch(/\/desarrollos\/privada-los-encinos\?lote=2-6$/);
    expect(meta(html, "og:image")).toBe("https://cdn.x/roble.jpg");
  });

  it("un lote que no existe cae en la vista previa del desarrollo", async () => {
    const html = await (await middleware(whatsapp("/desarrollos/privada-los-encinos?lote=9-9"))).text();
    expect(meta(html, "og:title")).toBe("Privada Los Encinos | ACL Propiedades");
  });
});
