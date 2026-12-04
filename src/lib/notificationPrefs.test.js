import { describe, expect, it } from "vitest";
import { NOTIFICATION_KINDS, cleanMuted, isEnabled, mutedCount, setEnabled } from "./notificationPrefs";
import { NOTIFICATION_KINDS as EDGE_KINDS } from "../../supabase/functions/_shared/notificationPrefs.js";

describe("preferencias de avisos (464)", () => {
  it("los ids coinciden con los de las funciones de avisos", () => {
    expect(NOTIFICATION_KINDS.map((k) => k.id)).toEqual(EDGE_KINDS);
  });
  it("sin nada guardado todo está encendido", () => {
    expect(isEnabled(undefined, "push_messages")).toBe(true);
    expect(isEnabled([], "digest_agenda")).toBe(true);
  });
  it("apagar y volver a encender", () => {
    const apagado = setEnabled([], "push_messages", false);
    expect(apagado).toEqual(["push_messages"]);
    expect(isEnabled(apagado, "push_messages")).toBe(false);
    expect(setEnabled(apagado, "push_messages", false)).toEqual(["push_messages"]); // no se repite
    expect(setEnabled(apagado, "push_messages", true)).toEqual([]);
  });
  it("ignora ids desconocidos y datos raros", () => {
    expect(cleanMuted(["push_messages", "inventado", "push_messages", 5])).toEqual(["push_messages"]);
    expect(cleanMuted("nada")).toEqual([]);
    expect(setEnabled([], "inventado", false)).toEqual([]);
    expect(mutedCount(["push_messages", "x"])).toBe(1);
  });
});
