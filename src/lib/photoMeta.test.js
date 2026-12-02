import { describe, expect, it } from "vitest";
import { MAX_ALT, PHOTO_SPACES, buildImageMeta, imageKey, metaOf, photoAlt, sortBySpace } from "./photoMeta";

describe("imageKey", () => {
  it("es estable, corta y distinta para fotos distintas", () => {
    expect(imageKey("https://x/a.jpg")).toBe(imageKey("https://x/a.jpg"));
    expect(imageKey("https://x/a.jpg")).not.toBe(imageKey("https://x/b.jpg"));
    expect(imageKey("https://x/a.jpg")).toMatch(/^[0-9a-f]{8}$/);
    expect(imageKey("data:image/jpeg;base64," + "A".repeat(500000))).toMatch(/^[0-9a-f]{8}$/);
    expect(imageKey(undefined)).toMatch(/^[0-9a-f]{8}$/);
  });
});

describe("buildImageMeta", () => {
  const images = ["a.jpg", "b.jpg", "c.jpg"];
  it("guarda solo lo capturado de las fotos que siguen, limpio", () => {
    const meta = {
      [imageKey("a.jpg")]: { alt: "  Cocina   integral ", space: "cocina" },
      [imageKey("b.jpg")]: { alt: "", space: "" },
      [imageKey("borrada.jpg")]: { alt: "ya no está", space: "sala" },
      [imageKey("c.jpg")]: { space: "no-existe", alt: "x".repeat(400) },
    };
    const out = buildImageMeta(images, meta);
    expect(Object.keys(out).sort()).toEqual([imageKey("a.jpg"), imageKey("c.jpg")].sort());
    expect(out[imageKey("a.jpg")]).toEqual({ alt: "Cocina integral", space: "cocina" });
    expect(out[imageKey("c.jpg")].alt).toHaveLength(MAX_ALT);
    expect(out[imageKey("c.jpg")].space).toBeUndefined();
  });
  it("tolera lo que no hay", () => {
    expect(buildImageMeta(undefined, undefined)).toEqual({});
    expect(buildImageMeta(images, null)).toEqual({});
  });
});

describe("photoAlt", () => {
  const property = { title: "Casa Nogal", images: ["a.jpg", "b.jpg", "c.jpg"], image_meta: { [imageKey("a.jpg")]: { alt: "Cocina con isla", space: "cocina" }, [imageKey("b.jpg")]: { space: "fachada" } } };
  const spaceLabel = (s) => ({ fachada: "Fachada" })[s] || s;
  it("descripción propia > espacio con el título > el de siempre", () => {
    expect(photoAlt(property, 0, { spaceLabel })).toBe("Cocina con isla");
    expect(photoAlt(property, 1, { spaceLabel })).toBe("Fachada — Casa Nogal");
    expect(photoAlt(property, 2, { spaceLabel })).toBe("Casa Nogal - 3");
    expect(photoAlt(property, 2, { spaceLabel, fallback: "x" })).toBe("x");
    expect(photoAlt({ title: "T" }, 0)).toBe("T - 1");
  });
  it("metaOf", () => {
    expect(metaOf(property, "a.jpg").space).toBe("cocina");
    expect(metaOf(property, "z.jpg")).toBeNull();
  });
});

describe("sortBySpace", () => {
  it("ordena por espacio, deja sin espacio al final y conserva el orden dentro de cada espacio", () => {
    const meta = {
      [imageKey("1")]: { space: "cocina" },
      [imageKey("2")]: { space: "fachada" },
      [imageKey("3")]: {},
      [imageKey("4")]: { space: "cocina" },
      [imageKey("5")]: { space: "sala" },
    };
    expect(sortBySpace(["1", "2", "3", "4", "5"], meta)).toEqual(["2", "5", "1", "4", "3"]);
    expect(sortBySpace(undefined, meta)).toEqual([]);
    expect(PHOTO_SPACES[0]).toBe("fachada");
  });
});
