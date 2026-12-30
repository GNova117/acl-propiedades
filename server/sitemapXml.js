// Piezas puras del sitemap (api/sitemap.js las usa): qué propiedades se listan y cómo se escribe el XML, con imágenes.

// Una propiedad vendida o rentada se deja en el sitemap unas semanas (para que Google vea el cambio) y luego sale: seguir mandando
// gente a fichas ya vendidas no sirve.
export const CLOSED_LISTING_DAYS = 45;

export function propertyInSitemap(row, now = new Date()) {
  if (row.status !== "vendida" && row.status !== "rentada") return true;
  const changed = row.updated_at ? new Date(row.updated_at).getTime() : 0;
  return Number.isFinite(changed) && now.getTime() - changed < CLOSED_LISTING_DAYS * 86400000;
}

export const escapeXml = (value) => String(value).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[c]);

// Hasta 10 fotos por página, solo direcciones https (Google Imágenes).
export function sitemapImages(row) {
  const list = [row.main_image, ...(Array.isArray(row.images) ? row.images : [])].filter((u) => typeof u === "string" && /^https:\/\//.test(u));
  return [...new Set(list)].slice(0, 10);
}

// 552: los desarrollos publicados. /desarrollos se lista solo si hay al menos uno (si no, la página está vacía), con la fecha
// del más reciente; cada desarrollo lleva su portada y su galería como imágenes, igual que las propiedades.
export function developmentSitemapUrls(siteUrl, rows) {
  const list = (rows || []).filter((row) => row?.slug);
  if (list.length === 0) return [];
  const day = (row) => (row.updated_at ? String(row.updated_at).slice(0, 10) : undefined);
  const latest = list.map(day).filter(Boolean).sort().pop();
  return [
    { loc: `${siteUrl}/desarrollos`, lastmod: latest },
    ...list.map((row) => ({ loc: `${siteUrl}/desarrollos/${row.slug}`, lastmod: day(row), images: sitemapImages({ main_image: row.hero_image, images: row.images }) })),
  ];
}

// 878: cada página declara su versión en español y en inglés (las mismas que sus <link hreflang>, ver lib/site.js).
const hreflangs = (loc) =>
  [["es", loc], ["en", `${loc}${loc.includes("?") ? "&" : "?"}lang=en`], ["x-default", loc]]
    .map(([lang, href]) => `<xhtml:link rel="alternate" hreflang="${lang}" href="${escapeXml(href)}"/>`)
    .join("");

// urls: [{ loc, lastmod?, images?: [url] }]
export function buildSitemapXml(urls) {
  const entry = (u) =>
    `  <url><loc>${escapeXml(u.loc)}</loc>${u.lastmod ? `<lastmod>${u.lastmod}</lastmod>` : ""}` +
    hreflangs(u.loc) +
    (u.images || []).map((src) => `<image:image><image:loc>${escapeXml(src)}</image:loc></image:image>`).join("") +
    "</url>";
  return (
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n` +
    urls.map(entry).join("\n") +
    `\n</urlset>\n`
  );
}

// 776: el canal RSS del blog, para quien lo sigue desde un lector.
export function buildBlogRss(siteUrl, posts) {
  const item = (post) => {
    const link = `${siteUrl}/blog/${post.slug}`;
    const date = Date.parse(post.published_at || "");
    return (
      `    <item><title>${escapeXml(post.title || "")}</title><link>${escapeXml(link)}</link><guid>${escapeXml(link)}</guid>` +
      (Number.isFinite(date) ? `<pubDate>${new Date(date).toUTCString()}</pubDate>` : "") +
      (post.excerpt ? `<description>${escapeXml(post.excerpt)}</description>` : "") +
      "</item>"
    );
  };
  return (
    `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0">\n  <channel>\n` +
    `    <title>ACL Propiedades: blog</title>\n    <link>${escapeXml(`${siteUrl}/blog`)}</link>\n` +
    `    <description>Consejos para comprar, vender y rentar en La Laguna.</description>\n    <language>es-MX</language>\n` +
    (posts || []).map(item).join("\n") +
    `\n  </channel>\n</rss>\n`
  );
}
