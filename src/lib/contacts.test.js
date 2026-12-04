import { describe, expect, it } from "vitest";
import { filterContacts, unconvertedProspects } from "./contacts";

const prospect = (id, extra = {}) => ({ id, name: `P ${id}`, phone: null, email: null, stage: "nuevo", client_id: null, ...extra });

describe("unconvertedProspects (474)", () => {
  it("cuenta los prospectos abiertos que no son cliente", () => {
    const list = [prospect("a"), prospect("b", { stage: "negociacion" }), prospect("c", { stage: "cerrado" }), prospect("d", { stage: "perdido" })];
    expect(unconvertedProspects(list, []).map((p) => p.id)).toEqual(["a", "b"]);
  });

  it("no cuenta al que ya está ligado a un cliente", () => {
    expect(unconvertedProspects([prospect("a", { client_id: "c1" })], [])).toEqual([]);
  });

  it("no cuenta al que ya existe como cliente con el mismo teléfono (aunque venga con otro formato) o correo", () => {
    const clients = [{ id: "c1", phone: "+52 871 123 4567", email: "ANA@Ejemplo.mx" }];
    const list = [prospect("tel", { phone: "8711234567" }), prospect("mail", { email: "ana@ejemplo.mx" }), prospect("otro", { phone: "8710000000" })];
    expect(unconvertedProspects(list, clients).map((p) => p.id)).toEqual(["otro"]);
  });

  it("sin datos de contacto no se compara (dos prospectos sin teléfono no son el mismo)", () => {
    expect(unconvertedProspects([prospect("a")], [{ id: "c1", phone: null, email: null }]).map((p) => p.id)).toEqual(["a"]);
  });
});

describe("filterContacts", () => {
  const rows = [prospect("1", { name: "María López", phone: "871 555 0101" }), prospect("2", { name: "Juan", email: "juan@ejemplo.mx" })];
  it("busca por nombre, correo y teléfono", () => {
    expect(filterContacts(rows, "lópez").map((r) => r.id)).toEqual(["1"]);
    expect(filterContacts(rows, "JUAN@").map((r) => r.id)).toEqual(["2"]);
    expect(filterContacts(rows, "555-0101").map((r) => r.id)).toEqual(["1"]);
    expect(filterContacts(rows, "").length).toBe(2);
  });
});
