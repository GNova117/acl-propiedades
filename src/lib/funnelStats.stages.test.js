import { describe, expect, it } from "vitest";
import { computeFunnel, stageDurations } from "./funnelStats";

const at = (day) => `2026-05-${day}T12:00:00Z`;

describe("embudo: etapas y fechas", () => {
  it("promedia los días en las etapas que ya se dejaron", () => {
    const history = [
      { prospecto_id: "a", stage: "nuevo", at: at("01") },
      { prospecto_id: "a", stage: "contactado", at: at("03") },
      { prospecto_id: "b", stage: "nuevo", at: at("01") },
      { prospecto_id: "b", stage: "contactado", at: at("05") },
    ];
    expect(stageDurations([{ id: "a" }, { id: "b" }], history)).toEqual([{ stage: "nuevo", days: 3, count: 2 }]);
  });

  it("un rango de fechas deja fuera lo creado antes y después", () => {
    const prospects = ["01", "10", "20"].map((d) => ({ id: d, stage: "nuevo", created_at: at(d) }));
    const range = { from: Date.parse(at("05")), to: Date.parse(at("15")) };
    expect(computeFunnel({ prospects, history: [], range }).total).toBe(1);
  });
});
