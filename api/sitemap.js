// Función serverless de Vercel (primera en este proyecto — el resto del
// sitio es una SPA estática sobre Supabase). Sirve /sitemap.xml en vivo,
// consultado en cada visita en vez de generado en build, según lo pedido:
// las propiedades cambian por Supabase de forma independiente a los
// deploys, así que un sitemap estático quedaría desactualizado entre uno
// y otro. Usa la llave pública (anon) — RLS ya permite lectura pública de
// properties, no hace falta la service role aquí.
import { createClient } from "@supabase/supabase-js";
import { CITIES_SETTING_KEY, colonyPath, DEFAULT_LANDING_CITIES, normalizeLandingCities, slugify } from "../src/lib/zoneLandingPages.js";
import { propertyPath } from "../src/lib/propertyUrl.js";
import { resolveSiteUrl } from "../server/siteUrl.js";
import { typeCityPages } from "../src/lib/typeCityPages.js";
import { buildBlogRss, buildSitemapXml, developmentSitemapUrls, propertyInSitemap, sitemapImages } from "../server/sitemapXml.js";

// Dirección pública (variable SITE_URL / VITE_SITE_URL; ver server/siteUrl.js).
const SITE_URL = resolveSiteUrl(process.env);
// Los apartados de rentas, terrenos, naves, locales, blog y testimonios no van aquí: solo se listan cuando tienen algo (877).
const STATIC_PATHS = [
  "/", "/propiedades", "/calculadora", "/simulador-credito", "/comparar-creditos", "/vende-tu-casa", "/guia-del-comprador", "/preguntas-frecuentes",
  "/nosotros", "/contacto", "/aviso-de-privacidad", "/carta-de-derechos", "/terminos-y-condiciones",
];
const SECTIONS = [
  ["/rentas", (row) => row.operation_type === "renta"],
  ["/terrenos", (row) => row.type === "terreno"],
  ["/naves-industriales", (row) => row.type === "nave_industrial"],
  ["/locales-comerciales", (row) => row.type === "local_comercial"],
];
const zonePaths = (cities) => cities.map((city) => `/propiedades/zona/${slugify(city)}`);

// El RSS del blog vive en esta misma función (/blog.xml) para no sumar otra.
async function blogRss(res) {
  const url = process.env.VITE_SUPABASE_URL;
  const key = process.env.VITE_SUPABASE_ANON_KEY;
  if (!url || !key) return res.status(503).send("");
  const { data, error } = await createClient(url, key)
    .from("blog_posts")
    .select("slug, title, excerpt, published_at")
    .eq("published", true)
    .lte("published_at", new Date().toISOString())
    .order("published_at", { ascending: false })
    .limit(30);
  if (error) return res.status(503).send("");
  res.setHeader("Content-Type", "application/rss+xml; charset=utf-8");
  res.setHeader("Cache-Control", "public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400");
  return res.status(200).send(buildBlogRss(SITE_URL, data));
}

export default async function handler(req, res) {
  if (req.query?.format === "rss") return blogRss(res);
  const urls = STATIC_PATHS.map((path) => ({ loc: `${SITE_URL}${path}` }));
  let cities = DEFAULT_LANDING_CITIES;

  const url = process.env.VITE_SUPABASE_URL;
  const key = process.env.VITE_SUPABASE_ANON_KEY;
  if (url && key) {
    try {
      const supabase = createClient(url, key);
      // 506: las ciudades con página propia las define el panel (si la tabla aún no existe o no hay valor, las de arranque).
      const { data: citySetting } = await supabase.from("site_settings").select("value").eq("key", CITIES_SETTING_KEY).maybeSingle();
      cities = normalizeLandingCities(citySetting?.value);
      const { data } = await supabase.from("properties").select("id, code, title, updated_at, zone, status, type, operation_type, main_image, images").eq("active", true);
      for (const [path, belongs] of SECTIONS) {
        if ((data || []).some((row) => row.status === "disponible" && belongs(row))) urls.push({ loc: `${SITE_URL}${path}` });
      }
      for (const row of data || []) {
        // Las vendidas y rentadas salen del sitemap pasadas unas semanas (ver server/sitemapXml.js).
        if (!propertyInSitemap(row)) continue;
        urls.push({ loc: `${SITE_URL}${propertyPath(row)}`, lastmod: row.updated_at ? row.updated_at.slice(0, 10) : undefined, images: sitemapImages(row) });
      }
      // Una página por colonia con al menos una propiedad disponible (las vacías no se listan: serían páginas casi sin contenido).
      const colonyPaths = new Set();
      for (const row of data || []) {
        const path = row.status === "disponible" ? colonyPath(row.zone, cities) : null;
        if (path) colonyPaths.add(path);
      }
      for (const path of [...colonyPaths].sort()) urls.push({ loc: `${SITE_URL}${path}` });
      // 876: páginas por tipo y ciudad con al menos tres disponibles.
      for (const city of cities) for (const page of typeCityPages(data, city)) urls.push({ loc: `${SITE_URL}${page.path}` });
      // Desarrollos publicados (torres y privadas) y su listado /desarrollos, con sus fotos (552). Si la tabla aún no existe,
      // `data` llega nulo y no se agrega nada.
      const { data: developments } = await supabase.from("developments").select("slug, updated_at, hero_image, images").eq("published", true);
      urls.push(...developmentSitemapUrls(SITE_URL, developments));
      const { data: posts } = await supabase.from("blog_posts").select("slug, updated_at, cover_image").eq("published", true);
      if ((posts || []).length) urls.push({ loc: `${SITE_URL}/blog` });
      for (const row of posts || []) {
        // 879: con su foto, igual que las propiedades.
        urls.push({ loc: `${SITE_URL}/blog/${row.slug}`, lastmod: row.updated_at ? row.updated_at.slice(0, 10) : undefined, images: sitemapImages({ main_image: row.cover_image }) });
      }
      const { count: testimonials } = await supabase.from("testimonials").select("id", { count: "exact", head: true }).eq("active", true);
      if (testimonials > 0) urls.push({ loc: `${SITE_URL}/testimonios` });
      // 880: la página de cada asesor que sale en Nosotros.
      const { data: advisors } = await supabase.from("advisors").select("slug").eq("active", true).eq("show_in_team", true);
      for (const row of advisors || []) if (row.slug) urls.push({ loc: `${SITE_URL}/asesor/${row.slug}` });
    } catch {
      // Si Supabase falla, el sitemap igual sirve las páginas estáticas
      // en vez de devolver un error — mejor un sitemap parcial que ninguno.
    }
  }

  for (const path of zonePaths(cities)) urls.push({ loc: `${SITE_URL}${path}` });
  const xml = buildSitemapXml(urls);

  res.setHeader("Content-Type", "application/xml");
  // s-maxage: la caché del CDN lo sirve (el robot no vuelve a consultar Supabase cada vez); el navegador lo guarda 1 hora.
  res.setHeader("Cache-Control", "public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400");
  res.status(200).send(xml);
}
