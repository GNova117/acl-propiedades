import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { db } from "../lib/dataStore";
import { formatOpenHouse } from "../lib/openHouses";
import { propertyPath } from "../lib/propertyUrl";
import Reveal from "./Reveal";
import ResponsiveImg from "./ResponsiveImg";
import "./OpenHouses.css";

// «Próximas casas abiertas» del inicio (371). Sin ninguna próxima no se pinta (ni su espacio).
export default function HomeOpenHouses() {
  const { t, i18n } = useTranslation();
  const [rows, setRows] = useState([]);

  useEffect(() => {
    let alive = true;
    Promise.resolve(db.getUpcomingOpenHouses())
      .then((list) => alive && setRows(list || []))
      .catch(() => alive && setRows([]));
    return () => { alive = false; };
  }, []);

  if (rows.length === 0) return null;
  const locale = i18n.language?.startsWith("en") ? "en-US" : "es-MX";

  return (
    <section className="section" data-testid="home-open-houses">
      <div className="container">
        <Reveal className="section-heading">
          <span className="section-heading__eyebrow">{t("openHouses.homeEyebrow")}</span>
          <h2>{t("openHouses.homeTitle")}</h2>
        </Reveal>
        <div className="open-houses-grid">
          {rows.map((oh, index) => {
            const image = oh.property.main_image || oh.property.images?.[0];
            return (
              <Reveal key={oh.id} delay={index * 80}>
                <Link to={propertyPath(oh.property)} className="card open-house-card">
                  {image && <ResponsiveImg src={image} sizes="(max-width: 640px) 100vw, 400px" alt="" loading="lazy" decoding="async" />}
                  <div className="open-house-card__body">
                    <strong>{formatOpenHouse(oh, locale)}</strong>
                    <span>{oh.property.title}</span>
                    {oh.property.zone && <span className="form-hint">{oh.property.zone}</span>}
                  </div>
                </Link>
              </Reveal>
            );
          })}
        </div>
      </div>
    </section>
  );
}
