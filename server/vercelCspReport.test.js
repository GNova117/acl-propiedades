import { describe, expect, it } from "vitest";
import { summarizeReport } from "./vercelCspReport.js";

describe("aviso de CSP (1203)", () => {
  it("anota qué se bloqueó sin códigos privados ni consultas", () => {
    const out = summarizeReport(JSON.stringify({ "csp-report": { "violated-directive": "img-src", "blocked-uri": "https://x.com/a.png?token=1", "document-uri": "https://www.acl-propiedades.com/firmar/SECRETO?x=1" } }));
    expect(out).toMatchObject({ directive: "img-src", blocked: "https://x.com/a.png", page: "https://www.acl-propiedades.com/firmar/…" });
  });

  it("ignora lo que no es un aviso", () => {
    expect(summarizeReport("hola")).toBeNull();
    expect(summarizeReport("{}")).toBeNull();
  });
});
