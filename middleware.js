// Routing Middleware de Vercel (edge, corre antes que el rewrite de la SPA
// en vercel.json). Este sitio es 100% cliente — sin esto, WhatsApp/
// Facebook/etc. jamás ven el título/imagen reales de una página al
// generar la vista previa de un link, porque su robot no ejecuta
// JavaScript y solo ve el index.html genérico (ver Seo.jsx, que arma esos
// datos en el navegador, después de que el robot ya se fue).
//
// La solución NO es convertir el sitio entero a SSR (cambio de
// arquitectura grande, fuera de alcance) — es servirle a ESE robot en
// particular, en las rutas listadas en `config.matcher`, un HTML mínimo
// con las etiquetas og:*/twitter:* correctas: por propiedad
// (/propiedades/:id, foto real de la propiedad) o genéricas (home y demás
// páginas fijas, GENERIC_PAGES abajo, con DEFAULT_IMAGE). Cualquier visita
// real (o cualquier otro crawler no listado, incluido Googlebot que sí
// ejecuta JS) sigue exactamente el mismo camino de siempre — `next()` la
// deja pasar sin tocarla.
import { next } from "@vercel/functions";
import { resolveSiteUrl } from "./server/siteUrl.js";
import { parsePropertyRef, propertyPath } from "./src/lib/propertyUrl.js";
import { CITIES_SETTING_KEY, findCityBySlug, normalizeLandingCities } from "./src/lib/zoneLandingPages.js";
import { HOME_DESCRIPTION, HOME_TITLE, INDUSTRIAL_DESCRIPTION, PAGE_DESCRIPTIONS, PAGE_TITLES, PREVIEW_EN, cityDescription, colonyDescription } from "./src/lib/siteCopy.js";
import { developmentSeoDescription, isPrivada, unitFromParams, unitSeoText } from "./src/lib/developments.js";
import { parseTypeSlug } from "./src/lib/typeCityPages.js";
import { heroPhoto, heroPreloadLink } from "./src/lib/heroMedia.js";

export const config = {
  matcher: [
    "/",
    "/propiedades",
    "/propiedades/:id",
    "/propiedades/zona/:path*",
    "/asesor/:slug",
    "/terrenos",
    "/rentas",
    "/naves-industriales",
    "/locales-comerciales",
    "/nosotros",
    "/contacto",
    "/guia-del-comprador",
    "/seleccion/:token",
    "/favoritos",
    "/calculadora",
    "/vende-tu-casa",
    "/comparar-creditos",
    "/simulador-credito",
    "/blog",
    "/blog/:slug",
    "/desarrollos",
    "/desarrollos/:slug",
    "/testimonios",
    "/preguntas-frecuentes",
    "/aviso-de-privacidad",
    "/carta-de-derechos",
    "/terminos-y-condiciones",
  ],
};

// Dirección pública (variable SITE_URL / VITE_SITE_URL; ver server/siteUrl.js).
const SITE_URL = resolveSiteUrl(process.env);

// Solo bots de vista previa de links — no incluye navegadores normales. NO incluye a Google, Bing ni Apple (googlebot,
// bingbot, applebot): esos EJECUTAN JavaScript y deben ver el sitio de verdad (fotos, enlaces, datos estructurados), no
// el HTML mínimo de título y descripción que se les servía antes y que los dejaba con una página casi vacía.
const PREVIEW_BOT_PATTERN =
  /whatsapp|facebookexternalhit|facebot|twitterbot|linkedinbot|slackbot|telegrambot|discordbot|pinterest|redditbot|skypeuripreview|vkshare/i;

// Imagen de la marca (logo y texto sobre azul, hecha con scripts/build-og-image.mjs): para el inicio y las páginas sin
// foto propia. Las propiedades usan /api/og?id=… (su foto con el precio y los datos encima; si algo falla, esa función
// responde con esta misma imagen). Ver también Seo.jsx, que tiene su propia copia de esta ruta para el lado del
// navegador (no se puede compartir el módulo: ahí corre en el bundle de Vite, aquí en el edge).
const DEFAULT_IMAGE = `${SITE_URL}/og-default.png`;

