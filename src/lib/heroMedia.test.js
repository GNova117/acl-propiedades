import { describe, expect, it } from "vitest";
import { browserVideoConditions, heroMedia, heroPhoto, heroPreloadLink, safeMediaUrl, shouldPlayVideo, STOCK_HERO_IMAGE } from "./heroMedia";

describe("safeMediaUrl", () => {
  it("acepta https y rutas del sitio; rechaza lo demás", () => {
    expect(safeMediaUrl("https://cdn.x.mx/a.jpg")).toBe("https://cdn.x.mx/a.jpg");
    expect(safeMediaUrl("/hero/laguna.jpg")).toBe("/hero/laguna.jpg");
    for (const bad of ["", undefined, "http://x.mx/a.jpg", "//evil.com/a.jpg", "javascript:alert(1)", "data:image/png;base64,AAAA", "no es url"]) expect(safeMediaUrl(bad)).toBeNull();
  });
});

describe("heroMedia", () => {
  it("sin variables no hay nada (la portada queda como siempre)", () => {
    expect(heroMedia({})).toEqual({ image: null, video: null, poster: null });
  });
  it("toma foto, video y póster; el póster cae en la foto", () => {
    expect(heroMedia({ VITE_HERO_IMAGE_URL: "/hero/a.jpg", VITE_HERO_VIDEO_URL: "/hero/a.mp4" })).toEqual({ image: "/hero/a.jpg", video: "/hero/a.mp4", poster: "/hero/a.jpg" });
    expect(heroMedia({ VITE_HERO_VIDEO_URL: "https://cdn.x.mx/v.webm?v=2", VITE_HERO_POSTER_URL: "/p.jpg" })).toMatchObject({ video: "https://cdn.x.mx/v.webm?v=2", poster: "/p.jpg" });
  });
  it("un «video» que no es mp4 ni webm se ignora", () => {
    expect(heroMedia({ VITE_HERO_VIDEO_URL: "/hero/a.gif" }).video).toBeNull();
    expect(heroMedia({ VITE_HERO_VIDEO_URL: "/hero/a.exe" }).video).toBeNull();
  });
});

describe("shouldPlayVideo", () => {
  it("no reproduce con movimiento reducido, ahorro de datos o conexión lenta", () => {
    expect(shouldPlayVideo({})).toBe(true);
    expect(shouldPlayVideo({ reducedMotion: true })).toBe(false);
    expect(shouldPlayVideo({ saveData: true })).toBe(false);
    for (const effectiveType of ["slow-2g", "2g", "3g"]) expect(shouldPlayVideo({ effectiveType })).toBe(false);
    expect(shouldPlayVideo({ effectiveType: "4g" })).toBe(true);
  });
  it("lee el navegador sin romperse cuando no trae la API de conexión", () => {
    expect(browserVideoConditions({ navigator: {}, matchMedia: () => ({ matches: true }) })).toEqual({ reducedMotion: true, saveData: false, effectiveType: "4g" });
    expect(browserVideoConditions({ navigator: { connection: { saveData: true, effectiveType: "2g" } } })).toEqual({ reducedMotion: false, saveData: true, effectiveType: "2g" });
    expect(browserVideoConditions(undefined)).toEqual({ reducedMotion: false, saveData: false, effectiveType: "4g" });
  });
});

// 547: la portada ya no baja la foto de 1,800 px en cualquier pantalla.
describe("heroPhoto", () => {
  it("sin foto propia usa la de stock en cuatro anchos, en formato automático", () => {
    const photo = heroPhoto({});
    expect(photo.src).toBe(`${STOCK_HERO_IMAGE}?w=1280&q=75&auto=format`);
    expect(photo.srcSet.split(", ").map((c) => c.split(" ")[1])).toEqual(["640w", "960w", "1280w", "1920w"]);
    expect(photo.srcSet).toContain(`${STOCK_HERO_IMAGE}?w=640&q=75&auto=format 640w`);
    expect(photo.sizes).toBe("100vw");
  });
  it("una foto propia de Unsplash también va en varios anchos (sin repetir sus parámetros)", () => {
    const photo = heroPhoto({ VITE_HERO_IMAGE_URL: "https://images.unsplash.com/photo-1?w=3000&q=90&fit=crop" });
    expect(photo.src).toBe("https://images.unsplash.com/photo-1?w=1280&q=75&fit=crop&auto=format");
    expect(photo.srcSet.match(/w=/g)).toHaveLength(4);
  });
  it("una foto propia de otro sitio va tal cual", () => {
    expect(heroPhoto({ VITE_HERO_IMAGE_URL: "/hero/laguna.jpg" })).toEqual({ src: "/hero/laguna.jpg" });
    expect(heroPhoto({ VITE_HERO_IMAGE_URL: "https://cdn.x.mx/a.jpg" })).toEqual({ src: "https://cdn.x.mx/a.jpg" });
  });
});

describe("heroPreloadLink", () => {
  it("lleva los mismos srcset y sizes que el <img>, para que se baje una sola vez", () => {
    const photo = heroPhoto({});
    const link = heroPreloadLink(photo);
    expect(link).toBe(`<${photo.src}>; rel=preload; as=image; fetchpriority=high; imagesrcset="${photo.srcSet}"; imagesizes="100vw"`);
  });
  it("con una foto suelta, solo la dirección; sin foto, nada", () => {
    expect(heroPreloadLink({ src: "/hero/a.jpg" })).toBe("</hero/a.jpg>; rel=preload; as=image; fetchpriority=high");
    expect(heroPreloadLink(null)).toBeNull();
  });
});
