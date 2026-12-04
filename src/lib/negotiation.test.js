import { describe, expect, it } from "vitest";
import { inNegotiation, negotiationByProperty, negotiationQueue } from "./negotiation";

const now = new Date("2026-12-10T12:00:00Z");
const offer = (over) => ({ id: Math.random().toString(), property_id: "p1", party: "cliente", amount: 1000000, status: "abierta", buyer_name: "Ana", created_at: "2026-12-09T10:00:00Z", ...over });

describe("negotiationByProperty", () => {
  it("solo cuentan las ofertas abiertas", () => {
    const map = negotiationByProperty([offer({ status: "rechazada" }), offer({ status: "aceptada" }), offer({ status: "retirada" })], now);
    expect(map.size).toBe(0);
  });
  it("cuenta, toma la mejor oferta de cliente y la última fecha", () => {
    const map = negotiationByProperty([
      offer({ amount: 900000, created_at: "2026-12-01T10:00:00Z" }),
      offer({ amount: 950000, buyer_name: "Beto", created_at: "2026-12-08T10:00:00Z" }),
      offer({ party: "propietario", amount: 1100000, created_at: "2026-12-05T10:00:00Z" }),
    ], now);
    expect(map.get("p1")).toMatchObject({ count: 3, best: { amount: 950000, party: "cliente", buyer_name: "Beto" }, lastAt: "2026-12-08T10:00:00Z", daysIdle: 2, stale: false });
  });
  it("sin ofertas de cliente, lo que pide el propietario (la más baja)", () => {
    const map = negotiationByProperty([offer({ party: "propietario", amount: 1200000 }), offer({ party: "propietario", amount: 1100000 })], now);
    expect(map.get("p1").best).toMatchObject({ amount: 1100000, party: "propietario" });
  });
  it("una oferta sin movimiento una semana o más queda estancada", () => {
    expect(negotiationByProperty([offer({ created_at: "2026-12-03T10:00:00Z" })], now).get("p1").stale).toBe(true);
    expect(negotiationByProperty([offer({ created_at: "2026-12-04T10:00:00Z" })], now).get("p1").stale).toBe(false);
  });
  it("tolera listas vacías o nulas", () => {
    expect(negotiationByProperty(null, now).size).toBe(0);
    expect(negotiationByProperty([], now).size).toBe(0);
  });
});

describe("inNegotiation y negotiationQueue", () => {
  const map = negotiationByProperty([offer({ property_id: "a", created_at: "2026-12-09T10:00:00Z", amount: 3 }), offer({ property_id: "b", created_at: "2026-11-20T10:00:00Z", amount: 1 }), offer({ property_id: "c", created_at: "2026-12-09T10:00:00Z", amount: 5 }), offer({ property_id: "d" })], now);
  const props = [{ id: "a", status: "disponible" }, { id: "b", status: "apartada" }, { id: "c", status: "disponible" }, { id: "d", status: "vendida" }, { id: "e", status: "disponible" }];
  it("una propiedad vendida o sin ofertas no está en negociación", () => {
    expect(inNegotiation(props[3], map)).toBe(false);
    expect(inNegotiation(props[4], map)).toBe(false);
    expect(inNegotiation(props[0], map)).toBe(true);
    expect(inNegotiation(props[1], map)).toBe(true);
  });
  it("la cola pone primero las estancadas y luego por monto", () => {
    expect(negotiationQueue(props, map).map((e) => e.property.id)).toEqual(["b", "c", "a"]);
  });
});
