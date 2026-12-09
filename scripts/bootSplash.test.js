import { describe, expect, it } from "vitest";
import { BOOT_SPLASH_ID, bootSplashHtml, injectBootSplash } from "./bootSplash.js";
import { ACL_LOGO_ACCENT_PATH, ACL_LOGO_BASE_PATH } from "../src/lib/aclLogoPaths.js";

describe("pantalla de arranque en el HTML (538)", () => {
  it("pone el logo justo después de #root, oculto para lectores de pantalla", () => {
    const html = injectBootSplash('<body>\n    <div id="root"></div>\n  </body>');
    expect(html).toMatch(/<div id="root"><\/div>\s+<div id="boot-splash" class="loading-screen loading-screen--boot" aria-hidden="true">/);
    expect(html).toContain(ACL_LOGO_ACCENT_PATH);
    expect(html).toContain(ACL_LOGO_BASE_PATH);
  });

  it("sin JavaScript se esconde, para que se lea el aviso de <noscript>", () => {
    expect(bootSplashHtml()).toContain(`<noscript><style>#${BOOT_SPLASH_ID}{display:none}</style></noscript>`);
  });

  it("falla el build si index.html ya no tiene #root", () => {
    expect(() => injectBootSplash("<body></body>")).toThrow(/#root|id="root"/);
  });
});
