import { describe, expect, it } from "vitest";
import { pageWindow } from "./pageWindow";
import { orderedRange } from "./priceRanges";

describe("pageWindow (635)", () => {
  it("muestra los extremos y las vecinas", () => {
    expect(pageWindow(0, 3)).toEqual([0, 1, 2]);
    expect(pageWindow(5, 12)).toEqual([0, null, 4, 5, 6, null, 11]);
    expect(pageWindow(3, 8)).toEqual([0, 1, 2, 3, 4, null, 7]);
  });
});

describe("orderedRange (630)", () => {
  it("acomoda mínimo y máximo al revés y respeta los vacíos", () => {
    expect(orderedRange("500", "100")).toEqual(["100", "500"]);
    expect(orderedRange("500", "")).toEqual(["500", ""]);
  });
});
