// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { syncScrollableRegions } from "./scrollableRegions";

function wrapper({ scroll, client, scrollH = 100, clientH = 100 }) {
  const el = document.createElement("div");
  el.className = "admin-table-wrapper";
  Object.defineProperty(el, "scrollWidth", { configurable: true, value: scroll });
  Object.defineProperty(el, "clientWidth", { configurable: true, value: client });
  Object.defineProperty(el, "scrollHeight", { configurable: true, value: scrollH });
  Object.defineProperty(el, "clientHeight", { configurable: true, value: clientH });
  return el;
}

describe("syncScrollableRegions", () => {
  it("vuelve enfocable y con nombre la zona que se desborda", () => {
    const root = document.createElement("div");
    const el = wrapper({ scroll: 900, client: 400 });
    root.append(el);
    syncScrollableRegions(root, "Tabla");
    expect(el.getAttribute("tabindex")).toBe("0");
    expect(el.getAttribute("role")).toBe("region");
    expect(el.getAttribute("aria-label")).toBe("Tabla");
  });

  it("también la que solo se desplaza hacia abajo (alto máximo)", () => {
    const root = document.createElement("div");
    const el = wrapper({ scroll: 400, client: 400, scrollH: 748, clientH: 560 });
    root.append(el);
    syncScrollableRegions(root, "Tabla");
    expect(el.getAttribute("tabindex")).toBe("0");
    expect(el.getAttribute("role")).toBe("region");
  });

  it("no toca la que cabe", () => {
    const root = document.createElement("div");
    const el = wrapper({ scroll: 400, client: 400 });
    root.append(el);
    syncScrollableRegions(root, "Tabla");
    expect(el.hasAttribute("tabindex")).toBe(false);
    expect(el.hasAttribute("role")).toBe(false);
  });

  it("la desmarca cuando deja de desbordarse, pero respeta lo que ya tenía puesto a mano", () => {
    const root = document.createElement("div");
    const auto = wrapper({ scroll: 900, client: 400 });
    const manual = wrapper({ scroll: 900, client: 400 });
    manual.setAttribute("tabindex", "0");
    manual.setAttribute("aria-label", "Mío");
    root.append(auto, manual);
    syncScrollableRegions(root, "Tabla");
    expect(manual.getAttribute("aria-label")).toBe("Mío");
    Object.defineProperty(auto, "scrollWidth", { configurable: true, value: 300 });
    Object.defineProperty(manual, "scrollWidth", { configurable: true, value: 300 });
    syncScrollableRegions(root, "Tabla");
    expect(auto.hasAttribute("tabindex")).toBe(false);
    expect(auto.hasAttribute("aria-label")).toBe(false);
    expect(manual.getAttribute("tabindex")).toBe("0"); // lo puso la pantalla, no este efecto
  });

  it("566: cada zona lleva el título de su tabla o el encabezado que la precede, y las que se repiten se numeran", () => {
    const root = document.createElement("div");
    const h2 = document.createElement("h2");
    h2.textContent = "Ventas por origen";
    const first = wrapper({ scroll: 900, client: 400 });
    const second = wrapper({ scroll: 900, client: 400 });
    const withCaption = wrapper({ scroll: 900, client: 400 });
    const table = document.createElement("table");
    const caption = document.createElement("caption");
    caption.textContent = "Mano de obra";
    table.append(caption);
    withCaption.append(table);
    const lonely = wrapper({ scroll: 900, client: 400 });
    const bare = document.createElement("div");
    bare.append(lonely);
    root.append(bare, h2, first, second, withCaption);
    syncScrollableRegions(root, "Tabla");
    expect(lonely.getAttribute("aria-label")).toBe("Tabla");
    expect(first.getAttribute("aria-label")).toBe("Tabla: Ventas por origen");
    expect(second.getAttribute("aria-label")).toBe("Tabla: Ventas por origen (2)");
    expect(withCaption.getAttribute("aria-label")).toBe("Tabla: Mano de obra");
  });
});
