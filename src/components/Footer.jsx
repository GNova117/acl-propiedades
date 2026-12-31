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
import OfficeHoursLines from "./OfficeHoursLines";
import { useSectionVisibility } from "../lib/useSectionVisibility";
import { useMediaQuery } from "../lib/useMediaQuery";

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

// 615: los enlaces en tres grupos con título. `typeKey`: se oculta igual que en el menú de arriba (610).
const LINK_GROUPS = [
  { title: "footer.groupSearch", links: [["/", "nav.home"], ["/propiedades", "nav.properties"], ["/rentas", "nav.rents"], ["/terrenos", "nav.land", "terreno"], ["/locales-comerciales", "nav.commercial", "local_comercial"], ["/favoritos", "favorites.title"]] },
  { title: "footer.groupTools", links: [["/calculadora", "nav.calculator"], ["/simulador-credito", "nav.creditSim"], ["/comparar-creditos", "nav.compareCredits"], ["/guia-del-comprador", "nav.buyerGuide"], ["/preguntas-frecuentes", "footer.faqLink"], ["/mi-espacio", "nav.mySpace"]] },
  { title: "footer.groupCompany", links: [["/vende-tu-casa", "nav.sellHome"], ["/nosotros", "nav.about"], ["/testimonios", "footer.testimonials"], ["/blog", "nav.blog"], ["/contacto", "nav.contact"]] },
];

// 613: en el teléfono cada grupo se abre al tocarlo; en pantalla grande siempre abierto.
function FooterGroup({ title, narrow, children }) {
  if (narrow) {
    return (
      <details className="site-footer__group">
        <summary className="site-footer__title">{title}</summary>
        {children}
      </details>
    );
  }
  return (
    <div>
      <h2 className="site-footer__title">{title}</h2>
      {children}
    </div>
  );
}

export default function Footer() {
  const { t } = useTranslation();
  const { cities } = useLandingCities(); // 506
  const year = new Date().getFullYear();
  const isSectionVisible = useSectionVisibility();
  const narrow = useMediaQuery("(max-width: 640px)");

  return (
    <footer className="site-footer">
      <div className="container site-footer__grid">
        <div className="site-footer__brand">
          <Logo variant="white" size="md" />
          <p>{t("footer.tagline")}</p>
        </div>

        {LINK_GROUPS.map((group) => (
          <FooterGroup key={group.title} title={t(group.title)} narrow={narrow}>
            <ul className="site-footer__links">
              {group.links
                .filter(([, , typeKey]) => !typeKey || isSectionVisible(typeKey))
                .map(([to, key]) => (
                  <li key={to}><NavLink to={to}>{t(key)}</NavLink></li>
                ))}
            </ul>
          </FooterGroup>
        ))}

        <FooterGroup title={t("footer.zones")} narrow={narrow}>
          <ul className="site-footer__links">
            {cities.map((city) => (
              <li key={city}>
                <NavLink to={`/propiedades/zona/${slugify(city)}`}>{city}</NavLink>
              </li>
            ))}
          </ul>
        </FooterGroup>

        <div>
          <h2 className="site-footer__title">{t("footer.contactInfo")}</h2>
          <ul className="site-footer__links">
            {/* 516: domicilio completo, igual que en Contacto y en los datos para Google. */}
            <li>{officeStreetLine()}</li>
            <li>{officeCityLine()}</li>
            <li><a href={`tel:${OFFICE.phoneTel}`}>{OFFICE.phoneDisplay}</a></li>
            <li><a href={`mailto:${OFFICE.email}`}>{OFFICE.email}</a></li>
          </ul>
          {/* 612: el horario solo estaba en Contacto y Nosotros. */}
          <OfficeHoursLines className="site-footer__hours" />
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
