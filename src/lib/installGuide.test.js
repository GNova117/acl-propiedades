import { describe, expect, it } from "vitest";
import es from "../i18n/locales/es.json";
import en from "../i18n/locales/en.json";
import { GUIDES, guideFor, isIos } from "./installGuide";

const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/17.0 Safari/605.1.15";

describe("installGuide", () => {
  it("reconoce el dispositivo, incluido el iPad que se anuncia como Mac", () => {
    expect(guideFor({ userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)", maxTouchPoints: 5 })).toBe("ios");
    expect(guideFor({ userAgent: MAC, maxTouchPoints: 5 })).toBe("ios");
    expect(guideFor({ userAgent: MAC, maxTouchPoints: 0 })).toBe("mac");
    expect(guideFor({ userAgent: "Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/140", maxTouchPoints: 5 })).toBe("android");
    expect(guideFor({ userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140", maxTouchPoints: 10 })).toBe("windows");
    expect(isIos({ userAgent: MAC, maxTouchPoints: 0 })).toBe(false);
  });

  it("cada dispositivo tiene sus pasos en los dos idiomas", () => {
    for (const locale of [es, en])
      for (const guide of GUIDES) expect(locale.crmApp.guides[guide].steps.length, guide).toBeGreaterThan(1);
  });
});
