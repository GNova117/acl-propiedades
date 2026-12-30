import { describe, expect, it } from "vitest";
import { deletePrompt } from "./deletePrompt";

describe("888: la confirmación de borrado", () => {
  const t = (key, values) => (values ? `${key}:${values.name}` : key);
  it("nombra lo que se borra y recorta lo muy largo", () => {
    expect(deletePrompt(t, " María  López ")).toBe("common.confirmDeleteNamed:María López");
    expect(deletePrompt(t, "")).toBe("common.confirmDelete");
    expect(deletePrompt(t, "a".repeat(100))).toHaveLength("common.confirmDeleteNamed:".length + 58);
  });
});
