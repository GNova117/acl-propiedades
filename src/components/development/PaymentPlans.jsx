import { useTranslation } from "react-i18next";
import { developmentPlans, formatPct, planBreakdown } from "../../lib/paymentPlans";
import { formatMXN } from "../../lib/format";

// Barra con las tres partes de un plan (enganche, mensualidades y entrega); es decorativa, el texto dice lo mismo.
export function PlanBar({ breakdown }) {
  const parts = [
    ["down", breakdown.downPct],
    ["monthly", breakdown.monthlyPct],
    ["delivery", breakdown.deliveryPct],
  ].filter(([, pct]) => pct > 0);
  return (
    <div className="dev-pay__bar" aria-hidden="true">
      {parts.map(([key, pct]) => (
        <span key={key} className={`dev-pay__bar-part dev-pay__bar-part--${key}`} style={{ flexGrow: pct }} />
      ))}
    </div>
  );
}

// Las partes de un plan para un precio: enganche, mensualidades y lo que queda a la entrega, en % y en pesos.
export function PlanParts({ breakdown, showAmounts }) {
  const { t, i18n } = useTranslation();
  const pct = (value) => formatPct(value, i18n.language);
  const rows = [
    { key: "down", label: t(breakdown.downPct >= 100 ? "developments.plans.single" : "developments.plans.down"), pct: breakdown.downPct, amount: breakdown.down },
    breakdown.months > 0 && {
      key: "monthly",
      label: t("developments.plans.monthly", { count: breakdown.months }),
      pct: breakdown.monthlyPct,
      amount: breakdown.monthly,
      each: true,
    },
    breakdown.deliveryPct > 0 && { key: "delivery", label: t("developments.plans.delivery"), pct: breakdown.deliveryPct, amount: breakdown.delivery },
  ].filter(Boolean);
  return (
    <ul className="dev-pay__parts">
      {rows.map((row) => (
        <li key={row.key} className={`dev-pay__part dev-pay__part--${row.key}`}>
          <span className="dev-pay__label">{row.label}</span>
          <strong className="dev-pay__pct">{pct(row.pct)}</strong>
          {showAmounts && (
            <span className="dev-pay__amount">{row.each ? t("developments.plans.each", { amount: formatMXN(row.amount) }) : formatMXN(row.amount)}</span>
          )}
        </li>
      ))}
    </ul>
  );
}

// Sección «Formas de pago» de la página del desarrollo: una tarjeta por plan, con montos de ejemplo sobre el precio
// más bajo disponible, y cuánto cuesta apartar.
export default function PaymentPlans({ development, fromPrice }) {
  const { t, i18n } = useTranslation();
  const plans = developmentPlans(development);
  const reservation = Number(development.reservation_amount) > 0 ? Number(development.reservation_amount) : null;
  if (plans.length === 0 && reservation == null) return null;
  const example = fromPrice != null && fromPrice > 0 ? fromPrice : null;
  const days = development.reservation_days;

  return (
    <section className="container dev-payments" aria-labelledby="dev-payments-title">
      <h2 id="dev-payments-title" className="dev-payments__title">
        {t("developments.plans.title")}
      </h2>
      {plans.length > 0 && (
        <>
          <p className="dev-payments__intro">{t("developments.plans.intro")}</p>
          <div className="dev-payments__grid">
            {plans.map((plan) => {
              const breakdown = planBreakdown(example ?? 0, plan);
              return (
                <article key={plan.name} className="dev-pay">
                  <div className="dev-pay__head">
                    <h3>{plan.name}</h3>
                    {plan.discount_pct > 0 && (
                      <span className="dev-pay__discount">{t("developments.plans.discount", { pct: formatPct(plan.discount_pct, i18n.language) })}</span>
                    )}
                  </div>
                  <PlanBar breakdown={breakdown} />
                  <PlanParts breakdown={breakdown} showAmounts={example != null} />
                  {example != null && (
                    <p className="dev-pay__note">
                      {breakdown.discount > 0
                        ? t("developments.plans.exampleDiscount", { price: formatMXN(example), total: formatMXN(breakdown.total) })
                        : t("developments.plans.example", { price: formatMXN(example) })}
                    </p>
                  )}
                </article>
              );
            })}
          </div>
        </>
      )}
      {reservation != null && (
        <p className="dev-payments__reservation">
          {t(days ? "developments.plans.reservationDays" : "developments.plans.reservation", { amount: formatMXN(reservation), count: days || 0 })}
        </p>
      )}
    </section>
  );
}
