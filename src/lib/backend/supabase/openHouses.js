// Backend con Supabase: casas abiertas (371, migración 0150). Se juntan en supabaseBackend.js.
import { supabase } from "../../supabaseClient";
import { openHouseFields, upcomingOpenHouses, HOME_OPEN_HOUSES } from "../../openHouses";
import { isMissingTable } from "./shared.js";

const PROPERTY_COLUMNS = "id, title, code, zone, price, status, main_image, images, operation_type, active";

export const openHousesMethods = {
  // De una propiedad. Sin `all`, solo las que no han pasado; el panel pide todas. RLS ya limita al público a las próximas de
  // propiedades activas y disponibles. Sin la migración devuelve [] (la tabla aún no existe).
  async getOpenHouses({ propertyId, all = false } = {}) {
    let query = supabase.from("open_houses").select("*").order("starts_at");
    if (propertyId) query = query.eq("property_id", propertyId);
    const { data, error } = await query.limit(200);
    if (error) {
      if (isMissingTable(error)) return [];
      throw error;
    }
    return all ? data : upcomingOpenHouses(data);
  },

  // Las próximas del sitio (inicio): cada una con su propiedad.
  async getUpcomingOpenHouses(limit = HOME_OPEN_HOUSES) {
    const rows = upcomingOpenHouses(await this.getOpenHouses());
    const ids = [...new Set(rows.map((r) => r.property_id))];
    if (ids.length === 0) return [];
    const { data, error } = await supabase.from("properties").select(PROPERTY_COLUMNS).in("id", ids);
    if (error) throw error;
    const byId = new Map((data || []).filter((p) => p.active && p.status === "disponible").map((p) => [p.id, p]));
    return rows.filter((r) => byId.has(r.property_id)).slice(0, limit).map((r) => ({ ...r, property: byId.get(r.property_id) }));
  },

  async addOpenHouse(data) {
    const { data: row, error } = await supabase.from("open_houses").insert(openHouseFields(data)).select().single();
    if (error) throw error;
    return row;
  },

  async deleteOpenHouse(id) {
    const { error } = await supabase.from("open_houses").delete().eq("id", id);
    if (error) throw error;
  },
};
