// Dirección pública del sitio (https://tu-dominio.com, sin «/» al final), configurable por variable de entorno:
// SITE_URL o VITE_SITE_URL. Sin ninguna (o con algo que no sea https) se usa la dirección de producción que Vercel anuncia sola
// en VERCEL_PROJECT_PRODUCTION_URL (el dominio propio si ya está conectado; si no, la *.vercel.app del proyecto). El middleware de
// vista previa, el sitemap y el robots.txt la leen. DEFAULT_SITE_URL es solo el último recurso fuera de Vercel (pruebas, copia
// local): el 23 de diciembre de 2026 esa dirección ya no existía («DEPLOYMENT_NOT_FOUND»), no hay que confiar en ella.
export const DEFAULT_SITE_URL = "https://acl-propiedades.vercel.app";

function httpsOrigin(value) {
  try {
    const url = new URL(String(value || "").trim());
    if (url.protocol === "https:" && !url.search && !url.hash && url.pathname === "/") return url.origin;
  } catch {
    // vacío o inválido
  }
  return null;
}

export function resolveSiteUrl(env = {}) {
  // Vercel la da sin «https://» (p. ej. «www.midominio.com»).
  const vercelHost = env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${env.VERCEL_PROJECT_PRODUCTION_URL}` : "";
  return httpsOrigin(env.SITE_URL || env.VITE_SITE_URL) || httpsOrigin(vercelHost) || DEFAULT_SITE_URL;
}
