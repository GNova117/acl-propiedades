import { useEffect } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useFavorites } from "../context/useFavorites.js";
import "./PublicTabBar.css";
import { OPEN_MENU_EVENT } from "../lib/publicNav";

// Barra inferior del sitio público en el teléfono: las tres cosas que más se buscan, al alcance del pulgar. En la ficha de
// una propiedad no va: ahí ya hay su propia barra (agendar visita / WhatsApp) y las dos juntas taparían la página.
const ICONS = {
  search: "M11 4a7 7 0 100 14 7 7 0 000-14zM21 21l-4.5-4.5",
  heart: "M20.84 4.61a5.5 5.5 0 00-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 00-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 000-7.78z",
  phone: "M22 16.92v3a2 2 0 01-2.18 2 19.8 19.8 0 01-8.63-3.07 19.5 19.5 0 01-6-6 19.8 19.8 0 01-3.07-8.67A2 2 0 014.11 2h3a2 2 0 012 1.72c.13.96.36 1.9.7 2.81a2 2 0 01-.45 2.11L8.09 9.91a16 16 0 006 6l1.27-1.27a2 2 0 012.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0122 16.92z",
  menu: "M3 6h18M3 12h18M3 18h18",
};

const TABS = [
  { to: "/propiedades", icon: "search", key: "search", end: false },
  { to: "/favoritos", icon: "heart", key: "favorites", end: true },
  { to: "/contacto", icon: "phone", key: "contact", end: true },
];

// eslint-disable-next-line react/only-export-components -- ayudante que vive junto a su componente
export const isPropertyDetailPath = (pathname) => /^\/propiedades\/(?!zona\/)[^/]+\/?$/.test(pathname);

export default function PublicTabBar() {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const { favorites } = useFavorites();
  // 709: la ficha de un desarrollo también tiene su barra de «Agendar visita / WhatsApp».
  const visible = !isPropertyDetailPath(pathname) && !/^\/desarrollos\/[^/]+\/?$/.test(pathname);

  // Deja lugar a la barra: el pie de página y el botón del chat suben (ver PublicTabBar.css).
  useEffect(() => {
    document.body.classList.toggle("has-tab-bar", visible);
    return () => document.body.classList.remove("has-tab-bar");
  }, [visible]);

  if (!visible) return null;
  return (
    <nav className="public-tab-bar" aria-label={t("tabBar.label")}>
      {TABS.map(({ to, icon, key, end }) => (
        <NavLink key={to} to={to} end={end} className={({ isActive }) => `public-tab-bar__tab${isActive ? " is-active" : ""}`}>
          <span className="public-tab-bar__icon">
            <svg viewBox="0 0 24 24" width="22" height="22" fill={key === "favorites" && favorites.length > 0 ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
              <path d={ICONS[icon]} />
            </svg>
            {key === "favorites" && favorites.length > 0 && <span className="public-tab-bar__count" aria-label={t("tabBar.favoritesCount", { count: favorites.length })}>{favorites.length}</span>}
          </span>
          <span>{t(`tabBar.${key}`)}</span>
        </NavLink>
      ))}
      <button type="button" className="public-tab-bar__tab" onClick={() => window.dispatchEvent(new Event(OPEN_MENU_EVENT))} aria-controls="site-nav">
        <span className="public-tab-bar__icon">
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true" focusable="false">
            <path d={ICONS.menu} />
          </svg>
        </span>
        <span>{t("tabBar.menu")}</span>
      </button>
    </nav>
  );
}
