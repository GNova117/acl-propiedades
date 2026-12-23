import { useEffect, useState, useSyncExternalStore } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import useBusinessJsonLd from "../lib/useBusinessJsonLd";
import Seo from "../components/Seo";
import AdvisorCard from "../components/AdvisorCard";
import OfficeHoursLines from "../components/OfficeHoursLines";
import ServiceAreaMap from "../components/ServiceAreaMap";
import WhatsAppIcon from "../components/icons/WhatsAppIcon";
import { ABOUT_PHOTO_KEY, aboutPhotoUrl, splitLines, splitValues } from "../lib/aboutPage";
import { db } from "../lib/dataStore";
import { OFFICE, getOfficeVersion, officeCityLine, officeStreetLine, subscribeOffice } from "../lib/office";
import { isOfficeOpen } from "../lib/officeHours";
import { buildTrustSummary } from "../lib/trustStats";
import "./About.css";

// Link corto de la ficha real de "ACL Propiedades" en Google Maps (Share
// desde la app) — a propósito en vez de un link armado con las
// coordenadas, que abriría un pin genérico sin nombre ni reseñas del
// negocio.
const GOOGLE_MAPS_BUSINESS_URL = "https://maps.app.goo.gl/3zYmxmYrREfk5fC78";

// Un renglón de «Cómo trabajamos»: el tema a la izquierda y lo que se dice de él a la derecha.
function Principle({ title, children }) {
  return (
    <div className="about-page__principle">
      <h3>{title}</h3>
      <div>{children}</div>
    </div>
  );
}

// La historia, las certificaciones y la foto las escribe el negocio en /admin/sitio: mientras estén vacías, su bloque no aparece.
export default function About() {
  const { t, i18n } = useTranslation();
  useSyncExternalStore(subscribeOffice, getOfficeVersion, getOfficeVersion); // 456: los datos de la oficina se cambian desde el panel
  const businessJsonLd = useBusinessJsonLd();
  const [advisors, setAdvisors] = useState([]);
  const [salesStats, setSalesStats] = useState(null);
  const [photo, setPhoto] = useState("");

  useEffect(() => {
    let active = true;
    // Sin red (o sin la función o el ajuste en la base) la página se ve sin ese bloque, no se rompe.
    db.getAdvisors()
      .then((data) => active && setAdvisors(data.filter((a) => a.active !== false && a.show_in_team !== false && a.photo_url)))
      .catch(() => {});
    db.getPublicSalesStats()
      .then((data) => active && setSalesStats(data))
      .catch(() => {});
    db.getSiteSetting(ABOUT_PHOTO_KEY)
      .then((value) => active && setPhoto(aboutPhotoUrl(value)))
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // Lo opcional escrito solo en español se muestra en español también a quien ve el sitio en inglés (mejor que esconderlo).
  const optional = (key) => {
    const text = t(key);
    if (text) return { text };
    return { text: t(key, { lng: "es" }), lang: i18n.language?.startsWith("es") ? undefined : "es" };
  };
  const history = optional("about.history");
  const caption = optional("about.photoCaption");
  const credentials = optional("about.credentials");
  const credentialList = splitLines(credentials.text);
  const values = splitValues(t("about.values"));
  const sales = buildTrustSummary(salesStats, [], { availableCount: 0 });
  const open = isOfficeOpen();

  return (
    <>
      <Seo title={t("nav.about")} description={t("about.seoDescription")} jsonLd={businessJsonLd} />

      <div className="container about-page">
        <div className="about-page__intro">
          <div className="about-page__lead">
            <h1>{t("about.title")}</h1>
            <p className="about-page__text">{t("about.intro")}</p>
            {sales && (
              <p className="about-page__sales" data-testid="about-sales">
                {t("aboutPage.sold", { count: sales.sold })}
                {sales.soldLastYear ? ` ${t("aboutPage.soldLastYear", { count: sales.soldLastYear })}` : ""}
                {sales.avgDays ? ` ${t("aboutPage.avgDays", { count: sales.avgDays })}` : ""}
              </p>
            )}
            <div className="about-page__actions">
              <a className="btn btn-primary" href={OFFICE.whatsappUrl} target="_blank" rel="noreferrer">
                <WhatsAppIcon size={16} /> {t("contact.whatsappCta")}
              </a>
              <a className="btn btn-outline" href={`tel:${OFFICE.phoneTel}`}>{t("nav.call", { phone: OFFICE.phoneDisplay })}</a>
            </div>
          </div>
          <ServiceAreaMap />
        </div>

        {(history.text || photo) && (
          <section className={`about-page__history${history.text && photo ? " about-page__history--both" : ""}`} data-testid="about-history">
            {photo && (
              <figure className="about-page__photo">
                <img src={photo} alt={caption.text ? "" : t("aboutPage.photoAlt")} loading="lazy" decoding="async" />
                {caption.text && <figcaption lang={caption.lang}>{caption.text}</figcaption>}
              </figure>
            )}
            {history.text && (
              <div>
                <h2>{t("aboutPage.historyTitle")}</h2>
                <p className="about-page__text" lang={history.lang}>{history.text}</p>
              </div>
            )}
          </section>
        )}

        {advisors.length > 0 && (
          <section className="about-page__section">
            <h2>{t("about.team")}</h2>
            <p className="about-page__text">{t("aboutPage.teamHint")}</p>
            <div className="about-page__team">
              {advisors.map((advisor) => (
                <AdvisorCard key={advisor.id} advisor={advisor} />
              ))}
            </div>
          </section>
        )}

        <section className="about-page__section">
          <h2>{t("aboutPage.howTitle")}</h2>
          <Principle title={t("about.missionTitle")}>
            <p className="about-page__text">{t("about.mission")}</p>
          </Principle>
          <Principle title={t("about.visionTitle")}>
            <p className="about-page__text">{t("about.vision")}</p>
          </Principle>
          <Principle title={t("about.valuesTitle")}>
            {values ? (
              <ul className="about-page__values">
                {values.map((value) => <li key={value}>{value}</li>)}
              </ul>
            ) : (
              <p className="about-page__text">{t("about.values")}</p>
            )}
          </Principle>
          {credentialList.length > 0 && (
            <Principle title={t("aboutPage.credentialsTitle")}>
              <ul className="about-page__credentials" lang={credentials.lang}>
                {credentialList.map((line) => <li key={line}>{line}</li>)}
              </ul>
            </Principle>
          )}
          <Principle title={t("about.paymentMethodsTitle")}>
            <p className="about-page__text">{t("about.paymentMethodsBody")}</p>
          </Principle>
        </section>

        <section className="card about-page__block about-page__visit">
          <div>
            <h2>{t("aboutPage.visitTitle")}</h2>
            <p>
              {officeStreetLine()}
              <br />
              {officeCityLine()}
            </p>
          </div>
          <div>
            <h3>
              {t("about.hoursTitle")} <span className={`about-page__open${open ? " about-page__open--yes" : ""}`}>{open ? t("contact.openNow") : t("contact.closedNow")}</span>
            </h3>
            <OfficeHoursLines />
          </div>
          <div className="about-page__actions">
            <a href={GOOGLE_MAPS_BUSINESS_URL} target="_blank" rel="noreferrer" className="btn btn-outline">
              {t("about.viewOnMaps")}
            </a>
            <Link to="/contacto" className="btn btn-outline">{t("aboutPage.writeUs")}</Link>
          </div>
        </section>
      </div>
    </>
  );
}
