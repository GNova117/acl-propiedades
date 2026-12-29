export const OPEN_MENU_EVENT = "acl:open-menu";

// La portada y los listados ya traen su buscador; las fichas y lo demás no.
const HAS_OWN_SEARCH = /^\/($|propiedades\/?$|propiedades\/zona\/|rentas|terrenos|locales-comerciales|naves-industriales)/;
export const showsHeaderSearch = (pathname) => !HAS_OWN_SEARCH.test(pathname);

// 604: la dirección que se comparte en inglés lleva ?lang=en, para que quien la abre la reciba en inglés.
export function withLanguage(url, language) {
  if (!url) return url;
  const next = new URL(url, "https://sitio.local");
  if (String(language || "").startsWith("en")) next.searchParams.set("lang", "en");
  else next.searchParams.delete("lang");
  return next.origin === "https://sitio.local" ? `${next.pathname}${next.search}${next.hash}` : next.toString();
}
