import { describe, expect, it } from "vitest";
import { noticeFor, normalizeNotice } from "./siteNotice";

const notice = { text: "Cerramos el lunes", textEn: "Closed Monday", from: "2027-01-01", to: "2027-01-04" };

describe("aviso temporal (1157)", () => {
  it("se muestra solo entre sus fechas y en el idioma de la pantalla", () => {
    expect(noticeFor(notice, "2026-12-31")).toBe("");
    expect(noticeFor(notice, "2027-01-04")).toBe("Cerramos el lunes");
    expect(noticeFor(notice, "2027-01-02", "en")).toBe("Closed Monday");
    expect(noticeFor(notice, "2027-01-05")).toBe("");
  });

  it("descarta lo incompleto o con las fechas al revés", () => {
    expect(normalizeNotice({ ...notice, text: " " })).toBeNull();
    expect(normalizeNotice({ ...notice, to: "2026-01-01" })).toBeNull();
  });
});
