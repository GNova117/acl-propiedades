import { describe, expect, it, vi } from "vitest";
import { succeeded, withRunLog } from "./jobRun";

describe("jobRun", () => {
  it("cuenta como funcionado cuando no hubo error y algo salió (o no había qué mandar)", () => {
    expect(succeeded(200, { results: {} })).toBe(true);
    expect(succeeded(200, { skipped: "sin errores nuevos" })).toBe(true);
    expect(succeeded(200, { results: { a: "enviado", b: "error: x" } })).toBe(true);
    expect(succeeded(200, { results: { a: "error WhatsApp: token vencido" } })).toBe(false);
    expect(succeeded(200, { ok: false, error: "whatsapp_not_configured" })).toBe(false);
    expect(succeeded(200, { skipped: "fuera de horario (8 am a 8 pm, hora de México)" })).toBe(false);
    expect(succeeded(500, { error: "x" })).toBe(false);
  });

  it("anota solo los éxitos y no cambia la respuesta aunque anotar falle", async () => {
    const record = vi.fn().mockRejectedValue(new Error("sin tabla"));
    const ok = await withRunLog("x", async () => Response.json({ results: {} }), record)();
    expect(await ok.json()).toEqual({ results: {} });
    expect(record).toHaveBeenCalledWith("x");

    record.mockClear();
    await withRunLog("x", async () => new Response("unauthorized", { status: 401 }), record)();
    expect(record).not.toHaveBeenCalled();
  });
});
