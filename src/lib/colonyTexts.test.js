import { describe, expect, it } from "vitest";
import { colonyTextOf, withColonyText } from "./colonyTexts";

describe("884: texto por colonia", () => {
  it("guarda, borra si queda vacío y no toca los demás", () => {
    const saved = withColonyText({ "Lerdo - A": "uno" }, "Lerdo - B", "  dos ");
    expect(saved).toEqual({ "Lerdo - A": "uno", "Lerdo - B": "dos" });
    expect(withColonyText(saved, "Lerdo - A", " ")).toEqual({ "Lerdo - B": "dos" });
    expect(colonyTextOf(saved, "Lerdo - B")).toBe("dos");
    expect(colonyTextOf(null, "Lerdo - B")).toBe("");
  });
});
