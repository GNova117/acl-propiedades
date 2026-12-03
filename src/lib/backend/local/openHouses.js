// Backend de modo demo (localStorage): casas abiertas (371). Replica las reglas de la migración 0148. Se juntan en localBackend.js.
import { PROPERTIES } from "../../seedData";
import { openHouseFields, upcomingOpenHouses, validateOpenHouse, HOME_OPEN_HOUSES } from "../../openHouses";
import { KEYS, readStore, writeStore, uid } from "./shared.js";

const sellable = (property) => Boolean(property) && property.active !== false && property.status === "disponible";

export const openHousesMethods = {
  async getOpenHouses({ propertyId, all = false } = {}) {
    const rows = readStore(KEYS.openHouses, []).filter((r) => !propertyId || r.property_id === propertyId).sort((a, b) => String(a.starts_at).localeCompare(String(b.starts_at)));
    return all ? rows : upcomingOpenHouses(rows);
  },

  async getUpcomingOpenHouses(limit = HOME_OPEN_HOUSES) {
    const properties = new Map(readStore(KEYS.properties, PROPERTIES).map((p) => [p.id, p]));
    return upcomingOpenHouses(readStore(KEYS.openHouses, []))
      .filter((r) => sellable(properties.get(r.property_id)))
      .slice(0, limit)
      .map((r) => ({ ...r, property: properties.get(r.property_id) }));
  },

  async addOpenHouse(data) {
    const problem = validateOpenHouse(data);
    if (problem) throw new Error(problem);
    const record = { id: uid("oh"), ...openHouseFields(data), created_at: new Date().toISOString() };
    writeStore(KEYS.openHouses, [...readStore(KEYS.openHouses, []), record]);
    return record;
  },

  async deleteOpenHouse(id) {
    writeStore(KEYS.openHouses, readStore(KEYS.openHouses, []).filter((r) => r.id !== id));
  },
};
