import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Los archivos de src/lib/backend/supabase usan ayudantes de shared.js (fetchAll, mapPropertyRow…). Si uno se usa sin
// importarse, el modo demo y el CI no lo notan (solo falla al pedirlo a Supabase de verdad): así se rompió «Mensajes»
// con «fetchAll is not defined». Esta prueba exige que todo ayudante exportado por shared.js que un archivo llame esté
// importado en ese archivo.
const DIR = new URL("./", import.meta.url);
const shared = readFileSync(new URL("shared.js", DIR), "utf8");
const exported = [...shared.matchAll(/^export (?:async )?(?:function|const) ([A-Za-z_$][\w$]*)/gm)].map((m) => m[1]);

describe("ayudantes de shared.js en el backend de Supabase", () => {
  it("shared.js exporta ayudantes que vigilar", () => {
    expect(exported).toContain("fetchAll");
  });

  const files = readdirSync(DIR).filter((f) => f.endsWith(".js") && !f.endsWith(".test.js") && f !== "shared.js");
  for (const file of files) {
    it(`${file} importa lo que usa de shared.js`, () => {
      const src = readFileSync(new URL(file, DIR), "utf8");
      const importLines = [...src.matchAll(/import\s*\{([^}]*)\}\s*from\s*["']\.\/shared(?:\.js)?["']/g)].map((m) => m[1]).join(",");
      const imported = new Set(importLines.split(",").map((s) => s.trim().split(/\s+as\s+/).pop()).filter(Boolean));
      const body = src.replace(/^import[^;]*;$/gm, "");
      const missing = exported.filter((name) => new RegExp(`(?<![\\w$.])${name.replace(/\$/g, "\\$")}\\s*\\(`).test(body) && !imported.has(name));
      expect(missing).toEqual([]);
    });
  }
});
