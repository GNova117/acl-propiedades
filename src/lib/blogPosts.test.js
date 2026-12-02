import { describe, expect, it } from "vitest";
import { BLOG_PAGE_SIZE, MAX_TAGS, blogFields, blogSlug, categoriesOf, hasBlogExtras, isLive, isScheduled, metaDescriptionOf, metaTitleOf, paginate, parseTags, toDatetimeLocal, postText, relatedPosts, resolvePublication, saveBlogWithFallback, withoutBlogExtras } from "./blogPosts";

const NOW = Date.parse("2026-12-02T12:00:00Z");
const day = (n) => new Date(NOW + n * 86400000).toISOString();

describe("parseTags", () => {
  it("separa por coma, limpia, no repite y respeta el tope", () => {
    expect(parseTags(" Crédito, infonavit ,CRÉDITO,, mudanza ")).toEqual(["crédito", "infonavit", "mudanza"]);
    expect(parseTags(Array.from({ length: 12 }, (_, i) => `t${i}`).join(","))).toHaveLength(MAX_TAGS);
    expect(parseTags(undefined)).toEqual([]);
    expect(parseTags(["a", "A", " b "])).toEqual(["a", "b"]);
  });
});

describe("blogFields y el respaldo", () => {
  it("normaliza: recorta, vacío es null y las etiquetas salen limpias", () => {
    const f = blogFields({ title: " T ", body: " B ", excerpt: " ", category: " Comprar ", tags: "a, b", author_name: "", title_en: " Title " });
    expect(f).toMatchObject({ title: "T", body: "B", excerpt: null, category: "Comprar", tags: ["a", "b"], author_name: null, title_en: "Title", body_en: null });
  });
  it("detecta si hay datos nuevos y los quita para una base sin las columnas", () => {
    expect(hasBlogExtras(blogFields({ title: "t", body: "b" }))).toBe(false);
    expect(hasBlogExtras(blogFields({ title: "t", body: "b", tags: "x" }))).toBe(true);
    expect(withoutBlogExtras(blogFields({ title: "t", body: "b", category: "c" }))).toEqual({ title: "t", body: "b", excerpt: null });
  });
  it("reintenta sin las columnas nuevas solo si no se capturó nada nuevo", async () => {
    const missing = (e) => e?.code === "42703";
    const calls = [];
    const run = async (row) => (calls.push(row), "category" in row ? { error: { code: "42703" } } : { data: { ok: true } });
    expect((await saveBlogWithFallback(blogFields({ title: "t", body: "b" }), run, missing)).data).toEqual({ ok: true });
    expect(calls).toHaveLength(2);
    const result = await saveBlogWithFallback(blogFields({ title: "t", body: "b", category: "c" }), async () => ({ error: { code: "42703" } }), missing);
    expect(result.error.code).toBe("42703");
  });
});

describe("blogSlug", () => {
  it("usa la dirección escrita (limpia) o la del título", () => {
    expect(blogSlug("Mi Artículo Nuevo!", "Otro título")).toBe("mi-articulo-nuevo");
    expect(blogSlug("", "Cómo comprar tu casa")).toBe("como-comprar-tu-casa");
    expect(blogSlug("  ", "")).toBe("");
  });
});

describe("publicación", () => {
  it("sin publicar no hay fecha nueva", () => {
    expect(resolvePublication({ published: false, publishAt: day(3) }, NOW)).toEqual({ published: false, published_at: null });
    expect(resolvePublication({ published: false, currentPublishedAt: day(-5) }, NOW).published_at).toBe(day(-5));
  });
  it("publicado: la fecha elegida (programada), o la que ya tenía, o ahora", () => {
    expect(resolvePublication({ published: true, publishAt: day(3) }, NOW).published_at).toBe(day(3));
    expect(resolvePublication({ published: true, publishAt: "", currentPublishedAt: day(-5) }, NOW).published_at).toBe(day(-5));
    expect(resolvePublication({ published: true }, NOW).published_at).toBe(day(0));
  });
  it("isLive e isScheduled", () => {
    expect(isLive({ published: true, published_at: day(-1) }, NOW)).toBe(true);
    expect(isLive({ published: true, published_at: day(2) }, NOW)).toBe(false);
    expect(isLive({ published: false, published_at: day(-1) }, NOW)).toBe(false);
    expect(isLive({ published: true, published_at: null }, NOW)).toBe(true);
    expect(isScheduled({ published: true, published_at: day(2) }, NOW)).toBe(true);
    expect(isScheduled({ published: true, published_at: day(-2) }, NOW)).toBe(false);
  });
});

