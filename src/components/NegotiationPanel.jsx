import { useMemo } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useQuery } from "../lib/useQuery";
import { queries } from "../lib/queries";
import { formatMXN } from "../lib/format";
import { inNegotiation, negotiationByProperty, negotiationQueue } from "../lib/negotiation";
import "./MyDayPanels.css";

const NONE = [];

// 425, Mi día: propiedades «en negociación» (con ofertas abiertas), primero las que llevan una semana o más sin movimiento.
// Cada asesor ve las suyas; la oficina todas. Quien lo muestra ya comprobó que el rol tiene el apartado Propiedades.
export default function NegotiationPanel({ advisorId }) {
  const { t } = useTranslation();
  const offersQ = useQuery(queries.openOffers);
  const propertiesQ = useQuery(queries.properties);
  const queue = useMemo(() => {
    const negotiation = negotiationByProperty(offersQ.data ?? NONE);
    const mine = (propertiesQ.data ?? NONE).filter((p) => advisorId == null || (p.advisor_ids || []).includes(advisorId));
    return negotiationQueue(mine, negotiation).filter((e) => inNegotiation(e.property, negotiation));
  }, [offersQ.data, propertiesQ.data, advisorId]);
  if (queue.length === 0) return null;

  return (
    <section className="card day-panel" aria-labelledby="negotiation-title" data-testid="negotiation-panel">
      <h2 id="negotiation-title">
        {t("negotiation.title")} <span className="my-day__count">{queue.length}</span>
      </h2>
      <p className="form-hint">{t("negotiation.hint")}</p>
      <ul className="day-panel__list day-panel__list--plain">
        {queue.map(({ property, count, best, daysIdle, stale }) => (
          <li key={property.id} className="day-panel__match">
            <strong>{property.title}</strong>
            <span className="form-hint">
              {t("negotiation.offers", { count })}
              {best ? ` · ${t("negotiation.best", { amount: formatMXN(best.amount), who: best.buyer_name })}` : ""}
            </span>
            <span className={`prospect-chip prospect-chip--${stale ? "overdue" : "today"}`}>
              {stale ? t("negotiation.stale", { count: daysIdle }) : t("negotiation.active")}
            </span>
          </li>
        ))}
      </ul>
      <Link to="/admin/propiedades?estatus=negociacion" className="btn btn-outline btn-sm">{t("negotiation.openList")}</Link>
    </section>
  );
}
