import { describe, expect, it } from "vitest";
import { hasTestimonialExtras, isPriceStale, monthYear, priceAgeMonths, saveTestimonialWithFallback, testimonialExtras, videoLink, withoutTestimonialExtras } from "./testimonialMedia";

describe("videoLink", () => {
  it("solo https; un archivo se reproduce en la página y lo demás es un enlace con su sitio", () => {
    expect(videoLink("https://cdn.example.com/video.mp4")).toMatchObject({ kind: "file", url: "https://cdn.example.com/video.mp4" });
    expect(videoLink("https://www.youtube.com/watch?v=abc")).toMatchObject({ kind: "link", host: "YouTube" });
    expect(videoLink("https://youtu.be/abc")).toMatchObject({ kind: "link", host: "YouTube" });
    expect(videoLink("https://m.facebook.com/watch/1")).toMatchObject({ kind: "link", host: "Facebook" });
    expect(videoLink("https://mi-sitio.mx/testimonio")).toMatchObject({ kind: "link", host: "mi-sitio.mx" });
  });
  it("rechaza lo que no es https o no es una dirección", () => {
    for (const bad of ["http://x.com/v.mp4", "javascript:alert(1)", "data:video/mp4;base64,AAAA", "no es un enlace", "", null, undefined]) expect(videoLink(bad), String(bad)).toBeNull();
  });
});

describe("testimonialExtras", () => {
  it("normaliza origen, fecha, propiedad y video", () => {
    expect(testimonialExtras({ source: "google", testimonial_date: "2026-03-10", property_id: " p1 ", video_url: "https://youtu.be/x" })).toEqual({ source: "google", testimonial_date: "2026-03-10", property_id: "p1", video_url: "https://youtu.be/x" });
  });
  it("lo inválido queda en su valor de partida", () => {
    expect(testimonialExtras({ source: "tiktok", testimonial_date: "10/03/2026", property_id: " ", video_url: "http://x.com/v.mp4" })).toEqual({ source: "directo", testimonial_date: null, property_id: null, video_url: null });
    expect(testimonialExtras()).toEqual({ source: "directo", testimonial_date: null, property_id: null, video_url: null });
  });
});

describe("respaldo si la base aún no tiene las columnas", () => {
  const missing = (e) => e?.code === "42703";
  it("detecta si se capturó algo nuevo", () => {
    expect(hasTestimonialExtras({ source: "directo", testimonial_date: null, property_id: null, video_url: null })).toBe(false);
    expect(hasTestimonialExtras({ source: "google" })).toBe(true);
    expect(hasTestimonialExtras({ video_url: "https://x.com/v" })).toBe(true);
  });
  it("reintenta sin lo nuevo solo si no había nada nuevo", async () => {
    const calls = [];
    const run = async (row) => (calls.push(row), "source" in row ? { error: { code: "42703" } } : { data: { ok: true } });
    const base = { name: "A", quote: "q", ...testimonialExtras({}) };
    expect((await saveTestimonialWithFallback(base, run, missing)).data).toEqual({ ok: true });
    expect(calls[1]).toEqual({ name: "A", quote: "q" });
    const withData = await saveTestimonialWithFallback({ ...base, source: "google" }, async () => ({ error: { code: "42703" } }), missing);
    expect(withData.error.code).toBe("42703");
    expect(withoutTestimonialExtras({ name: "A", source: "x", photo_url: "y" })).toEqual({ name: "A" });
  });
});

describe("fechas", () => {
  it("mes y año", () => {
    expect(monthYear("2026-03-10", "es-MX")).toMatch(/marzo/i);
    expect(monthYear("2026-03-10", "en-US")).toMatch(/March 2026/);
    expect(monthYear(null)).toBe("");
    expect(monthYear("nope")).toBe("");
  });
  it("antigüedad del precio por m² de una zona", () => {
    const now = Date.parse("2026-12-02T12:00:00");
    expect(priceAgeMonths("2026-06-02T00:00:00", now)).toBe(6);
    expect(priceAgeMonths("2026-06-03T00:00:00", now)).toBe(5);
    expect(priceAgeMonths("2026-12-01T00:00:00", now)).toBe(0);
    expect(priceAgeMonths(null, now)).toBeNull();
    expect(isPriceStale("2026-05-01T00:00:00", now)).toBe(true);
    expect(isPriceStale("2026-10-01T00:00:00", now)).toBe(false);
    expect(isPriceStale(null, now)).toBe(false);
  });
});