describe("postText y SEO", () => {
  const post = { title: "Hola", excerpt: "Resumen", body: "Cuerpo", title_en: "Hello", excerpt_en: "Summary", body_en: "Body", meta_title: "Título SEO", meta_description: "" };
  it("en inglés usa la versión en inglés si está completa; si no, el español marcado", () => {
    expect(postText(post, "en")).toMatchObject({ title: "Hello", body: "Body", translated: true, lang: "en" });
    expect(postText(post, "es")).toMatchObject({ title: "Hola", translated: false, lang: "es" });
    expect(postText({ ...post, body_en: "" }, "en-US")).toMatchObject({ title: "Hola", translated: false, lang: "es" });
  });
  it("título y descripción para Google: los propios o los del artículo", () => {
    expect(metaTitleOf(post, "es")).toBe("Título SEO");
    expect(metaTitleOf({ ...post, meta_title: null }, "en")).toBe("Hello");
    expect(metaDescriptionOf(post, "es")).toBe("Resumen");
    expect(metaDescriptionOf({ ...post, excerpt: null }, "es")).toBeUndefined();
  });
});

describe("categorías, parecidos y páginas", () => {
  const posts = [
    { id: "1", category: "Comprar", tags: ["credito"], published_at: day(-1) },
    { id: "2", category: "Vender", tags: [], published_at: day(-2) },
    { id: "3", category: "Comprar", tags: ["credito", "infonavit"], published_at: day(-10) },
    { id: "4", category: null, tags: ["infonavit"], published_at: day(-3) },
  ];
  it("categorías únicas y ordenadas", () => {
    expect(categoriesOf(posts)).toEqual(["Comprar", "Vender"]);
    expect(categoriesOf(undefined)).toEqual([]);
  });
  it("parecidos: más coincidencias primero, luego los recientes, sin el mismo artículo", () => {
    expect(relatedPosts(posts[0], posts, 3).map((p) => p.id)).toEqual(["3", "2", "4"]);
    expect(relatedPosts(posts[0], posts, 1).map((p) => p.id)).toEqual(["3"]);
  });
  it("paginar ajusta la página a lo que existe", () => {
    const many = Array.from({ length: 20 }, (_, i) => i);
    expect(paginate(many, 1).items).toHaveLength(BLOG_PAGE_SIZE);
    expect(paginate(many, 3)).toMatchObject({ page: 3, pages: 3, total: 20 });
    expect(paginate(many, 99).page).toBe(3);
    expect(paginate(many, "x").page).toBe(1);
    expect(paginate([], 1)).toMatchObject({ page: 1, pages: 1, total: 0, items: [] });
  });
});

describe("toDatetimeLocal", () => {
  it("da el formato del campo de fecha y hora local, y vacío si no hay fecha", () => {
    expect(toDatetimeLocal("2026-12-02T15:30:00")).toBe("2026-12-02T15:30");
    expect(toDatetimeLocal("")).toBe("");
    expect(toDatetimeLocal("no es fecha")).toBe("");
    expect(toDatetimeLocal(undefined)).toBe("");
  });
  it("ida y vuelta con resolvePublication", () => {
    const local = toDatetimeLocal(new Date(2026, 11, 20, 9, 5).toISOString());
    expect(local).toBe("2026-12-20T09:05");
    expect(resolvePublication({ published: true, publishAt: local }).published_at).toBe(new Date(2026, 11, 20, 9, 5).toISOString());
  });
});
