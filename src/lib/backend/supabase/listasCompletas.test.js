import { beforeEach, describe, expect, it, vi } from "vitest";

// PostgREST falso: nunca entrega más de 1000 filas por consulta y anota qué orden llevaba cada una.
const TOTAL = 1203;
const db = vi.hoisted(() => ({ error: null, orders: [], selects: [] }));
vi.mock("../../supabaseClient", () => ({
  supabase: {
    from: () => {
      const orders = [];
      const rows = Array.from({ length: TOTAL }, (_, id) => ({ id }));
      let select = "";
      const answer = (from, to) => {
        const error = typeof db.error === "function" ? db.error(select) : db.error;
        return error ? { data: null, error } : { data: rows.slice(from, Math.min(to, from + 999) + 1), error: null };
      };
      const query = {
        select: (cols) => ((select = cols), db.selects.push(cols), query),
        order: (column) => (orders.push(column), query),
        eq: () => query,
        gte: () => query,
        is: () => query,
        ilike: () => query,
        range: async (from, to) => (db.orders.push([...orders]), answer(from, to)),
        then: (resolve) => resolve(answer(0, Infinity)), // sin `range`: el corte de 1000 sin aviso
      };
      return query;
    },
    auth: { getSession: async () => ({ data: { session: null } }) },
  },
}));

const { salesMethods } = await import("./sales.js");
const { operationsMethods } = await import("./operations.js");
const { documentsMethods } = await import("./documents.js");
const { prospectsMethods } = await import("./prospects.js");
const { clientsMethods } = await import("./clients.js");
const { agendaMethods } = await import("./agenda.js");
const { catalogMethods } = await import("./catalog.js");
const { propertiesMethods } = await import("./properties.js");
const backend = { ...salesMethods, ...operationsMethods, ...documentsMethods, ...prospectsMethods, ...clientsMethods, ...agendaMethods, ...catalogMethods, ...propertiesMethods };

const LISTS = [
  "getVentas", "getLiquidaciones", "getCommissions", "getOpenOffers", "getPropertyHolds", "getDevelopmentHolds", "getPropertyContracts",
  "getExpenses", "getExpenseReports", "getMaterialsCatalog", "getLaborCatalog", "getRemodelProjects", "getInspections", "getValuationEstimates",
  "getSigningRequests", "getSolicitudesAvaluo", "getSolicitudesCredito", "getSelections", "getAlerts", "getProspectContactLog",
  "getAllClientLinks", "getVisitFeedback", "getZoneNames", "getProperties",
];

beforeEach(() => Object.assign(db, { error: null, orders: [], selects: [] }));

describe("listas del panel con más de 1000 registros", () => {
  it.each(LISTS)("%s las trae todas, con un orden que no empata", async (method) => {
    expect(await backend[method]()).toHaveLength(TOTAL);
    // La última columna del orden es única (si empatara, una fila podría repetirse en dos páginas y otra faltar).
    const unique = { getPropertyContracts: "property_id", getZoneNames: "name" }[method] || "id";
    expect(db.orders.length).toBe(2);
    for (const order of db.orders) expect(order.at(-1)).toBe(unique);
  });

  it("las dos bitácoras de Secretaría también", async () => {
    for (const kind of ["keys", "docs"]) expect(await backend.getSecretariaLog(kind)).toHaveLength(TOTAL);
  });

  it("sin la tabla en la base, las listas opcionales llegan vacías; otro error sí se avisa", async () => {
    db.error = { code: "42P01", message: "no existe" };
    for (const method of ["getCommissions", "getOpenOffers", "getPropertyHolds", "getDevelopmentHolds", "getPropertyContracts"]) expect(await backend[method]()).toEqual([]);
    db.error = { code: "500", message: "caída" };
    await expect(backend.getCommissions()).rejects.toMatchObject({ code: "500" });
    await expect(backend.getVentas()).rejects.toMatchObject({ code: "500" });
  });

  it("firmas: sin las columnas de la migración 0143 vuelve a pedir la lista sin ellas", async () => {
    db.error = (select) => (select.includes("viewed_at") ? { code: "42703" } : null);
    expect(await backend.getSigningRequests()).toHaveLength(TOTAL);
  });
});