// Título/descripción de cada página genérica, iguales a los que ya arma
// Seo.jsx del lado del cliente (ver cada page/*.jsx) — duplicados aquí a
// propósito por la misma razón de arriba, no por un import compartido.
const GENERIC_PAGES = {
  "/": { title: HOME_TITLE, description: HOME_DESCRIPTION },
  "/propiedades": {
    title: "Propiedades disponibles | ACL Propiedades",
    description: PAGE_DESCRIPTIONS["/propiedades"],
  },
  "/rentas": {
    title: "Propiedades en renta | ACL Propiedades",
    description: PAGE_DESCRIPTIONS["/rentas"],
  },
  "/terrenos": {
    title: "Terrenos disponibles | ACL Propiedades",
    description: PAGE_DESCRIPTIONS["/terrenos"],
  },
  "/locales-comerciales": {
    title: "Locales comerciales | ACL Propiedades",
    description: PAGE_DESCRIPTIONS["/locales-comerciales"],
  },
  "/naves-industriales": {
    title: "Naves industriales | ACL Propiedades",
    description: INDUSTRIAL_DESCRIPTION,
  },
  "/calculadora": {
    title: "Calculadora de valor de tu propiedad | ACL Propiedades",
    description: "Estima cuánto vale tu casa o terreno en La Comarca Lagunera según la zona, el tipo y la superficie.",
  },
  "/vende-tu-casa": {
    title: "Vende tu casa | ACL Propiedades",
    description: PAGE_DESCRIPTIONS["/vende-tu-casa"],
  },
  "/comparar-creditos": {
    title: "Comparar créditos hipotecarios | ACL Propiedades",
    description: "Compara INFONAVIT, bancario y FOVISSSTE y descubre cuál te conviene para comprar tu casa.",
  },
  "/simulador-credito": {
    title: "Simulador de crédito hipotecario | ACL Propiedades",
    description: PAGE_DESCRIPTIONS["/simulador-credito"],
  },
  "/desarrollos": {
    title: "Torres y desarrollos | ACL Propiedades",
    description: "Torres de departamentos y privadas residenciales en La Comarca Lagunera, con su disponibilidad al día. Elige tu departamento o tu lote.",
  },
  "/testimonios": {
    title: "Lo que dicen nuestros clientes | ACL Propiedades",
    description: "Opiniones de quienes ya compraron, vendieron o rentaron con ACL Propiedades en Torreón, Gómez Palacio, Lerdo, Matamoros, Francisco I. Madero y San Pedro.",
  },
  "/blog": {
    title: `${PAGE_TITLES["/blog"]} | ACL Propiedades`,
    description: "Artículos y guías sobre compra, venta, crédito y naves industriales en Torreón, Gómez Palacio, Lerdo, Matamoros, Francisco I. Madero y San Pedro.",
  },
  "/preguntas-frecuentes": {
    title: "Preguntas frecuentes | ACL Propiedades",
    description: "Gastos de escrituración, documentos, tiempos y créditos: respuestas a las dudas más comunes al comprar o vender una casa en Torreón y La Laguna.",
  },
  "/aviso-de-privacidad": {
    title: "Aviso de privacidad | ACL Propiedades",
    description: "Cómo cuidamos y usamos tus datos personales y cómo ejercer tus derechos ARCO.",
  },
  "/carta-de-derechos": {
    title: "Carta de derechos del cliente | ACL Propiedades",
    description: "Tus derechos como comprador, vendedor o arrendatario al trabajar con ACL Propiedades.",
  },
  "/terminos-y-condiciones": {
    title: "Términos y condiciones | ACL Propiedades",
    description: PAGE_DESCRIPTIONS["/terminos-y-condiciones"],
  },
  "/nosotros": {
    title: `${PAGE_TITLES["/nosotros"]} | ACL Propiedades`,
    description:
      "Somos una inmobiliaria especializada en la compra y venta de casas, departamentos, terrenos y naves industriales en La Comarca Lagunera.",
  },
  "/guia-del-comprador": {
    title: "Guía del comprador (PDF gratis) | ACL Propiedades",
    description: PAGE_DESCRIPTIONS["/guia-del-comprador"],
  },
  "/contacto": {
    title: `${PAGE_TITLES["/contacto"]} | ACL Propiedades`,
    description: PAGE_DESCRIPTIONS["/contacto"],
  },
};

