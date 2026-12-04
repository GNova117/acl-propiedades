import { describe, expect, it } from "vitest";
import { planNotifications } from "../../supabase/functions/alertas-propiedades/index.ts";

// «No avisar» una baja de precio (0144): la función de alertas respeta properties.price_alert_muted_price.
const alert = { id: "a1", kind: "price", property_id: "p1", active: true, price_at_subscribe: 1000000, created_at: "2026-01-01T00:00:00Z", contact_method: "email", email: "x@y.z" };
const property = { id: "p1", title: "Casa", status: "disponible", active: true, created_at: "2026-01-01T00:00:00Z" };
const plan = (price, muted) => planNotifications({ alerts: [alert], properties: [{ ...property, price, price_alert_muted_price: muted }], deliveries: [] });

describe("alertas de baja de precio con «no avisar»", () => {
  it("avisa una baja normal", () => {
    expect(plan(900000, null)).toHaveLength(1);
    expect(plan(900000, undefined)).toHaveLength(1); // base sin la columna
  });
  it("no avisa mientras el precio no baje del silenciado", () => {
    expect(plan(900000, 900000)).toHaveLength(0);
    expect(plan(950000, 900000)).toHaveLength(0);
  });
  it("sí avisa una baja posterior a la silenciada", () => {
    const [n] = plan(850000, 900000);
    expect(n.prices).toEqual({ p1: 850000 });
  });
  it("sin baja no avisa", () => {
    expect(plan(1000000, null)).toHaveLength(0);
  });
});

describe("alerta «avísame si se libera» (387)", () => {
  const available = { id: "a2", kind: "available", property_id: "p1", active: true, price_at_subscribe: null, created_at: "2026-01-01T00:00:00Z", contact_method: "email", email: "x@y.z", name: "Ana", phone: null };
  const run = (properties, deliveries = []) => planNotifications({ alerts: [available], properties, deliveries });

  it("avisa cuando la propiedad vuelve a estar disponible (la lista solo trae disponibles)", () => {
    const [n] = run([{ ...property, price: 1500000 }]);
    expect(n.kind).toBe("available");
    expect(n.propertyIds).toEqual(["p1"]);
    expect(n.aviso).toContain("ya está disponible otra vez");
  });

  it("no avisa mientras la propiedad sigue apartada (no está en la lista)", () => {
    expect(run([])).toHaveLength(0);
    expect(run([{ ...property, status: "apartada", price: 1500000 }])).toHaveLength(0);
  });

  it("avisa una sola vez", () => {
    expect(run([{ ...property, price: 1500000 }], [{ alert_id: "a2", property_id: "p1", kind: "available", price: null }])).toHaveLength(0);
  });
});
