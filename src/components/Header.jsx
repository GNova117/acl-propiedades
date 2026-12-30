import { useEffect, useId, useRef, useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import Logo from "./Logo";
import ThemeToggle from "./ThemeToggle";
import LanguageToggle from "./LanguageToggle";
import FavoritesLink from "./FavoritesLink";
import CompareLink from "./CompareLink";
import PropertyTypeIcon from "./PropertyTypeIcon";
import { db } from "../lib/dataStore";
import { OFFICE } from "../lib/office.js";
import { useMediaQuery } from "../lib/useMediaQuery";
import { useSectionVisibility } from "../lib/useSectionVisibility";
import { OPEN_MENU_EVENT, showsHeaderSearch } from "../lib/publicNav";
import "./Header.css";

// `typeKey`: si el tipo de propiedad correspondiente está desactivado
// (property_types.active) desde /admin/zonas, o está activo pero sin
// ninguna propiedad publicada, el enlace se oculta del menú en vez de
// llevar a un apartado sin nada — reaparece solo en cuanto se publica una.
// Inicio/Propiedades/Nosotros/Contacto no dependen de un tipo, siempre se
// muestran.
//
// Los apartados de propiedades van juntos bajo «Propiedades ▾» (PROPERTY_GROUP): con cada tipo en su propio enlace el
// menú llegó a 11 y ya no cabía en una laptop. En pantalla grande se abren en un panel con ícono y una línea de
// descripción; en el menú del teléfono se listan ya abiertos bajo el título «Propiedades».
const PROPERTY_GROUP = [
  { to: "/propiedades", key: "nav.allProperties", descKey: "nav.groupDesc.all", icon: "casa" },
  { to: "/rentas", key: "nav.rents", descKey: "nav.groupDesc.rents", icon: "renta" }, // 338
  // «Desarrollos» solo aparece si hay al menos uno publicado (si no, llevaría a una página vacía).
  { to: "/desarrollos", key: "nav.developments", descKey: "nav.groupDesc.developments", icon: "departamento", needsDevelopments: true },
  { to: "/terrenos", key: "nav.land", descKey: "nav.groupDesc.land", icon: "terreno", typeKey: "terreno" },
  { to: "/locales-comerciales", key: "nav.commercial", descKey: "nav.groupDesc.commercial", icon: "local_comercial", typeKey: "local_comercial" },
  { to: "/naves-industriales", key: "nav.industrial", descKey: "nav.groupDesc.industrial", icon: "nave_industrial", typeKey: "nave_industrial" },
];

const NAV_ITEMS = [
  { to: "/", key: "nav.home", end: true },
  { group: true, key: "nav.properties" },
  { to: "/vende-tu-casa", key: "nav.sellHome" },
  { to: "/blog", key: "nav.blog" },
  { to: "/nosotros", key: "nav.about" },
  { to: "/contacto", key: "nav.contact" },
  // 270: en teléfono el corazón de arriba pasa al menú con su nombre (en pantalla grande basta el ícono con su contador).
  { to: "/favoritos", key: "nav.favorites", mobileOnly: true },
];

// ¿La página abierta es de algún apartado de propiedades? (para marcar «Propiedades ▾» como activo, fichas incluidas).
const inPropertyGroup = (pathname) => PROPERTY_GROUP.some(({ to }) => pathname === to || pathname.startsWith(`${to}/`));

// Llave para «Rentas» (los demás íconos son los de cada tipo de propiedad).
function GroupIcon({ icon }) {
  if (icon === "renta") {
    return (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="7.5" cy="15.5" r="4.5" />
        <path d="m10.7 12.3 9.8-9.8M17 6l3 3M14.5 8.5l2 2" />
      </svg>
    );
  }
  return <PropertyTypeIcon type={icon} size={22} />;
}

function GroupLink({ item, onNavigate, t }) {
  return (
    <NavLink to={item.to} end onClick={onNavigate} className={({ isActive }) => `site-nav__group-link${isActive ? " active" : ""}`}>
      <span className="site-nav__group-icon" aria-hidden="true">
        <GroupIcon icon={item.icon} />
      </span>
      <span className="site-nav__group-text">
        <span className="site-nav__group-label">{t(item.key)}</span>
        <span className="site-nav__group-desc">{t(item.descKey)}</span>
      </span>
    </NavLink>
  );
}

// «Propiedades ▾» en pantalla grande: se abre con clic (o al pasar el mouse), se cierra con Escape, al hacer clic fuera,
// al salir el mouse o al cambiar de página. En el teléfono los enlaces van ya abiertos dentro del menú.
function PropertyMenu({ items, narrow, onNavigate, t }) {
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  const buttonRef = useRef(null);
  const closeTimer = useRef(null);
  const hoverOpenedAt = useRef(0);
  const panelId = useId();

  useEffect(() => setOpen(false), [pathname, narrow]);

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (e) => {
      if (!rootRef.current?.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      buttonRef.current?.focus();
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  useEffect(() => () => clearTimeout(closeTimer.current), []);

  if (narrow) {
    return (
      <>
        <span className="site-nav__group-title">{t("nav.properties")}</span>
        <ul className="site-nav__group-list">
          {items.map((item) => (
            <li key={item.to}>
              <GroupLink item={item} onNavigate={onNavigate} t={t} />
            </li>
          ))}
        </ul>
      </>
    );
  }

  // Solo el mouse abre y cierra al pasar: en pantallas táctiles grandes el toque ya hace clic.
  const onPointerEnter = (e) => {
    if (e.pointerType !== "mouse") return;
    clearTimeout(closeTimer.current);
    if (!open) hoverOpenedAt.current = Date.now();
    setOpen(true);
  };
  // Al llegar con el mouse el panel ya se abrió: el clic que suele venir justo después no debe cerrarlo.
  const onToggle = () => setOpen((v) => (v && Date.now() - hoverOpenedAt.current < 600 ? true : !v));
  const onPointerLeave = (e) => {
    if (e.pointerType !== "mouse") return;
    clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(() => setOpen(false), 180);
  };

  return (
    <div className="site-nav__group" ref={rootRef} onPointerEnter={onPointerEnter} onPointerLeave={onPointerLeave}>
      <button
        ref={buttonRef}
        type="button"
        className={`site-nav__group-toggle${inPropertyGroup(pathname) ? " active" : ""}`}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={onToggle}
      >
        {t("nav.properties")}
        <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>
      <div id={panelId} className="site-nav__panel" hidden={!open}>
        <ul>
          {items.map((item) => (
            <li key={item.to}>
              <GroupLink item={item} onNavigate={() => { setOpen(false); onNavigate(); }} t={t} />
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export default function Header() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  // 318: en teléfono el encabezado solo lleva logotipo, favoritos y menú; tema e idioma viven dentro del menú.
  const narrow = useMediaQuery("(max-width: 1180px)");
  const isSectionVisible = useSectionVisibility();
  const { pathname } = useLocation();
  const [hasDevelopments, setHasDevelopments] = useState(false);
  // 586: al girar o ensanchar la ventana el menú del teléfono desaparece; si seguía «abierto», la página no se desplazaba.
  useEffect(() => {
    if (!narrow) setOpen(false);
  }, [narrow]);
  // Menú del teléfono abierto: Escape lo cierra y el fondo no se desplaza detrás.
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [open]);

  // 607: «Menú» en la barra inferior del teléfono abre este mismo menú.
  useEffect(() => {
    const onOpen = () => setOpen(true);
    window.addEventListener(OPEN_MENU_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_MENU_EVENT, onOpen);
  }, []);

  useEffect(() => {
    db.getDevelopments({ publishedOnly: true }).then((list) => setHasDevelopments(list.length > 0)).catch(() => setHasDevelopments(false));
  }, []);

  const isVisible = (item) =>
    (!item.mobileOnly || narrow) && (!item.needsDevelopments || hasDevelopments) && (!item.typeKey || isSectionVisible(item.typeKey));
  const visibleNavItems = NAV_ITEMS.filter(isVisible);
  const visibleGroup = PROPERTY_GROUP.filter(isVisible);
  const closeMenu = () => setOpen(false);

  return (
    <header className="site-header">
      <div className="container site-header__inner">
        <NavLink to="/" className="site-header__logo" onClick={() => setOpen(false)}>
          <Logo size="sm" />
        </NavLink>

        <nav id="site-nav" className={`site-nav ${open ? "site-nav--open" : ""}`} aria-label={t("a11y.mainNav")}>
          <ul>
            {visibleNavItems.map((item) =>
              item.group ? (
                <li key="property-group" className="site-nav__group-item">
                  <PropertyMenu items={visibleGroup} narrow={narrow} onNavigate={closeMenu} t={t} />
                </li>
              ) : (
                <li key={item.to}>
                  <NavLink to={item.to} end={item.end} onClick={closeMenu} className={({ isActive }) => (isActive ? "active" : "")}>
                    {t(item.key)}
                  </NavLink>
                </li>
              ),
            )}
          </ul>
          {narrow && (
            <div className="site-nav__extras">
              <a className="btn btn-outline site-nav__call" href={`tel:${OFFICE.phoneTel}`}>
                {t("nav.call", { phone: OFFICE.phoneDisplay })}
              </a>
              <div className="site-nav__tools">
                <ThemeToggle />
                <LanguageToggle />
              </div>
            </div>
          )}
        </nav>

        <div className="site-header__actions">
          {/* 269: el teléfono de la oficina siempre a la vista en pantalla grande. */}
          {!narrow && (
            <a className="site-header__phone" href={`tel:${OFFICE.phoneTel}`}>
              <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z" />
              </svg>
              <span>{OFFICE.phoneDisplay}</span>
            </a>
          )}
          {/* 609: fuera de la portada y los listados no había buscador a la mano. */}
          {showsHeaderSearch(pathname) && (
            <Link to="/propiedades" state={{ focusSearch: true }} className="icon-toggle site-header__search" aria-label={t("a11y.searchProperties")} title={t("a11y.searchProperties")}>
              <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <circle cx="11" cy="11" r="7" />
                <path d="m21 21-4.5-4.5" />
              </svg>
            </Link>
          )}
          <CompareLink />
          <FavoritesLink />
          {!narrow && (
            <>
              <ThemeToggle />
              <LanguageToggle />
            </>
          )}
          <button
            type="button"
            className="site-header__burger"
            onClick={() => setOpen((v) => !v)}
            aria-controls="site-nav"
            aria-label={t(open ? "a11y.closeMenu" : "a11y.openMenu")}
            aria-expanded={open}
          >
            <span />
            <span />
            <span />
          </button>
        </div>
      </div>
    </header>
  );
}
