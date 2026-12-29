import { describe, expect, it } from "vitest";
import { sortTeam } from "./aboutPage";
import { advisorZones, initialsOf } from "./advisorPage";
import { blogListPath, filterPosts, updatedLaterThanPublished } from "./blogPosts";
import { headingsOf } from "./blogMarkdown";
import { splitChatCodes } from "./chatLinks";
import { summarizeConversation, summarizeDevelopmentsForChat, withAmenities } from "./chatbot";
import { sortFavorites } from "./favoritesAlerts";

describe("auditoría 756–808", () => {
  it("ordena el equipo por número y después por nombre", () => {
    const team = [{ name: "Beto" }, { name: "Zoe", sort_order: 1 }, { name: "Ana" }];
    expect(sortTeam(team).map((a) => a.name)).toEqual(["Zoe", "Ana", "Beto"]);
  });

  it("saca iniciales y las zonas del asesor", () => {
    expect(initialsOf("ana maría pérez")).toBe("AM");
    expect(advisorZones([{ zone: "Centro" }, { zone: "Viñedos" }, { zone: "Viñedos" }, {}])).toEqual(["Viñedos", "Centro"]);
  });

  it("filtra el blog sin importar acentos y arma enlaces", () => {
    const posts = [{ title: "Crédito Infonavit", tags: ["torreón"] }, { title: "Vender tu casa", tags: [] }];
    expect(filterPosts(posts, { query: "credito" })).toHaveLength(1);
    expect(filterPosts(posts, { tag: "torreón" })).toHaveLength(1);
    expect(blogListPath({ category: "Créditos", page: 2 })).toBe("/blog?categoria=Cr%C3%A9ditos&pagina=2");
  });

  it("solo dice «actualizado» si se corrigió después", () => {
    expect(updatedLaterThanPublished({ published_at: "2026-01-01T10:00:00Z", updated_at: "2026-01-01T12:00:00Z" })).toBe(false);
    expect(updatedLaterThanPublished({ published_at: "2026-01-01T10:00:00Z", updated_at: "2026-02-01T10:00:00Z" })).toBe(true);
  });

  it("da un ancla distinta a cada subtítulo", () => {
    expect(headingsOf("## Gastos\n\ntexto\n\n## Gastos").map((h) => h.id)).toEqual(["gastos", "gastos-2"]);
  });

  it("vuelve tocables códigos, teléfonos, correos y enlaces del chat", () => {
    const parts = splitChatCodes("Ve ACL-1001, llama al 871 324 3271, escribe a hola@acl.mx o entra a /desarrollos/torre-uno.");
    expect(parts.find((p) => p.code)?.code).toBe("ACL-1001");
    expect(parts.filter((p) => p.href).map((p) => p.href)).toEqual(["tel:8713243271", "mailto:hola@acl.mx"]);
    expect(parts.find((p) => p.path)?.path).toBe("/desarrollos/torre-uno");
    expect(splitChatCodes("Cuesta $2,500,000 y mide 1200 m²")).toEqual([{ text: "Cuesta $2,500,000 y mide 1200 m²" }]);
  });

  it("filtra por amenidades y resume desarrollos y conversación", () => {
    expect(withAmenities([{ amenities: ["Jardín", "Alberca"] }, { amenities: [] }], ["jardin"])).toHaveLength(1);
    expect(summarizeDevelopmentsForChat([{ name: "Torre Uno", slug: "torre-uno", zone: "Centro", stage: "preventa", units: [{ price: 2000000, status: "disponible" }] }])).toContain("desde $2,000,000");
    expect(summarizeConversation([{ role: "user", content: "busco casa" }, { role: "assistant", content: "ok" }])).toBe("busco casa");
  });

  it("deja al final las favoritas que ya no están disponibles", () => {
    const list = [{ id: 1, price: 3, status: "disponible" }, { id: 2, price: 1, status: "vendida" }, { id: 3, price: 2, status: "disponible" }];
    expect(sortFavorites(list, "price_asc").map((p) => p.id)).toEqual([3, 1, 2]);
  });
});
