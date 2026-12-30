// 200 y 418: reglas del blog que comparten el modo demo y Supabase y las pantallas (migración 0137): categoría, etiquetas, autor, SEO,
// versión en inglés, dirección editable y publicación programada. Funciones puras.
import { urlSlug } from "./slug";
import { readingMinutes } from "./readingTime";

export const MAX_TAGS = 8;
export const MAX_TAG_LENGTH = 30;
export const BLOG_PAGE_SIZE = 9;
export const META_TITLE_MAX = 60;
export const META_DESCRIPTION_MAX = 160;

const text = (value) => String(value ?? "").trim() || null;

// Etiquetas escritas separadas por coma → lista limpia (sin repetir, sin vacías, en minúsculas, con tope).
export function parseTags(input) {
  const list = Array.isArray(input) ? input : String(input ?? "").split(",");
  const seen = new Set();
  const out = [];
  for (const raw of list) {
    const tag = String(raw ?? "").trim().toLowerCase().replace(/\s+/g, " ").slice(0, MAX_TAG_LENGTH);
    if (tag && !seen.has(tag)) {
      seen.add(tag);
      out.push(tag);
    }
  }
  return out.slice(0, MAX_TAGS);
}

// Los campos que se guardan igual al crear y al editar (la dirección y la publicación se resuelven aparte).
export function blogFields(data) {
  return {
    title: String(data.title ?? "").trim(),
    excerpt: text(data.excerpt),
    body: String(data.body ?? "").trim(),
    category: text(data.category),
    tags: parseTags(data.tags),
    author_name: text(data.author_name),
    meta_title: text(data.meta_title),
    meta_description: text(data.meta_description),
    title_en: text(data.title_en),
    excerpt_en: text(data.excerpt_en),
    body_en: text(data.body_en),
    cover_alt: text(data.cover_alt),
    cover_caption: text(data.cover_caption),
  };
}

// Las columnas nuevas (si la base aún no las tiene se guarda sin ellas, siempre que no se haya capturado ninguna).
export const BLOG_EXTRA_KEYS = ["category", "tags", "author_name", "meta_title", "meta_description", "title_en", "excerpt_en", "body_en", "cover_alt", "cover_caption"];
export const hasBlogExtras = (payload) => BLOG_EXTRA_KEYS.some((key) => (Array.isArray(payload[key]) ? payload[key].length > 0 : Boolean(payload[key])));
export const withoutBlogExtras = (payload) => Object.fromEntries(Object.entries(payload).filter(([key]) => !BLOG_EXTRA_KEYS.includes(key)));
export async function saveBlogWithFallback(payload, run, isMissing) {
  const result = await run(payload);
  if (result.error && isMissing(result.error) && !hasBlogExtras(payload)) return run(withoutBlogExtras(payload));
  return result;
}

// La dirección del artículo: la que se escribió (limpia) o, sin ella, la del título.
export const blogSlug = (slug, title) => urlSlug(slug) || urlSlug(title);

// Publicación: sin marcar «publicado» no hay fecha; marcado, la fecha elegida (programada) o la que ya tenía o la de ahora.
// publishAt: fecha-hora elegida (cualquier cosa que Date entienda) o "".
export function resolvePublication({ published, publishAt, currentPublishedAt }, now = Date.now()) {
  if (!published) return { published: false, published_at: currentPublishedAt ?? null };
  const chosen = Date.parse(publishAt || "");
  if (Number.isFinite(chosen)) return { published: true, published_at: new Date(chosen).toISOString() };
  return { published: true, published_at: currentPublishedAt || new Date(now).toISOString() };
}

// Un artículo se ve en el sitio si está publicado y su fecha ya llegó.
export function isLive(post, now = Date.now()) {
  if (!post?.published) return false;
  const at = Date.parse(post.published_at || "");
  return !Number.isFinite(at) || at <= now;
}
export const isScheduled = (post, now = Date.now()) => Boolean(post?.published) && Number.isFinite(Date.parse(post.published_at || "")) && Date.parse(post.published_at) > now;

