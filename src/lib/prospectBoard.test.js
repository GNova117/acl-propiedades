import { describe, expect, it } from "vitest";
import { resolveSelected, splitOrder } from "./prospectBoard";

describe("splitOrder / resolveSelected", () => {
  const list = [
    { id: "3", name: "Zoe", stage: "cerrado" },
    { id: "2", name: "Ángel", stage: "interesado" },
    { id: "1", name: "Beto", stage: "interesado" },
    { id: "0", name: "Carla", stage: "nuevo" },
  ];

  it("por etapa (de «nuevo» a «perdido») y, dentro de ella, por nombre con acentos bien", () => {
    expect(splitOrder(list).map((p) => p.id)).toEqual(["0", "2", "1", "3"]);
  });

  it("no cambia la lista original", () => {
    const copy = [...list];
    splitOrder(list);
    expect(list).toEqual(copy);
  });

  it("la ficha muestra el elegido, o el primero si ya no está en la lista, o nada si no hay lista", () => {
    const ordered = splitOrder(list);
    expect(resolveSelected(ordered, "1").id).toBe("1");
    expect(resolveSelected(ordered, "no-esta").id).toBe("0");
    expect(resolveSelected(ordered, null).id).toBe("0");
    expect(resolveSelected([], "1")).toBeNull();
  });
});
