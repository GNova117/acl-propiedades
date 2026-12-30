import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { developmentPlans, formatPct, planBreakdown, planLabel } from "../../lib/paymentPlans";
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

// 536: en celular las tarjetas se deslizan de lado. Una lista que se desliza necesita poder recibir el foco para moverla
// con el teclado, pero solo cuando de verdad se desliza: en pantallas grandes no debe ser una parada más del Tab.
function useScrollsSideways(ref) {
  const [scrolls, setScrolls] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return undefined;
    const check = () => setScrolls(el.scrollWidth > el.clientWidth + 1);
    const observer = new ResizeObserver(check);
    observer.observe(el);
    check();
    return () => observer.disconnect();
  }, [ref]);
  return scrolls;
}

// Sección «Formas de pago» de la página del desarrollo: una tarjeta por plan, con montos de ejemplo sobre el precio
// más bajo disponible, y cuánto cuesta apartar.
// 536: el aviso «Montos de ejemplo con el precio desde…» se repetía en cada tarjeta; ahora va una vez, bajo la entrada.
export default function PaymentPlans({ development, fromPrice }) {
  const { t, i18n } = useTranslation();
  const gridRef = useRef(null);
  const scrolls = useScrollsSideways(gridRef);
  const plans = developmentPlans(development);
  const reservation = Number(development.reservation_amount) > 0 ? Number(development.reservation_amount) : null;
  if (plans.length === 0 && reservation == null) return null;
  const example = fromPrice != null && fromPrice > 0 ? fromPrice : null;
  const days = development.reservation_days;

  return (
    <section className="container dev-payments" id="formas-de-pago" aria-labelledby="dev-payments-title">
      <h2 id="dev-payments-title" className="dev-payments__title">
        {t("developments.plans.title")}
      </h2>
      {plans.length > 0 && (
        <>
          <p className="dev-payments__intro">
            {t("developments.plans.intro")}
            {example != null && <span className="dev-payments__example"> {t("developments.plans.example", { price: formatMXN(example) })}</span>}
          </p>
          <div
            ref={gridRef}
            className="dev-payments__grid"
            tabIndex={scrolls ? 0 : undefined}
            role={scrolls ? "group" : undefined}
            aria-label={scrolls ? t("developments.plans.scrollHint", { count: plans.length }) : undefined}
          >
            {plans.map((plan) => {
              const breakdown = planBreakdown(example ?? 0, plan);
              // Con un solo pago el monto ya es el total con descuento; con varias partes se dice cuánto suma todo.
              const showTotal = example != null && breakdown.discount > 0 && breakdown.downPct < 100;
              return (
                <article key={plan.name} className="dev-pay">
                  <div className="dev-pay__head">
                    <h3>{planLabel(plan, i18n.language)}</h3>
                    {plan.discount_pct > 0 && (
                      <span className="dev-pay__discount">{t("developments.plans.discount", { pct: formatPct(plan.discount_pct, i18n.language) })}</span>
                    )}
                  </div>
                  <PlanBar breakdown={breakdown} />
                  <PlanParts breakdown={breakdown} showAmounts={example != null} />
                  {showTotal && <p className="dev-pay__note">{t("developments.plans.totalWithDiscount", { total: formatMXN(breakdown.total) })}</p>}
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
