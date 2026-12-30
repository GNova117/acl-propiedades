import { describe, expect, it } from "vitest";
import { selectableAdvisors } from "./selectableAdvisors";

describe("901: asesores que se pueden elegir", () => {
  const list = [{ id: 1 }, { id: 2, active: false }, { id: 3, active: false }];
  it("oculta a los dados de baja salvo al que ya estaba", () => {
    expect(selectableAdvisors(list).map((a) => a.id)).toEqual([1]);
    expect(selectableAdvisors(list, "2", [null]).map((a) => a.id)).toEqual([1, 2]);
  });
});
