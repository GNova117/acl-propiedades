import { describe, expect, it } from "vitest";
import { NOTIFICATION_KINDS, advisorsMuting, pushKindOf, withoutMuted } from "./notificationPrefs.js";

describe("pushKindOf", () => {
  it("reconoce el aviso por su ruta o por un tipo explícito", () => {
    expect(pushKindOf({ url: "/admin/mensajes" })).toBe("push_messages");
    expect(pushKindOf({ url: "/admin/prospectos" })).toBe("push_prospects");
    expect(pushKindOf({ url: "/admin/clientes?registros=1" })).toBe("push_intake");
    expect(pushKindOf({ kind: "push_prospects", url: "/admin" })).toBe("push_prospects");
  });
  it("un aviso desconocido no es silenciable", () => {
    expect(pushKindOf({ url: "/admin" })).toBeNull();
    expect(pushKindOf({ kind: "inventado", url: "/otra" })).toBeNull();
    expect(pushKindOf(null)).toBeNull();
  });
});

describe("withoutMuted", () => {
  const subs = [{ id: 1, email: "Ana@acl.test" }, { id: 2, email: "beto@acl.test" }, { id: 3, email: "cris@acl.test" }];
  const prefs = [{ email: "ana@acl.test", muted: ["push_messages"] }, { email: "beto@acl.test", muted: ["push_prospects"] }];
  it("quita solo a quien silenció ese aviso, sin importar mayúsculas", () => {
    expect(withoutMuted(subs, prefs, "push_messages").map((s) => s.id)).toEqual([2, 3]);
    expect(withoutMuted(subs, prefs, "push_prospects").map((s) => s.id)).toEqual([1, 3]);
  });
  it("sin tipo o sin preferencias no quita a nadie", () => {
    expect(withoutMuted(subs, prefs, null)).toHaveLength(3);
    expect(withoutMuted(subs, [], "push_messages")).toHaveLength(3);
    expect(withoutMuted(subs, undefined, "push_messages")).toHaveLength(3);
  });
});

describe("advisorsMuting", () => {
  it("traduce correos silenciados a asesores", () => {
    const prefs = [{ email: "ana@acl.test", muted: ["digest_agenda"] }, { email: "beto@acl.test", muted: ["digest_followups"] }];
    const access = [{ email: "Ana@acl.test", advisor_id: "a1" }, { email: "beto@acl.test", advisor_id: "a2" }, { email: "ofi@acl.test", advisor_id: null }];
    expect([...advisorsMuting(prefs, access, "digest_agenda")]).toEqual(["a1"]);
    expect([...advisorsMuting(prefs, access, "digest_followups")]).toEqual(["a2"]);
    expect(advisorsMuting([], access, "digest_agenda").size).toBe(0);
  });
  it("el catálogo no tiene repetidos", () => {
    expect(new Set(NOTIFICATION_KINDS).size).toBe(NOTIFICATION_KINDS.length);
  });
});