// El texto del artículo en el idioma de quien lee. En inglés: la versión en inglés si hay título y cuerpo; si no, el español con la marca
// `translated: false` para avisarlo.
export function postText(post, language) {
  const english = String(language || "").startsWith("en") && text(post?.title_en) && text(post?.body_en);
  if (!english) return { title: post?.title ?? "", excerpt: post?.excerpt ?? null, body: post?.body ?? "", translated: false, lang: "es" };
  return { title: post.title_en, excerpt: text(post.excerpt_en), body: post.body_en, translated: true, lang: "en" };
}

export const metaTitleOf = (post, language) => text(post?.meta_title) ?? postText(post, language).title;
export const metaDescriptionOf = (post, language) => text(post?.meta_description) ?? postText(post, language).excerpt ?? undefined;

export const categoriesOf = (posts) => [...new Set((posts || []).map((p) => text(p?.category)).filter(Boolean))].sort((a, b) => a.localeCompare(b, "es"));

// Artículos parecidos: primero los de la misma categoría o con etiquetas en común (más coincidencias, más arriba), luego los más recientes.
export function relatedPosts(post, posts, limit = 3) {
  const tags = new Set(post?.tags || []);
  return (posts || [])
    .filter((p) => p.id !== post?.id)
    .map((p) => ({ p, score: (post?.category && p.category === post.category ? 2 : 0) + (p.tags || []).filter((t) => tags.has(t)).length, at: Date.parse(p.published_at || "") || 0 }))
    .sort((a, b) => b.score - a.score || b.at - a.at)
    .slice(0, limit)
    .map((entry) => entry.p);
}

// Una página de una lista: { items, page, pages, total } (la página se ajusta a lo que existe).
export function paginate(items, page = 1, size = BLOG_PAGE_SIZE) {
  const list = items || [];
  const pages = Math.max(1, Math.ceil(list.length / size));
  const current = Math.min(Math.max(1, Number.parseInt(page, 10) || 1), pages);
  return { items: list.slice((current - 1) * size, current * size), page: current, pages, total: list.length };
}

// Una fecha ISO → el valor de un <input type="datetime-local"> (hora local, sin segundos). "" si no hay fecha.
export function toDatetimeLocal(iso) {
  const at = new Date(iso || "");
  if (Number.isNaN(at.getTime())) return "";
  const pad = (n) => String(n).padStart(2, "0");
  return `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}T${pad(at.getHours())}:${pad(at.getMinutes())}`;
}

export const readMinutesOf = (post, language) => readingMinutes(postText(post, language).body);

// Cuántos artículos hacen falta para que el buscador valga la pena.
export const BLOG_SEARCH_MIN = 10;

const plain = (value) => String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

// Por etiqueta y por palabras (sin importar acentos ni mayúsculas) en título, resumen, categoría y etiquetas.
export function filterPosts(posts, { category = "", tag = "", query = "", language = "es" } = {}) {
  const words = plain(query).split(/\s+/).filter(Boolean);
  return (posts || []).filter((post) => {
    if (category && post.category !== category) return false;
    if (tag && !(post.tags || []).includes(tag)) return false;
    if (!words.length) return true;
    const text = postText(post, language);
    const haystack = plain([text.title, text.excerpt, post.category, ...(post.tags || [])].join(" "));
    return words.every((word) => haystack.includes(word));
  });
}

// La dirección de la lista con ese filtro (para que sean enlaces que Google puede seguir).
export function blogListPath({ category = "", tag = "", page = 1 } = {}) {
  const params = new URLSearchParams();
  if (category) params.set("categoria", category);
  if (tag) params.set("etiqueta", tag);
  if (Number(page) > 1) params.set("pagina", String(page));
  const search = params.toString();
  return search ? `/blog?${search}` : "/blog";
}

// 773: «Actualizado el…» solo si se corrigió al menos un día después de publicarse.
export function updatedLaterThanPublished(post) {
  const published = Date.parse(post?.published_at || "");
  const updated = Date.parse(post?.updated_at || "");
  return Number.isFinite(published) && Number.isFinite(updated) && updated - published >= 24 * 60 * 60 * 1000;
}

export const formatPostDate = (iso, locale) => new Date(iso).toLocaleDateString(locale === "en" ? "en-US" : "es-MX", { dateStyle: "long" });