// Las vistas previas se pueden guardar unos minutos (el CDN y WhatsApp): sin esto cada una consultaba Supabase.
const PREVIEW_HEADERS = { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=300, s-maxage=600, stale-while-revalidate=3600" };

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

// Selección de propiedades que un asesor manda por WhatsApp (/seleccion/<token>): la vista previa es genérica a propósito
// (no revela cuántas propiedades ni para quién) y no se indexa: el enlace es privado.
// Lista de favoritos compartida (/favoritos?lista=…): vista previa genérica y sin indexar (es una lista personal).
const FAVORITES_PAGE = {
  title: "Lista de propiedades | ACL Propiedades",
  description: "Te compartieron una lista de propiedades. Entra para ver fotos y precios, y guárdala en tus favoritos.",
};

const SELECTION_PAGE = {
  title: "Selección de propiedades | ACL Propiedades",
  description: "Tu asesor preparó una selección de propiedades para ti. Entra para ver fotos, precios y coordinar tu visita.",
};

function renderPreviewHtml({ title, description, url, image, noindex = false, article, lang = "es" }) {
  // Las imágenes propias (la de la marca y /api/og) miden 1200 × 630: se declara para que WhatsApp/Facebook no tengan que descargarla
  // para saberlo. Las de fuera (portada de un artículo, foto de un desarrollo) pueden ser de cualquier tamaño: no se declara nada.
  const ownSize = image && image.startsWith(SITE_URL) ? '\n<meta property="og:image:width" content="1200">\n<meta property="og:image:height" content="630">' : "";
  const imageTag = image
    ? `<meta property="og:image" content="${escapeHtml(image)}">\n<meta property="og:image:alt" content="${escapeHtml(article?.imageAlt || title)}">${ownSize}\n<meta name="twitter:image" content="${escapeHtml(image)}">`
    : "";
  const articleTags = article
    ? [["published_time", article.published], ["modified_time", article.modified], ["author", article.author]]
        .filter(([, value]) => value)
        .map(([key, value]) => `<meta property="article:${key}" content="${escapeHtml(value)}">\n`)
        .join("")
    : "";
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<title>${escapeHtml(title)}</title>
${noindex ? '<meta name="robots" content="noindex, nofollow, noarchive">\n' : ""}<meta property="og:type" content="${article ? "article" : "website"}">
${articleTags}<meta property="og:locale" content="${lang === "en" ? "en_US" : "es_MX"}">
<meta property="og:site_name" content="ACL Propiedades">
<meta property="og:title" content="${escapeHtml(title)}">
<meta property="og:description" content="${escapeHtml(description)}">
<meta property="og:url" content="${escapeHtml(url)}">
${imageTag}
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${escapeHtml(title)}">
<meta name="twitter:description" content="${escapeHtml(description)}">
</head>
<body>
<h1>${escapeHtml(title)}</h1>
<p>${escapeHtml(description)}</p>
</body>
</html>
`;
}

async function propertyPreviewResponse(param, lang) {
  const supabaseUrl = process.env.VITE_SUPABASE_URL;
  const supabaseKey = process.env.VITE_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !supabaseKey) return null;
  const ref = parsePropertyRef(param);
  if (!ref) return null;

  // La dirección puede traer el identificador (las de siempre) o el título y el código (las legibles).
  const filter = ref.kind === "code" ? `code=eq.${encodeURIComponent(ref.code)}` : `id=eq.${encodeURIComponent(ref.id)}`;
  const res = await fetch(
    `${supabaseUrl}/rest/v1/properties?${filter}&select=id,code,title,description,price,main_image,status`,
    { headers: { apikey: supabaseKey, Authorization: `Bearer ${supabaseKey}` } }
  );
  if (!res.ok) return null;
  const [property] = await res.json();
  if (!property) return null;
  const id = property.id;

  const price = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN", maximumFractionDigits: 0 }).format(
    Number(property.price) || 0
  );
  const sold = lang === "en" ? "Sold" : "Vendida";
  const rented = lang === "en" ? "Rented" : "Rentada";
  const html = renderPreviewHtml({
    lang,
    // Vendida o rentada: se dice así en la vista previa (antes seguía anunciando el precio como si estuviera a la venta).
    title: property.status === "vendida" ? `${sold}: ${property.title}` : property.status === "rentada" ? `${rented}: ${property.title}` : `${property.title} — ${price}`,
    description: (property.description || "").replace(/\s+/g, " ").trim().slice(0, 200),
    url: `${SITE_URL}${propertyPath(property)}${lang === "en" ? "?lang=en" : ""}`,
    image: `${SITE_URL}/api/og?id=${encodeURIComponent(id)}`,
  });
  return new Response(html, { headers: PREVIEW_HEADERS });
}

// Consulta de una fila pública en Supabase (anon). null si no hay base configurada, no existe o falla.
async function fetchRow(path) {
  const supabaseUrl = process.env.VITE_SUPABASE_URL;
  const supabaseKey = process.env.VITE_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !supabaseKey) return null;
  const res = await fetch(`${supabaseUrl}/rest/v1/${path}`, { headers: { apikey: supabaseKey, Authorization: `Bearer ${supabaseKey}` } });
  if (!res.ok) return null;
  const [row] = await res.json();
  return row || null;
}

const cleanText = (value, max = 200) => String(value || "").replace(/\s+/g, " ").trim().slice(0, max);
const titleCase = (slug) => slug.split("-").filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join(" ");

// /blog/<slug>: título, resumen y portada del artículo publicado.
async function blogPreview(slug, url, lang) {
  const post = await fetchRow(`blog_posts?slug=eq.${encodeURIComponent(slug)}&published=eq.true&select=*`);
  if (!post) return null;
  const english = lang === "en" && post.title_en;
  const title = english ? post.title_en : post.title;
  const excerpt = english ? post.excerpt_en : post.excerpt;
  return renderPreviewHtml({
    lang,
    title: `${title} | ACL Propiedades`,
    description: cleanText(excerpt) || (lang === "en" ? PREVIEW_EN : GENERIC_PAGES)["/blog"].description,
    url: english ? `${url}?lang=en` : url,
    image: post.cover_image || DEFAULT_IMAGE,
    article: { published: post.published_at, modified: post.updated_at || post.published_at, author: post.author_name, imageAlt: post.cover_alt || title },
  });
}

// /asesor/<slug> (tarjeta digital del asesor): su nombre, su descripción y su foto. Solo de quien está activo y se muestra en el
// equipo (las columnas que lee el público; el contacto no sale en la vista previa).
async function advisorPreview(slug, url) {
  const advisor = await fetchRow(`advisors?slug=eq.${encodeURIComponent(slug)}&active=eq.true&show_in_team=eq.true&select=name,bio,photo_url`);
  if (!advisor) return null;
  return renderPreviewHtml({
    title: `${advisor.name} — Asesor en ACL Propiedades`,
    description: cleanText(advisor.bio) || "Mis propiedades disponibles y cómo contactarme.",
    url,
    image: absoluteImage(advisor.photo_url) || DEFAULT_IMAGE, // una foto guardada como ruta del sitio también se ve en WhatsApp
  });
}

// Una foto guardada como ruta del propio sitio («/fotos/…») se vuelve dirección completa: WhatsApp no resuelve rutas relativas.
const absoluteImage = (src) => (!src ? "" : src.startsWith("/") ? `${SITE_URL}${src}` : src);

// /desarrollos/<slug>: nombre, precio desde, disponibles y entrega del desarrollo publicado (526; antes, solo el lema y, sin él,
// «Departamentos en desarrollo» también en una privada de casas).
// 525: con ?lote=2-6 o ?depto=801 (el enlace que se comparte desde la ficha de una unidad), la vista previa es la de ESA unidad:
// lote, manzana, modelo, medidas y precio, con la foto de su modelo.
async function developmentPreview(slug, url, searchParams) {
  const development = await fetchRow(
    `developments?slug=eq.${encodeURIComponent(slug)}&published=eq.true&select=name,slug,kind,zone,tagline,description,hero_image,delivery_date,models,units`
  );
  if (!development) return null;
  const heroImage = absoluteImage(development.hero_image) || DEFAULT_IMAGE;
  const unit = unitFromParams(development, searchParams);
  if (unit) {
    const { title, description } = unitSeoText(development, unit);
    const param = isPrivada(development) ? "lote" : "depto";
    return renderPreviewHtml({
      title: `${title} | ACL Propiedades`,
      description,
      url: `${url}?${param}=${encodeURIComponent(unit.number)}`,
      image: absoluteImage(unit.images[0]) || heroImage,
    });
  }
  return renderPreviewHtml({
    title: `${development.name} | ACL Propiedades`,
    description: developmentSeoDescription(development) || cleanText(development.tagline || development.description),
    url,
    image: heroImage,
  });
}

// /propiedades/zona/<ciudad>[/<colonia>]: páginas de aterrizaje por ciudad y colonia.
const TYPE_HEADINGS = { casa: "Casas", departamento: "Departamentos", terreno: "Terrenos", local_comercial: "Locales comerciales", nave_industrial: "Naves industriales" };

async function zonePreview(pathname, url) {
  const [, , , citySlug, colonySlug] = pathname.replace(/\/$/, "").split("/");
  // 506: las ciudades con página propia las define el panel (sin valor o sin la tabla: las de arranque).
  const setting = await fetchRow(`site_settings?key=eq.${CITIES_SETTING_KEY}&select=value`).catch(() => null);
  const city = findCityBySlug(citySlug, normalizeLandingCities(setting?.value));
  if (!city) return null;
  const typePage = parseTypeSlug(colonySlug);
  if (typePage) {
    const heading = `${TYPE_HEADINGS[typePage.type]} en ${typePage.operation} en ${city}`;
    return renderPreviewHtml({
      title: `${heading} | ACL Propiedades`,
      description: `${heading}: fotos, precios y ubicación de lo disponible hoy. Agenda tu visita con un asesor de ACL Propiedades.`,
      url,
      image: DEFAULT_IMAGE,
    });
  }
  const place = colonySlug ? `${titleCase(colonySlug)}, ${city}` : city;
  return renderPreviewHtml({
    title: `Propiedades en ${place} | ACL Propiedades`,
    // 566: el mismo texto que la página (lib/siteCopy.js).
    description: colonySlug ? colonyDescription(titleCase(colonySlug), city) : cityDescription(city),
    url,
    image: DEFAULT_IMAGE,
  });
}

// 547: en el inicio, el navegador pide la foto de la portada en cuanto llega el HTML (sin esperar a que la app la pinte). Solo
// en «/»: en las demás páginas esa foto no se usa.
const HOME_HEADERS = (() => {
  const link = heroPreloadLink(heroPhoto(process.env));
  return link ? { Link: link } : undefined;
})();

export default async function middleware(request) {
  const userAgent = request.headers.get("user-agent") || "";
  const { pathname, searchParams } = new URL(request.url);
  if (!PREVIEW_BOT_PATTERN.test(userAgent)) return pathname === "/" && HOME_HEADERS ? next({ headers: HOME_HEADERS }) : next();

  const match = pathname.match(/^\/propiedades\/([^/]+)\/?$/);
  const lang = searchParams.get("lang") === "en" ? "en" : "es"; // 869

  try {
    if (match) {
      const response = await propertyPreviewResponse(match[1], lang);
      return response || next();
    }

    const blogMatch = pathname.match(/^\/blog\/([^/]+)\/?$/);
    const developmentMatch = pathname.match(/^\/desarrollos\/([^/]+)\/?$/);
    const advisorMatch = pathname.match(/^\/asesor\/([a-z0-9]+(?:-[a-z0-9]+)*)\/?$/);
    const previewUrl = `${SITE_URL}${pathname}`;
    let dynamic = null;
    if (blogMatch) dynamic = await blogPreview(blogMatch[1], previewUrl, lang);
    else if (developmentMatch) dynamic = await developmentPreview(developmentMatch[1], previewUrl, searchParams);
    else if (advisorMatch) dynamic = await advisorPreview(advisorMatch[1], previewUrl);
    else if (/^\/propiedades\/zona\//.test(pathname)) dynamic = await zonePreview(pathname, previewUrl);
    if (dynamic) return new Response(dynamic, { headers: PREVIEW_HEADERS });
    if (blogMatch || developmentMatch || advisorMatch || pathname.startsWith("/propiedades/zona/")) return next();

    if (/^\/seleccion\/[0-9a-f]{32}\/?$/.test(pathname)) {
      const html = renderPreviewHtml({ ...SELECTION_PAGE, url: `${SITE_URL}${pathname}`, image: DEFAULT_IMAGE, noindex: true });
      return new Response(html, { headers: PREVIEW_HEADERS });
    }

    if (pathname.replace(/\/$/, "") === "/favoritos") {
      const html = renderPreviewHtml({ ...FAVORITES_PAGE, url: `${SITE_URL}/favoritos`, image: DEFAULT_IMAGE, noindex: true });
      return new Response(html, { headers: PREVIEW_HEADERS });
    }

    const key = pathname === "/" ? "/" : pathname.replace(/\/$/, "");
    const generic = (lang === "en" ? PREVIEW_EN : GENERIC_PAGES)[key];
    if (!generic) return next();

    const html = renderPreviewHtml({ ...generic, lang, url: `${SITE_URL}${pathname}${lang === "en" ? "?lang=en" : ""}`, image: DEFAULT_IMAGE });
    return new Response(html, { headers: PREVIEW_HEADERS });
  } catch {
    return next();
  }
}
