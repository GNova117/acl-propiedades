import { describe, expect, it } from "vitest";
import { rawMoney, showMoney } from "./moneyText";

describe("900: importes con comas", () => {
  it("se muestran con comas y se guardan sin ellas", () => {
    expect(showMoney("2350000")).toBe("2,350,000");
    expect(showMoney(1234.5)).toBe("1,234.5");
    expect(showMoney("")).toBe("");
    expect(showMoney("12.")).toBe("12.");
    expect(rawMoney("$2,350,000")).toBe("2350000");
    expect(rawMoney("1.234.5")).toBe("1.23");
  });
});
