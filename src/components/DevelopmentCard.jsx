import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { developmentStats, isPrivada } from "../lib/developments";
import { formatMXN, formatArea, formatDeliveryDate } from "../lib/format";
import Logo from "./Logo";
import ResponsiveImg from "./ResponsiveImg";
import "./DevelopmentCard.css";

// Una torre (o una privada) completa como UNA sola tarjeta en el listado, en
// vez de una tarjeta por departamento o por lote. Se distingue de una
// propiedad normal por la insignia "Desarrollo" (o "Privada"), la etapa y el
// "Comercializa ACL" al pie. En una privada el tamaño que importa es el del
// terreno; los m² construidos van en la página de la privada.
// 553: `headingLevel` 2 donde la tarjeta va justo debajo del título de la página (/desarrollos); 3 debajo de una sección.
export default function DevelopmentCard({ development, headingLevel = 3 }) {
  const Heading = `h${headingLevel}`;
  const { t, i18n } = useTranslation();
  const stats = developmentStats(development);
  const privada = isPrivada(development);
  const context = privada ? "privada" : undefined;
  const to = `/desarrollos/${development.slug}`;

  return (
    <article className="development-card card">
      <Link to={to} className="development-card__image-link">
        {development.hero_image && <ResponsiveImg src={development.hero_image} sizes="(max-width: 640px) 100vw, 400px" alt={development.name} loading="lazy" decoding="async" />}
        <span className={`development-card__badge ${privada ? "development-card__badge--privada" : ""}`.trim()}>{t("developments.card.badge", { context })}</span>
        <span className="development-card__stage">{t(`developments.stage.${development.stage}`)}</span>
      </Link>
      <div className="development-card__body">
        <p className="development-card__zone">{development.zone}</p>
        <Heading className="development-card__title">
          <Link to={to}>{development.name}</Link>
        </Heading>
        {development.tagline && <p className="development-card__tagline">{development.tagline}</p>}
        {/* 706 */}
        {development.delivery_date && (
          <p className="development-card__delivery">{t("developments.card.delivery", { date: formatDeliveryDate(development.delivery_date, i18n.language) })}</p>
        )}
        <p className="development-card__price">
          {stats.fromPrice != null ? t("developments.card.from", { price: formatMXN(stats.fromPrice) }) : t("developments.card.soldOut", { context })}
        </p>
        <ul className="development-card__meta">
          {stats.minBedrooms != null && (
            <li>
              {stats.minBedrooms === stats.maxBedrooms
                ? stats.minBedrooms
                : t("developments.range", { min: stats.minBedrooms, max: stats.maxBedrooms })}{" "}
              {t("properties.bedroomsWord", { count: Number(stats.maxBedrooms) })}
            </li>
          )}
          {privada && stats.minLand != null ? (
            <li>
              {t("developments.card.land", {
                area: stats.minLand === stats.maxLand ? formatArea(stats.minLand) : t("developments.range", { min: stats.minLand, max: formatArea(stats.maxLand) }),
              })}
            </li>
          ) : (
            stats.minArea != null && (
              <li>
                {stats.minArea === stats.maxArea ? formatArea(stats.minArea) : t("developments.range", { min: stats.minArea, max: formatArea(stats.maxArea) })}
              </li>
            )
          )}
          <li>{t("developments.card.availability", { available: stats.available, total: stats.total })}</li>
        </ul>
        <div className="development-card__footer">
          <span className="development-card__seller">
            <Logo size="sm" />
          </span>
          <Link to={to} className="btn btn-outline btn-sm">
            {t("developments.card.view")}
          </Link>
        </div>
      </div>
    </article>
  );
}
