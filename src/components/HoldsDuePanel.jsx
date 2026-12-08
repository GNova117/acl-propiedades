import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { db } from "../lib/dataStore";
import { formatMXN } from "../lib/format";
import { holdsNeedingAttention } from "../lib/offers";
import { unitName } from "./development/lotText";
import { confirmDialog, notify } from "../lib/toast";
import "./MyDayPanels.css";

const dueLabel = (iso, language) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString(language?.startsWith("en") ? "en-US" : "es-MX", { day: "numeric", month: "short" });

// «Apartados por vencer» (Mi día): apartados vigentes de propiedades y de unidades de desarrollos que vencen en 3 días o
// menos, o que ya vencieron. Cada asesor ve los suyos; la oficina todos. Los de una unidad de desarrollo se cierran aquí
// mismo (se concretó → la unidad queda vendida; liberar → vuelve a disponible); los de una propiedad, desde «Ofertas y
// apartado». Quien lo muestra ya comprobó que el rol tiene el apartado Propiedades.
export default function HoldsDuePanel({ advisorId, propertyTitle }) {
  const { t, i18n } = useTranslation();
  const [holds, setHolds] = useState([]);
  const [developmentHolds, setDevelopmentHolds] = useState([]);
  const [developments, setDevelopments] = useState([]);
  const [busy, setBusy] = useState(null);

  const loadDevelopmentHolds = useCallback(() => db.getDevelopmentHolds().then(setDevelopmentHolds), []);

  useEffect(() => {
    let cancelled = false;
    db.getPropertyHolds()
      .then((rows) => !cancelled && setHolds(rows))
      .catch(() => {});
    Promise.all([db.getDevelopmentHolds(), db.getDevelopments()])
      .then(([rows, devs]) => {
        if (cancelled) return;
        setDevelopmentHolds(rows);
        setDevelopments(devs);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const mine = useCallback((h) => advisorId == null || h.advisor_id === advisorId, [advisorId]);
  const due = useMemo(
    () =>
      holdsNeedingAttention([
        ...holds.filter(mine).map((h) => ({ ...h, kind: "property" })),
        ...developmentHolds.filter(mine).map((h) => ({ ...h, kind: "development" })),
      ]),
    [holds, developmentHolds, mine]
  );
  if (due.length === 0) return null;

  const developmentById = new Map(developments.map((d) => [d.id, d]));

  const close = async (hold, status) => {
    if (status === "cancelado" && !await confirmDialog(t("holdsDue.confirmRelease"))) return;
    setBusy(hold.id);
    try {
      await db.setDevelopmentHoldStatus(hold.id, status);
      await loadDevelopmentHolds();
      notify(t(status === "concretado" ? "holdsDue.completed" : "holdsDue.released"));
    } catch (err) {
      notify(err?.message || t("offers.errors.generic"));
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className="card day-panel" aria-labelledby="holds-due-title">
      <h2 id="holds-due-title">
        {t("holdsDue.title")} <span className="my-day__count">{due.length}</span>
      </h2>
      <p className="form-hint">{t("holdsDue.hint")}</p>
      <ul className="day-panel__list day-panel__list--plain">
        {due.map(({ hold, state, daysLeft }) => {
          const development = hold.kind === "development" ? developmentById.get(hold.development_id) : null;
          const title =
            hold.kind === "development"
              ? `${development?.name || t("holdsDue.development")} · ${unitName(t, development, hold.unit_number)}`
              : propertyTitle(hold.property_id) || t("holdsDue.property");
          return (
            <li key={`${hold.kind}-${hold.id}`} className="day-panel__match">
              <strong>
                {hold.kind === "development" ? (
                  <Link to={`/admin/desarrollos/${hold.development_id}`} className="day-panel__link">
                    {title}
                  </Link>
                ) : (
                  title
                )}
              </strong>
              <span className="form-hint">
                {hold.buyer_name} · {formatMXN(hold.amount)} · {dueLabel(hold.due_date, i18n.language)}
              </span>
              <span className={`prospect-chip prospect-chip--${state === "vencido" ? "overdue" : "today"}`}>
                {state === "vencido" ? t("offers.hold.overdue", { count: Math.abs(daysLeft) }) : daysLeft === 0 ? t("offers.hold.dueToday") : t("offers.hold.dueSoon", { count: daysLeft })}
              </span>
              {hold.kind === "development" && (
                <span className="day-panel__actions">
                  <button type="button" className="btn btn-primary btn-sm" disabled={busy === hold.id} onClick={() => close(hold, "concretado")} aria-label={`${t("offers.hold.complete")}: ${title}`}>
                    {t("offers.hold.complete")}
                  </button>
                  <button type="button" className="btn btn-outline btn-sm" disabled={busy === hold.id} onClick={() => close(hold, "cancelado")} aria-label={`${t("holdsDue.release")}: ${title}`}>
                    {t("holdsDue.release")}
                  </button>
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
