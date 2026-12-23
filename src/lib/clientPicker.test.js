import { describe, expect, it } from "vitest";
import { filterClients } from "./clientPicker";

const clients = [
  { id: "c1", name: "María José Pérez", phone: "871 555 1234", email: "majo@example.com" },
  { id: "c2", name: "José Ramírez", phone: "(871) 222-3333", email: "jose@example.com" },
  { id: "c3", name: "Ana Martínez", phone: "", email: "ana@correo.mx" },
  { id: "", name: "Sin id" },
];

describe("filterClients", () => {
  it("sin texto da todos los clientes con id, por nombre", () => {
    expect(filterClients(clients, "").map((c) => c.id)).toEqual(["c3", "c2", "c1"]);
  });

  it("busca sin acentos ni mayúsculas, palabra por palabra", () => {
    expect(filterClients(clients, "jose").map((c) => c.id)).toEqual(["c2", "c1"]);
    expect(filterClients(clients, "maria perez").map((c) => c.id)).toEqual(["c1"]);
  });

  it("primero los que empiezan con lo escrito", () => {
    expect(filterClients(clients, "jos").map((c) => c.id)).toEqual(["c2", "c1"]);
    expect(filterClients(clients, "ma").map((c) => c.id)).toEqual(["c1", "c3"]);
  });

  it("encuentra por teléfono aunque esté escrito con espacios, guiones o paréntesis", () => {
    expect(filterClients(clients, "2223333").map((c) => c.id)).toEqual(["c2"]);
    expect(filterClients(clients, "871 555").map((c) => c.id)).toEqual(["c1"]);
  });

  it("encuentra por correo y respeta el límite", () => {
    expect(filterClients(clients, "correo.mx").map((c) => c.id)).toEqual(["c3"]);
    expect(filterClients(clients, "", { limit: 1 })).toHaveLength(1);
  });
});
