import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import useBusinessJsonLd from "../lib/useBusinessJsonLd";
import Seo from "../components/Seo";
import AdvisorCard from "../components/AdvisorCard";
import { db } from "../lib/dataStore";
import "./About.css";
import { officeCityLine, officeStreetLine } from "../lib/office";
import OfficeHoursLines from "../components/OfficeHoursLines";

// Link corto de la ficha real de "ACL Propiedades" en Google Maps (Share
// desde la app) — a propósito en vez de un link armado con las
// coordenadas, que abriría un pin genérico sin nombre ni reseñas del
// negocio.
const GOOGLE_MAPS_BUSINESS_URL = "https://maps.app.goo.gl/3zYmxmYrREfk5fC78";

export default function About() {
  const { t } = useTranslation();
  const businessJsonLd = useBusinessJsonLd();
  const [advisors, setAdvisors] = useState([]);

  useEffect(() => {
    db.getAdvisors()
      .then((data) => setAdvisors(data.filter((a) => a.active !== false && a.show_in_team !== false && a.photo_url)))
      .catch(() => {}); // sin red: la página se ve sin el equipo, no se rompe
  }, []);

  return (
    <>
      <Seo title={t("nav.about")} description={t("about.seoDescription")} jsonLd={businessJsonLd} />

      <div className="container about-page">
        <div className="section-heading m-section">
          <h1>{t("about.title")}</h1>
          <p>{t("about.intro")}</p>
        </div>

        <div className="about-page__grid">
          <div className="card about-page__block">
            <h2>{t("about.missionTitle")}</h2>
            <p>{t("about.mission")}</p>
          </div>
          <div className="card about-page__block">
            <h2>{t("about.visionTitle")}</h2>
            <p>{t("about.vision")}</p>
          </div>
          <div className="card about-page__block">
            <h2>{t("about.valuesTitle")}</h2>
            <p>{t("about.values")}</p>
          </div>
        </div>

        <div className="about-page__grid about-page__grid--two">
          <div className="card about-page__block">
            <h2>{t("about.hoursTitle")}</h2>
            <OfficeHoursLines />
          </div>
          <div className="card about-page__block">
            <h2>{t("about.addressTitle")}</h2>
            <p>{officeStreetLine()}</p>
            <p>{officeCityLine()}</p>
            <a href={GOOGLE_MAPS_BUSINESS_URL} target="_blank" rel="noreferrer" className="btn btn-outline btn-sm">
              {t("about.viewOnMaps")}
            </a>
          </div>
        </div>

        <div className="card about-page__block" style={{ marginBottom: "3rem" }}>
          <h2>{t("about.paymentMethodsTitle")}</h2>
          <p>{t("about.paymentMethodsBody")}</p>
        </div>

        <h2 className="about-page__team-title">{t("about.team")}</h2>
        <div className="about-page__team">
          {advisors.map((advisor) => (
            <AdvisorCard key={advisor.id} advisor={advisor} />
          ))}
        </div>
      </div>
    </>
  );
}
