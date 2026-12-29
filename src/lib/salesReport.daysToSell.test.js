import { describe, expect, it } from "vitest";
import { daysToSell } from "./salesReport";

describe("daysToSell", () => {
  it("promedia por grupo y deja fuera las ventas sin fecha de alta", () => {
    const rows = [{ z: "A", diasCierre: 10 }, { z: "A", diasCierre: 30 }, { z: "B", diasCierre: 5 }, { z: "B", diasCierre: null }];
    expect(daysToSell(rows, (r) => r.z)).toEqual([{ key: "B", count: 1, days: 5 }, { key: "A", count: 2, days: 20 }]);
  });
});
