import { describe, expect, it } from "vitest";
import { clipDescription } from "./seoText";

describe("clipDescription (543)", () => {
  it("deja igual una descripción corta y junta los espacios", () => {
    expect(clipDescription("  Casa en   Torreón.\n\nCon jardín. ")).toBe("Casa en Torreón. Con jardín.");
    expect(clipDescription(undefined)).toBe("");
  });

  it("recorta una larga en la última palabra completa, sin puntuación colgando, con «…»", () => {
    const text = `${"Casa amplia con jardín, cochera techada y cocina integral, ".repeat(4)}a dos cuadras del parque.`;
    const clipped = clipDescription(text);
    expect(clipped.length).toBeLessThanOrEqual(158);
    expect(clipped.endsWith("…")).toBe(true);
    expect(clipped).not.toMatch(/[\s,;:.]…$/);
    expect(text.startsWith(clipped.slice(0, -1))).toBe(true);
  });
});
