import { afterEach, describe, expect, it, vi } from "vitest";
import { ReadOnlyError, guardBackend, isWriteMethod, setReadOnlyMode } from "./readOnlyMode";

afterEach(() => setReadOnlyMode(false));

describe("isWriteMethod", () => {
  it("reconoce los métodos que escriben o gastan servicios", () => {
    for (const name of ["addProperty", "updateProperty", "deleteZone", "saveClientTramite", "setPropertyStatus", "toggleTestimonialActive", "renameZone", "mergeProspects", "uploadPortalDocument", "sendEmail", "requestAdCopy", "addRole", "addAccess"]) {
      expect(isWriteMethod(name), name).toBe(true);
    }
  });

  it("deja pasar lecturas y lo propio de la cuenta", () => {
    for (const name of ["getProperties", "getRoles", "findContactDuplicates", "countNewContactMessages", "listDevices", "signIn", "signOut", "updatePassword", "enrollMfa", "verifyMfa", "removeMfa", "touchDevice", "reportClientError", "reportUserProblem", "subscribeToChanges", "onAuthStateChange"]) {
      expect(isWriteMethod(name), name).toBe(false);
    }
  });
});

describe("guardBackend", () => {
  const make = () => {
    const backend = {
      mode: "test",
      getThing: vi.fn(async () => "cosa"),
      addThing: vi.fn(async function () {
        return this.getThing();
      }),
    };
    return { backend, db: guardBackend(backend) };
  };

  it("sin modo solo lectura todo funciona igual, también los métodos que se llaman entre sí", async () => {
    const { backend, db } = make();
    expect(await db.addThing()).toBe("cosa");
    expect(backend.addThing).toHaveBeenCalledTimes(1);
    expect(db.mode).toBe("test");
  });

  it("con solo lectura rechaza la escritura con un aviso claro, sin tocar el backend, y sigue leyendo", async () => {
    const { backend, db } = make();
    setReadOnlyMode(true);
    await expect(db.addThing()).rejects.toBeInstanceOf(ReadOnlyError);
    await expect(db.addThing()).rejects.toThrow(/solo lectura/);
    expect(backend.addThing).not.toHaveBeenCalled();
    expect(await db.getThing()).toBe("cosa");
  });

  it("apagar el modo (otra cuenta en el mismo navegador) vuelve a permitir escribir", async () => {
    const { db } = make();
    setReadOnlyMode(true);
    setReadOnlyMode(false);
    expect(await db.addThing()).toBe("cosa");
  });

  it("devuelve siempre la misma función (no rompe dependencias de React)", () => {
    const { db } = make();
    expect(db.addThing).toBe(db.addThing);
  });
});
