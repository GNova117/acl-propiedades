import { describe, expect, it } from "vitest";
import { unreadUpdates } from "./siteUpdatesUnread";

const NOW = new Date("2026-12-02T18:00:00Z").getTime();
const daysAgo = (d) => new Date(NOW - d * 86400000).toISOString();
const upd = (id, d, by = "otro@correo.com") => ({ id, created_at: daysAgo(d), created_by: by });

describe("unreadUpdates", () => {
  it("son las posteriores a la última vez que se leyeron, las más nuevas primero", () => {
    const list = [upd("a", 5), upd("b", 1), upd("c", 3)];
    expect(unreadUpdates(list, daysAgo(4), "yo@correo.com", NOW).map((u) => u.id)).toEqual(["b", "c"]);
  });
  it("lo que escribió la propia persona no cuenta", () => {
    expect(unreadUpdates([upd("a", 1, "Yo@Correo.com"), upd("b", 1)], daysAgo(2), "yo@correo.com", NOW).map((u) => u.id)).toEqual(["b"]);
  });
  it("quien nunca las abrió solo ve las de los últimos 30 días", () => {
    expect(unreadUpdates([upd("viejo", 90), upd("reciente", 10)], null, "yo@correo.com", NOW).map((u) => u.id)).toEqual(["reciente"]);
  });
  it("sin novedades, nada", () => {
    expect(unreadUpdates([], null, "", NOW)).toEqual([]);
    expect(unreadUpdates(undefined, daysAgo(1), "", NOW)).toEqual([]);
  });
  it("ya leídas todas: nada", () => {
    expect(unreadUpdates([upd("a", 3)], daysAgo(1), "", NOW)).toEqual([]);
  });
});
