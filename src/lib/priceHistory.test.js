import { describe, expect, it } from "vitest";
import { priceHistory, stepChartPath } from "./priceHistory";

const NOW = Date.parse("2026-12-02T12:00:00Z");
const change = (at, from, to, field = "price") => ({ field, old_value: String(from), new_value: String(to), created_at: at });

describe("priceHistory", () => {
  it("sin cambios de precio no hay serie", () => {
    expect(priceHistory([], { created_at: "2026-01-01T00:00:00Z" }, NOW)).toEqual({ points: [], summary: null });
    expect(priceHistory([change("2026-03-01T00:00:00Z", "a", "b", "status")], {}, NOW).points).toEqual([]);
    expect(priceHistory(undefined, {}, NOW).summary).toBeNull();
  });

  it("arma la serie en orden con el precio inicial y resume", () => {
    const changes = [change("2026-06-01T00:00:00Z", 1800000, 1650000), change("2026-03-01T00:00:00Z", 2000000, 1800000), change("2026-09-01T00:00:00Z", 1650000, 1700000)];
    const { points, summary } = priceHistory(changes, { created_at: "2026-01-10T00:00:00Z" }, NOW);
    expect(points.map((p) => p.price)).toEqual([2000000, 1800000, 1650000, 1700000]);
    expect(points[0].at).toBe("2026-01-10T00:00:00Z");
    expect(summary).toMatchObject({ first: 2000000, last: 1700000, min: 1650000, max: 2000000, changes: 3, percent: -15 });
  });

  it("si la propiedad es más nueva que el primer cambio, el inicio es la fecha del primer cambio", () => {
    const { points } = priceHistory([change("2026-03-01T00:00:00Z", 100, 90)], { created_at: "2026-05-01T00:00:00Z" }, NOW);
    expect(points[0].at).toBe("2026-03-01T00:00:00Z");
  });

  it("ignora valores que no son números", () => {
    const { points } = priceHistory([change("2026-03-01T00:00:00Z", 100, "x"), change("2026-04-01T00:00:00Z", 100, 90)], {}, NOW);
    expect(points.map((p) => p.price)).toEqual([100, 90]);
  });
});

describe("stepChartPath", () => {
  const points = [{ at: "2026-01-01T00:00:00Z", price: 200 }, { at: "2026-07-01T00:00:00Z", price: 100 }];
  it("dibuja escalones: el más alto arriba y llega hasta el final", () => {
    const { path, dots, yMin, yMax } = stepChartPath(points, { width: 100, height: 50, until: "2026-12-31T00:00:00Z" });
    expect(yMin).toBe(100);
    expect(yMax).toBe(200);
    expect(dots[0].y).toBe(0); // 200 arriba
    expect(dots[1].y).toBe(50); // 100 abajo
    expect(path.startsWith("M0.0 0.0 H")).toBe(true);
    expect(path.endsWith("H100.0")).toBe(true);
  });
  it("sin puntos no hay trazo y un solo precio no divide entre cero", () => {
    expect(stepChartPath([], { width: 10, height: 10 }).path).toBe("");
    const flat = stepChartPath([{ at: "2026-01-01T00:00:00Z", price: 5 }, { at: "2026-02-01T00:00:00Z", price: 5 }], { width: 10, height: 10 });
    expect(flat.path).not.toMatch(/NaN|Infinity/);
  });
});
