import { readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PANEL_METHOD_NAMES, PANEL_MODULES } from "./panelMethodNames.js";
import { panelMethods } from "../../supabaseBackendPanel.js";
import { supabaseBackend } from "../../supabaseBackend.js";

// 519: lo del panel se baja solo al usarse, y para eso supabaseBackend.js necesita saber de antemano cómo se llama cada método
// (panelMethodNames.js). Si la lista se desfasa, un método nuevo «no existiría» en el sitio real (y en modo demo sí).
describe("métodos del panel que se bajan al usarse (519)", () => {
  const real = Object.keys(panelMethods);

  it("la lista tiene todos los métodos de los módulos del panel, sin sobrantes ni repetidos", () => {
    expect([...PANEL_METHOD_NAMES].sort()).toEqual([...real].sort());
    expect(new Set(PANEL_METHOD_NAMES).size).toBe(PANEL_METHOD_NAMES.length);
  });

  it("la lista de módulos coincide con los archivos del panel", () => {
    const files = readdirSync(new URL("./", import.meta.url)).filter((f) => f.endsWith(".js") && !f.endsWith(".test.js"));
    for (const file of PANEL_MODULES) expect(files).toContain(file);
  });

  // Quien llama a un método del panel recibe una promesa: el código real llega después. Un método que responde al instante
  // (como onAuthStateChange) no puede vivir aquí; va en un módulo que siempre se carga (session.js).
  it("cada método del panel es async", () => {
    const notAsync = real.filter((name) => panelMethods[name]?.constructor?.name !== "AsyncFunction");
    expect(notAsync).toEqual([]);
  });

  it("ningún método del sitio público queda tapado por uno del panel ni al revés", () => {
    const publicNames = Object.keys(supabaseBackend).filter((name) => !PANEL_METHOD_NAMES.includes(name));
    expect(publicNames.filter((name) => real.includes(name))).toEqual([]);
    for (const name of PANEL_METHOD_NAMES) expect(typeof supabaseBackend[name]).toBe("function");
  });

  it("el método de mentira baja el real y lo llama con el mismo `this` y los mismos datos", async () => {
    const target = { ...supabaseBackend, marker: "db" };
    const original = panelMethods.getAuditLog;
    let seen = null;
    panelMethods.getAuditLog = async function (...args) {
      seen = { self: this, args };
      return "ok";
    };
    try {
      await expect(target.getAuditLog(1, "x")).resolves.toBe("ok");
      expect(seen.self).toBe(target);
      expect(seen.args).toEqual([1, "x"]);
    } finally {
      panelMethods.getAuditLog = original;
    }
  });
});
