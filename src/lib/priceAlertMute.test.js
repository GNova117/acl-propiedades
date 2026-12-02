import { describe, expect, it } from "vitest";
import { planNotifications } from "../../supabase/functions/alertas-propiedades/index.ts";

// «No avisar» una baja de precio (0142): la función de alertas respeta properties.price_alert_muted_price.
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
