import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import { PROSPECT_CHANNELS, becomesProspect, planPromotion, untouchedProspectOf } from "./messagePromotion";
import { localBackend } from "./localBackend";

// El modo demo guarda en localStorage: aquí se simula en memoria.
const store = new Map();
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k), clear: () => store.clear() };
globalThis.window = { localStorage: globalThis.localStorage, dispatchEvent() {}, addEventListener() {}, removeEventListener() {} };

const now = new Date("2026-12-30T18:00:00Z");
const advisors = [{ id: "a1", name: "Ana" }, { id: "a2", name: "Beto" }, { id: "a3", name: "Caro", active: false }];
const msg = (extra) => ({ id: "m1", name: "Luis", phone: "871 555 0101", email: "", message: "Hola", channel: "formulario", status: "nuevo", ...extra });

it("la lista de canales es la misma que en la base", () => {
  const sql = readFileSync(new URL("../../supabase/schema.sql", import.meta.url), "utf8");
  const list = sql.match(/function message_becomes_prospect[\s\S]*?in \(([^)]*)\)/)[1];
  expect([...list.matchAll(/'(\w+)'/g)].map((m) => m[1])).toEqual(PROSPECT_CHANNELS);
});

describe("becomesProspect", () => {
  it("solo mensajes de interesados, con contacto y sin spam", () => {
    expect(becomesProspect(msg())).toBe(true);
    expect(becomesProspect(msg({ channel: undefined }))).toBe(true);
    for (const extra of [{ channel: "visita" }, { channel: "asesor" }, { channel: "testimonio" }, { phone: "", email: "" }, { phone: "123" }, { status: "spam" }]) expect(becomesProspect(msg(extra))).toBe(false);
  });
});

describe("planPromotion", () => {
  it("crea uno con el asesor de menos carga, saltando ausentes e inactivos", () => {
    const prospects = [{ id: "p0", stage: "nuevo", advisor_id: "a1", created_at: "2026-11-01", phone: "8710000000" }];
    expect(planPromotion(msg(), { prospects, advisors, now }).create).toMatchObject({ stage: "nuevo", source: "sitio", advisor_id: "a2", message_id: "m1", notes: "Hola", created_by: "sitio" });
    const timeOff = [{ advisor_id: "a2", fecha_inicio: "2026-12-30", fecha_fin: "2026-12-30" }];
    expect(planPromotion(msg(), { prospects, advisors, timeOff, now }).create.advisor_id).toBe("a1");
    expect(planPromotion(msg(), { advisors: [], now }).create.advisor_id).toBeNull();
  });

  it("suma el mensaje al abierto; uno cerrado no cuenta", () => {
    const open = { id: "p1", stage: "negociacion", advisor_id: "a1", phone: "+52 871 555 0101", email: null, notes: "Antes", next_followup_at: "2027-01-20", created_at: "2026-12-01" };
    const plan = planPromotion(msg({ email: "luis@x.mx" }), { prospects: [open], advisors, now });
    expect(plan.update).toMatchObject({ id: "p1", fields: { advisor_id: "a1", email: "luis@x.mx", next_followup_at: "2026-12-30", notes: "Antes\nVolvió a escribir el 30/12/2026: Hola" } });
    expect(plan.update.fields).not.toHaveProperty("stage");
    expect(planPromotion(msg(), { prospects: [{ ...open, stage: "cerrado" }], advisors, now })).toHaveProperty("create");
  });

  it("una alerta trae qué busca", () => {
    const alerts = [{ kind: "search", active: true, phone: "528715550101", criteria: { type: "casa" }, created_at: "2026-12-30" }];
    expect(planPromotion(msg({ channel: "alerta" }), { advisors, alerts, now }).create).toMatchObject({ source: "alerta", search_criteria: { type: "casa" } });
  });
});

it("untouchedProspectOf: solo el que nadie ha tocado", () => {
  const p = { id: "p1", message_id: "m1", created_by: "sitio", stage: "nuevo" };
  expect(untouchedProspectOf(msg(), { prospects: [p] })).toBe(p);
  for (const extra of [{ stage: "contactado" }, { created_by: "ana@acl.mx" }, { last_contact_at: "x" }, { client_id: "c" }, { updated_at: "2026-12-31" }]) expect(untouchedProspectOf(msg(), { prospects: [{ ...p, ...extra }] })).toBeNull();
  expect(untouchedProspectOf(msg(), { prospects: [p], messages: [{ id: "m2", prospecto_id: "p1" }] })).toBeNull();
  expect(untouchedProspectOf(msg(), { prospects: [p], contacts: [{ prospecto_id: "p1" }] })).toBeNull();
});

describe("modo demo, de punta a punta", () => {
  beforeEach(() => store.clear());

  it("el mensaje crea al prospecto, el segundo se suma y el spam lo quita", async () => {
    const send = (message) => localBackend.submitContactMessage({ name: "Luis QA", email: "", phone: "871 555 0101", message, channel: "formulario" });
    const mine = async () => (await localBackend.getProspects()).filter((p) => p.name === "Luis QA");
    await send("Uno");
    let [message] = (await localBackend.getContactMessages()).filter((m) => m.name === "Luis QA");
    expect(await mine()).toHaveLength(1);
    expect((await mine())[0]).toMatchObject({ id: message.prospecto_id, created_by: "sitio" });
    expect((await mine())[0].advisor_id).toBeTruthy();

    await localBackend.updateContactMessageStatus(message.id, "spam");
    expect(await mine()).toHaveLength(0);
    await localBackend.updateContactMessageStatus(message.id, "nuevo");
    expect(await mine()).toHaveLength(1);

    await send("Dos");
    expect(await mine()).toHaveLength(1);
    expect((await mine())[0].notes).toMatch(/Uno\nVolvió a escribir el .*: Dos/);

    const [old] = await mine();
    const keep = await localBackend.addProspect({ name: "Otro QA", advisor_id: old.advisor_id });
    await localBackend.mergeProspects(keep.id, old.id);
    expect((await localBackend.getContactMessages()).filter((m) => m.name === "Luis QA").map((m) => m.prospecto_id)).toEqual([keep.id, keep.id]);
  });
});
