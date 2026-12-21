import { beforeEach, describe, expect, it } from "vitest";
import { loadAgendaView, saveAgendaView } from "./agendaViewPreference";

describe("vista recordada de la Agenda", () => {
  beforeEach(() => {
    const mem = new Map();
    globalThis.localStorage = {
      getItem: (k) => (mem.has(k) ? mem.get(k) : null),
      setItem: (k, v) => mem.set(k, String(v)),
    };
  });

  it("sin nada guardado abre en el calendario", () => {
    expect(loadAgendaView()).toBe("calendar");
  });

  it("recuerda la última vista elegida", () => {
    saveAgendaView("day");
    expect(loadAgendaView()).toBe("day");
    saveAgendaView("list");
    expect(loadAgendaView()).toBe("list");
  });

  it("ignora valores que no son vistas", () => {
    saveAgendaView("mes");
    expect(loadAgendaView()).toBe("calendar");
    globalThis.localStorage.setItem("acl_agenda_view", "otra-cosa");
    expect(loadAgendaView()).toBe("calendar");
  });

  it("sin almacenamiento no truena y abre en el calendario", () => {
    globalThis.localStorage = {
      getItem: () => {
        throw new Error("bloqueado");
      },
      setItem: () => {
        throw new Error("bloqueado");
      },
    };
    expect(loadAgendaView()).toBe("calendar");
    expect(() => saveAgendaView("day")).not.toThrow();
  });
});
