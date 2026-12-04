import { useMemo } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { upcomingFollowups } from "../lib/clientFollowup";
import { whatsappUrl } from "../lib/format";
import { queries } from "../lib/queries";
import { useQuery } from "../lib/useQuery";
import "./MyDayPanels.css";

// «Cumpleaños y aniversarios» (Mi día): clientes que cumplen años o cumplen años de haber comprado en los próximos 14 días, con un
// mensaje de felicitación listo para WhatsApp (seguimiento posventa). Quien lo muestra ya comprobó que el rol tiene el apartado Clientes.
export default function ClientFollowupsPanel() {
  const { t } = useTranslation();
  const clientsQ = useQuery(queries.clients());
  const items = useMemo(() => upcomingFollowups(clientsQ.data ?? []), [clientsQ.data]);
  if (items.length === 0) return null;

  return (
    <section className="card day-panel" aria-labelledby="client-followups-title" data-testid="client-followups">
      <h2 id="client-followups-title">
        {t("clientFollowups.title")} <span className="my-day__count">{items.length}</span>
      </h2>
      <p className="form-hint">{t("clientFollowups.hint")}</p>
      <ul className="day-panel__list day-panel__list--plain">
        {items.map(({ client, kind, daysAway, years }) => {
          const first = String(client.name || "").trim().split(/\s+/)[0] || client.name;
          const link = whatsappUrl(client.phone, t(`clientFollowups.message.${kind}`, { name: first, count: years }));
          return (
            <li key={`${client.id}-${kind}`} className="day-panel__match">
              <strong>{client.name}</strong>
              <span className="form-hint">{t(`clientFollowups.kind.${kind}`, { count: years })}</span>
              <span className={`prospect-chip prospect-chip--${daysAway === 0 ? "overdue" : "today"}`}>
                {daysAway === 0 ? t("clientFollowups.today") : daysAway === 1 ? t("clientFollowups.tomorrow") : t("clientFollowups.inDays", { count: daysAway })}
              </span>
              {link && (
                <a className="btn btn-outline btn-sm" href={link} target="_blank" rel="noopener noreferrer">
                  {t("clientFollowups.congratulate")}
                </a>
              )}
            </li>
          );
        })}
      </ul>
      <Link to="/admin/clientes" className="btn btn-outline btn-sm">
        {t("clientFollowups.open")}
      </Link>
    </section>
  );
}
