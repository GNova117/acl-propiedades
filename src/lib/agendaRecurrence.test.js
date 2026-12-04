import { describe, expect, it } from "vitest";
import { MAX_OCCURRENCES, cancellableFromHere, recurrenceDates, seriesPosition } from "./agendaRecurrence";

describe("recurrenceDates", () => {
  it("semanal y cada 2 semanas", () => {
    expect(recurrenceDates("2026-12-28", "weekly", 3)).toEqual(["2026-12-28", "2027-01-04", "2027-01-11"]);
    expect(recurrenceDates("2026-12-07", "biweekly", 3)).toEqual(["2026-12-07", "2026-12-21", "2027-01-04"]);
  });

  it("mensual conserva el día y usa el último del mes si no existe", () => {
    expect(recurrenceDates("2026-11-30", "monthly", 4)).toEqual(["2026-11-30", "2026-12-30", "2027-01-30", "2027-02-28"]);
    expect(recurrenceDates("2027-01-31", "monthly", 3)).toEqual(["2027-01-31", "2027-02-28", "2027-03-31"]);
    expect(recurrenceDates("2028-01-31", "monthly", 2)).toEqual(["2028-01-31", "2028-02-29"]);
  });

  it("acota la cantidad y rechaza lo que no sirve", () => {
    expect(recurrenceDates("2026-12-01", "weekly", 99)).toHaveLength(MAX_OCCURRENCES);
    expect(recurrenceDates("2026-12-01", "weekly", 0)).toEqual(["2026-12-01"]);
    expect(recurrenceDates("2026-12-01", "weekly", "abc")).toEqual(["2026-12-01"]);
    expect(recurrenceDates("", "weekly", 3)).toEqual([]);
    expect(recurrenceDates("2026-12-01", "daily", 3)).toEqual([]);
  });

  it("no se mueve con el cambio de horario", () => {
    expect(recurrenceDates("2027-03-01", "weekly", 6)[5]).toBe("2027-04-05");
  });
});

describe("series", () => {
  const citas = [
    { id: "a", serie_id: "s", fecha: "2026-12-07", hora: "10:00:00", status: "realizada" },
    { id: "b", serie_id: "s", fecha: "2026-12-14", hora: "10:00:00", status: "confirmada" },
    { id: "c", serie_id: "s", fecha: "2026-12-21", hora: "10:00:00" },
    { id: "d", serie_id: "s", fecha: "2026-12-28", hora: "10:00:00", status: "cancelada" },
    { id: "x", serie_id: null, fecha: "2026-12-14", hora: "10:00:00" },
  ];

  it("dice el lugar dentro de la serie", () => {
    expect(seriesPosition(citas[1], citas)).toEqual({ index: 2, total: 4 });
    expect(seriesPosition(citas[4], citas)).toBeNull();
  });

  it("cancelar esta y las siguientes toca solo las que siguen confirmadas", () => {
    expect(cancellableFromHere(citas[1], citas).map((c) => c.id)).toEqual(["b", "c"]);
    expect(cancellableFromHere(citas[2], citas).map((c) => c.id)).toEqual(["c"]);
    expect(cancellableFromHere(citas[4], citas)).toEqual([]);
  });
});
