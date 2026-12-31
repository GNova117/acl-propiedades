// Backend con Supabase: operaciones compartidas con otras inmobiliarias (466, migración 0152). Se juntan en supabaseBackend.js.
import { supabase } from "../../supabaseClient";
import { sharedOperationFields, validateSharedOperation } from "../../sharedOperations";
import { isMissingTable, saveWithNewColumns } from "./shared.js";

export const sharedOperationsMethods = {
  // RLS: solo quien tiene el apartado Reportes. Sin la migración, devuelve [] (la tabla aún no existe).
  async getSharedOperations() {
    const { data, error } = await supabase.from("shared_operations").select("*").order("created_at", { ascending: false }).limit(500);
    if (error) {
      if (isMissingTable(error)) return [];
      throw error;
    }
    return data;
  },

  async addSharedOperation(form) {
    const errors = validateSharedOperation(form);
    if (Object.keys(errors).length) throw new Error(Object.values(errors)[0]);
    const { data, error } = await saveWithNewColumns(sharedOperationFields(form), ["venta_id"], (values) => supabase.from("shared_operations").insert(values).select().single());
    if (error) throw error;
    return data;
  },

  async updateSharedOperation(id, form) {
    const errors = validateSharedOperation(form);
    if (Object.keys(errors).length) throw new Error(Object.values(errors)[0]);
    const row = { ...sharedOperationFields(form), updated_at: new Date().toISOString() };
    const { data, error } = await saveWithNewColumns(row, ["venta_id"], (values) => supabase.from("shared_operations").update(values).eq("id", id).select().single());
    if (error) throw error;
    return data;
  },

  async deleteSharedOperation(id) {
    const { error } = await supabase.from("shared_operations").delete().eq("id", id);
    if (error) throw error;
  },
};
