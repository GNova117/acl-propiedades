import { describe, expect, it } from "vitest";
import { stockSrcSet, unsplashSrcSet } from "./imageSizes";
import { responsiveProps } from "./imageVariants";

describe("unsplashSrcSet", () => {
  it("arma un srcset con un ancho por entrada, conservando el resto de la dirección", () => {
    const set = unsplashSrcSet("https://images.unsplash.com/photo-1?w=900&q=80");
    expect(set).toBe("https://images.unsplash.com/photo-1?w=480&q=80 480w, https://images.unsplash.com/photo-1?w=900&q=80 900w");
  });

  it("acepta otros anchos", () => {
    expect(unsplashSrcSet("https://images.unsplash.com/p?w=1400&q=80", [640, 1400])).toContain("w=640&q=80 640w");
  });

  it("no toca fotos que no son de Unsplash, sin ancho en la dirección o direcciones inválidas", () => {
    expect(unsplashSrcSet("https://miservidor.com/foto.jpg?w=900")).toBeNull();
    expect(unsplashSrcSet("https://images.unsplash.com/photo-1?q=80")).toBeNull();
    expect(unsplashSrcSet("/sin-foto.svg")).toBeNull();
    expect(unsplashSrcSet("")).toBeNull();
    expect(unsplashSrcSet(undefined)).toBeNull();
  });
});

describe("stockSrcSet (559)", () => {
  const url = "https://images.unsplash.com/photo-1?w=1000&q=80";

  it("ofrece anchos chicos y termina en el ancho que ya traía la dirección", () => {
    const set = stockSrcSet(url);
    expect(set.split(", ").map((part) => part.split(" ")[1])).toEqual(["320w", "480w", "640w", "800w", "1000w"]);
    expect(set).toContain("https://images.unsplash.com/photo-1?w=320&q=80 320w");
  });

  it("nunca pide una foto más ancha que la original", () => {
    const set = stockSrcSet("https://images.unsplash.com/photo-1?w=600&q=80");
    expect(set.split(", ").map((part) => part.split(" ")[1])).toEqual(["320w", "480w", "600w"]);
  });

  it("solo fotos de Unsplash con ancho", () => {
    expect(stockSrcSet("https://miservidor.com/foto.jpg?w=900")).toBeNull();
    expect(stockSrcSet("https://images.unsplash.com/photo-1?q=80")).toBeNull();
    expect(stockSrcSet("/sin-foto.svg")).toBeNull();
  });

  it("las tarjetas y la galería reciben srcset y sizes para las fotos de muestra", () => {
    const props = responsiveProps(url, "(max-width: 640px) 100vw, 400px");
    expect(props.src).toBe(url);
    expect(props.srcSet).toContain("480w");
    expect(props.sizes).toBe("(max-width: 640px) 100vw, 400px");
    expect(responsiveProps("https://miservidor.com/vieja.jpg", "100vw")).toEqual({ src: "https://miservidor.com/vieja.jpg" });
  });
});
