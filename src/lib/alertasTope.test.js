import { describe, expect, it } from "vitest";
import { MAX_NOTIFICATIONS_PER_RUN, planNotifications } from "../../supabase/functions/alertas-propiedades/index.ts";

const property = { id: "p1", title: "Casa", status: "disponible", active: true, price: 900000, created_at: "2026-01-01T00:00:00Z" };
const alerts = Array.from({ length: 450 }, (_, i) => ({
  id: `a${i}`, kind: "price", property_id: "p1", active: true, price_at_subscribe: 1000000, created_at: "2026-01-01T00:00:00Z", contact_method: "email", email: "x@y.z",
}));

describe("alertas: tope de avisos por corrida", () => {
  it("revisa todas las alertas: las que siguen a las primeras 200 también reciben su aviso", () => {
    const last = alerts.at(-1);
    const deliveries = alerts.slice(0, -1).map((a) => ({ alert_id: a.id, property_id: "p1", kind: "price", price: 900000 }));
    expect(planNotifications({ alerts, properties: [property], deliveries }).map((n) => n.alert.id)).toEqual([last.id]);
  });

  it("manda hasta el tope por corrida y en las siguientes sigue con las demás, sin repetir", () => {
    const deliveries = [];
    const sent = [];
    for (let run = 0; run < 4; run += 1) {
      const plan = planNotifications({ alerts, properties: [property], deliveries });
      expect(plan.length).toBeLessThanOrEqual(MAX_NOTIFICATIONS_PER_RUN);
      for (const n of plan) {
        sent.push(n.alert.id);
        deliveries.push({ alert_id: n.alert.id, property_id: "p1", kind: "price", price: 900000 });
      }
    }
    expect(sent).toHaveLength(alerts.length);
    expect(new Set(sent).size).toBe(alerts.length);
  });
});
