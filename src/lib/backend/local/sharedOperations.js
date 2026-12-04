// Backend de modo demo (localStorage): operaciones compartidas (466). Replica las reglas de la migración 0152. Se juntan en localBackend.js.
import { sharedOperationFields, validateSharedOperation } from "../../sharedOperations";
import { KEYS, readStore, writeStore, uid } from "./shared.js";

const check = (form) => {
  const errors = validateSharedOperation(form);
  if (Object.keys(errors).length) throw new Error(Object.values(errors)[0]);
};

export const sharedOperationsMethods = {
  async getSharedOperations() {
    return readStore(KEYS.sharedOperations, []).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  },

  async addSharedOperation(form) {
    check(form);
    const now = new Date().toISOString();
    const record = { id: uid("so"), ...sharedOperationFields(form), created_at: now, updated_at: now };
    writeStore(KEYS.sharedOperations, [record, ...readStore(KEYS.sharedOperations, [])]);
    return record;
  },

  async updateSharedOperation(id, form) {
    check(form);
    const rows = readStore(KEYS.sharedOperations, []);
    const idx = rows.findIndex((r) => r.id === id);
    if (idx === -1) throw new Error("Operación no encontrada");
    rows[idx] = { ...rows[idx], ...sharedOperationFields(form), updated_at: new Date().toISOString() };
    writeStore(KEYS.sharedOperations, rows);
    return rows[idx];
  },

  async deleteSharedOperation(id) {
    writeStore(KEYS.sharedOperations, readStore(KEYS.sharedOperations, []).filter((r) => r.id !== id));
  },

};
