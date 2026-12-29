import { NavLink } from "react-router-dom";
import { useTranslation } from "react-i18next";
import Logo from "./Logo";
import WhatsAppIcon from "./icons/WhatsAppIcon";
import { slugify } from "../lib/zoneLandingPages";
import { useLandingCities } from "../lib/useLandingCities";
import { analyticsAvailable } from "../lib/analytics";
import { openConsentPreferences } from "../lib/consent";
import "./Footer.css";
import { OFFICE, officeCityLine, officeStreetLine } from "../lib/office";

// Redes con dirección configurada en el build (variables VITE_*, ver .env.example); sin ella, el icono no se muestra.
const httpsOnly = (value) => {
  try {
    return new URL(String(value || "")).protocol === "https:" ? String(value) : null;
  } catch {
    return null;
  }
};
const SOCIAL = { linkedin: httpsOnly(import.meta.env.VITE_LINKEDIN_URL), instagram: httpsOnly(import.meta.env.VITE_INSTAGRAM_URL) };

function InstagramIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="0.8" fill="currentColor" />
    </svg>
  );
}

function FacebookIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M14.5 21v-7.5H17l.5-3.3h-3V8.1c0-.95.3-1.6 1.7-1.6H17.6V3.5c-.3 0-1.5-.1-2.8-.1-2.8 0-4.7 1.7-4.7 4.8v2.9H7v3.3h3.1V21h4.4z" />
    </svg>
  );
}

function LinkedInIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <rect x="3" y="9" width="3.5" height="11" rx="0.5" />
      <circle cx="4.75" cy="4.5" r="2.2" />
      <path d="M10 9h3.4v1.9c.7-1.3 2.2-2.2 4-2.2 3.4 0 5.1 2.2 5.1 5.9V20h-3.5v-5.9c0-1.9-.7-3.1-2.3-3.1-1.3 0-2 .9-2.4 1.8-.15.35-.2.85-.2 1.35V20H10V9z" />
    </svg>
  );
}

export default function Footer() {
  const { t } = useTranslation();
  const { cities } = useLandingCities(); // 506
  const year = new Date().getFullYear();

  return (
    <footer className="site-footer">
      <div className="container site-footer__grid">
        <div className="site-footer__brand">
          <Logo variant="white" size="md" />
          <p>{t("footer.tagline")}</p>
        </div>

        <div>
          <h2 className="site-footer__title">{t("footer.quickLinks")}</h2>
          <ul className="site-footer__links">
            <li><NavLink to="/">{t("nav.home")}</NavLink></li>
            <li><NavLink to="/propiedades">{t("nav.properties")}</NavLink></li>
            <li><NavLink to="/terrenos">{t("nav.land")}</NavLink></li>
            <li><NavLink to="/locales-comerciales">{t("nav.commercial")}</NavLink></li>
            <li><NavLink to="/favoritos">{t("favorites.title")}</NavLink></li>
            <li><NavLink to="/blog">{t("nav.blog")}</NavLink></li>
            <li><NavLink to="/calculadora">{t("nav.calculator")}</NavLink></li>
            <li><NavLink to="/simulador-credito">{t("nav.creditSim")}</NavLink></li>
            <li><NavLink to="/comparar-creditos">{t("nav.compareCredits")}</NavLink></li>
            <li><NavLink to="/guia-del-comprador">{t("nav.buyerGuide")}</NavLink></li>
            <li><NavLink to="/vende-tu-casa">{t("nav.sellHome")}</NavLink></li>
            <li><NavLink to="/nosotros">{t("nav.about")}</NavLink></li>
            <li><NavLink to="/mi-espacio">{t("nav.mySpace")}</NavLink></li>
            <li><NavLink to="/contacto">{t("nav.contact")}</NavLink></li>
          </ul>
        </div>

        <div>
          <h2 className="site-footer__title">{t("footer.zones")}</h2>
          <ul className="site-footer__links">
            {cities.map((city) => (
              <li key={city}>
                <NavLink to={`/propiedades/zona/${slugify(city)}`}>{city}</NavLink>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h2 className="site-footer__title">{t("footer.contactInfo")}</h2>
          <ul className="site-footer__links">
            {/* 516: domicilio completo, igual que en Contacto y en los datos para Google. */}
            <li>{officeStreetLine()}</li>
            <li>{officeCityLine()}</li>
            <li><a href={`tel:${OFFICE.phoneTel}`}>{OFFICE.phoneDisplay}</a></li>
            <li><a href={`mailto:${OFFICE.email}`}>{OFFICE.email}</a></li>
          </ul>
        </div>

        <div>
          <h2 className="site-footer__title">{t("footer.followUs")}</h2>
          <div className="site-footer__social">
            {OFFICE.facebook && (
              <a href={OFFICE.facebook} target="_blank" rel="noreferrer" aria-label="Facebook">
                <FacebookIcon />
              </a>
            )}
            {/* LinkedIn e Instagram solo aparecen si hay una dirección real (VITE_LINKEDIN_URL / VITE_INSTAGRAM_URL): un icono
                sin enlace no lleva a ningún lado y confunde a los lectores de pantalla. */}
            {SOCIAL.linkedin && (
              <a href={SOCIAL.linkedin} target="_blank" rel="noreferrer" aria-label="LinkedIn">
                <LinkedInIcon />
              </a>
            )}
            {(OFFICE.instagram || SOCIAL.instagram) && (
              <a href={OFFICE.instagram || SOCIAL.instagram} target="_blank" rel="noreferrer" aria-label="Instagram">
                <InstagramIcon />
              </a>
            )}
            {OFFICE.tiktok && (
              <a href={OFFICE.tiktok} target="_blank" rel="noreferrer">
                TikTok
              </a>
            )}
            {OFFICE.youtube && (
              <a href={OFFICE.youtube} target="_blank" rel="noreferrer">
                YouTube
              </a>
            )}
            <a href={OFFICE.whatsappUrl} target="_blank" rel="noreferrer" aria-label="WhatsApp">
              <WhatsAppIcon />
            </a>
          </div>
        </div>
      </div>

      <div className="container site-footer__legal">
        <p>{t("footer.creditNotice")}</p>
      </div>

      <div className="site-footer__bottom">
        <div className="container site-footer__bottom-row">
          <span>&copy; {year} ACL Propiedades. {t("footer.rights")}</span>
          <NavLink to="/aviso-de-privacidad">{t("footer.privacyLink")}</NavLink>
          <NavLink to="/carta-de-derechos">{t("footer.rightsLink")}</NavLink>
          <NavLink to="/terminos-y-condiciones">{t("footer.termsLink")}</NavLink>
          {analyticsAvailable && (
            <button type="button" className="site-footer__link-button" onClick={openConsentPreferences}>
              {t("cookieBanner.preferences")}
            </button>
          )}
        </div>
      </div>
    </footer>
  );
}
