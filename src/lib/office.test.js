import { readdirSync, readFileSync, statSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { OFFICE, OFFICE_WHATSAPP, officeFullAddress, officeLegalVars, officePhoneNoBreak } from "./office";

describe("OFFICE", () => {
  it("los formatos del teléfono salen todos del mismo número", () => {
    expect(OFFICE.phoneDisplay).toBe("871 324 3271");
    expect(OFFICE.phoneTel).toBe("+528713243271");
    expect(OFFICE.whatsapp).toBe("528713243271");
    expect(OFFICE.whatsappUrl).toBe("https://wa.me/528713243271");
    expect(OFFICE_WHATSAPP).toBe(OFFICE.whatsapp);
    expect(OFFICE.phoneDisplay.replace(/\s/g, "")).toBe(OFFICE.phoneTel.slice(3));
  });
});

// Que nadie vuelva a copiar el teléfono, el WhatsApp o el correo de la oficina: todo debe salir de src/lib/office.js.
// (516: los textos legales —aviso de privacidad y términos— ya tampoco llevan copia: toman domicilio, correo y teléfono de aquí
// con {{address}}, {{email}} y {{phone}}; el resto de su redacción sigue revisándose completa. Ver la prueba de abajo.)
function sourceFiles(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = `${dir}/${name}`;
    if (statSync(path).isDirectory()) return name === "i18n" || name === "node_modules" ? [] : sourceFiles(path);
    return /\.(js|jsx|ts|tsx)$/.test(path) && !/\.test\./.test(path) && !path.endsWith("src/lib/office.js") ? [path] : [];
  });
}

describe("una sola fuente de los datos de la oficina", () => {
  const files = sourceFiles("src");
  const FORBIDDEN = [
    [/3243271|324[ -]3271/, "el teléfono de la oficina"],
    [/inmobiliaria@aclpropiedades\.com/, "el correo de la oficina"],
    [/Plaza San Luciano/, "la dirección de la oficina"],
  ];
  // Excepciones con motivo: datos de ejemplo del modo demo.
  const ALLOWED = new Set(["src/lib/seedData.js"]);

  for (const [pattern, what] of FORBIDDEN) {
    it(`nadie copia ${what}`, () => {
      const offenders = files.filter((f) => !ALLOWED.has(f) && pattern.test(readFileSync(f, "utf8")));
      expect(offenders, `usa src/lib/office.js en vez de copiar ${what}`).toEqual([]);
    });
  }
});

describe("516: domicilio completo y textos legales", () => {
  it("el domicilio completo trae número y código postal", () => {
    expect(officeFullAddress()).toBe("Blvd. Independencia 2600, Local 16, Plaza San Luciano, Estrella, 27010 Torreón, Coahuila");
    expect(officeLegalVars()).toEqual({ address: officeFullAddress(), email: OFFICE.email, phone: officePhoneNoBreak() });
  });

  it("en los textos el teléfono no se parte entre renglones", () => {
    expect(officePhoneNoBreak()).toBe("871\u00a0324\u00a03271");
    expect(officePhoneNoBreak()).not.toMatch(/ /);
  });

  for (const lang of ["es", "en"]) {
    it(`el aviso de privacidad y los términos (${lang}) no llevan una copia de los datos de la oficina`, () => {
      const text = readFileSync(`src/i18n/locales/${lang}.json`, "utf8");
      expect(text).not.toMatch(/Plaza San Luciano|inmobiliaria@aclpropiedades\.com|324 3271/);
      const locale = JSON.parse(text);
      const privacy = JSON.stringify(locale.privacy.sections);
      expect(privacy).toContain("{{address}}");
      expect(privacy).toContain("{{email}}");
      expect(JSON.stringify(locale.terms.sections)).toContain("{{address}}");
    });
  }
});
