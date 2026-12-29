import { useTranslation } from "react-i18next";
import {
  MAX_PAYMENT_PLANS,
  MAX_PLAN_DISCOUNT,
  MAX_PLAN_MONTHS,
  MAX_RESERVATION_DAYS,
  PLAN_TEMPLATES,
  deliveryPct,
  formatPct,
  planProblem,
  withPlanKey,
} from "../../lib/paymentPlans";

const NUMBER_FIELDS = [
  ["down_pct", { min: 0, max: 100, step: "any" }],
  ["months", { min: 0, max: MAX_PLAN_MONTHS, step: 1 }],
  ["monthly_pct", { min: 0, max: 100, step: "any" }],
  ["discount_pct", { min: 0, max: MAX_PLAN_DISCOUNT, step: "any" }],
];

// Formas de pago y apartado del desarrollo, dentro del formulario. `plans` son los renglones tal como se escriben
// (texto); `onChange` recibe solo lo que cambia ({ payment_plans }, { reservation_amount }…).
export default function PaymentPlansEditor({ plans, reservationAmount, reservationDays, onChange, error }) {
  const { t, i18n } = useTranslation();
  const used = new Set(plans.map((plan) => String(plan.name).trim().toLowerCase()));
  const templates = PLAN_TEMPLATES.filter((template) => !used.has(template.name.toLowerCase()));
  const full = plans.length >= MAX_PAYMENT_PLANS;

  const setPlans = (next) => onChange({ payment_plans: next });
  const updatePlan = (key, patch) => setPlans(plans.map((plan) => (plan._key === key ? { ...plan, ...patch } : plan)));
  const addPlan = (template) => {
    const { key: _templateKey, ...fields } = template || { name: "", down_pct: "", months: "", monthly_pct: "", discount_pct: "" };
    setPlans([...plans, withPlanKey(fields)]);
  };

  return (
    <div className="dev-admin-payment">
      <p className="form-hint">{t("developments.admin.payment.hint")}</p>
      <div className="dev-admin-grid">
        <div className="form-field dev-admin-grid__wide">
          <label htmlFor="dev-reservation-amount">{t("developments.admin.payment.reservationAmount")}</label>
          <input
            id="dev-reservation-amount"
            type="number"
            min="0"
            step="any"
            inputMode="decimal"
            value={reservationAmount}
            onChange={(e) => onChange({ reservation_amount: e.target.value })}
            aria-describedby="dev-reservation-amount-hint"
          />
          <p className="form-hint" id="dev-reservation-amount-hint">{t("developments.admin.payment.reservationAmountHint")}</p>
        </div>
        <div className="form-field dev-admin-grid__wide">
          <label htmlFor="dev-reservation-days">{t("developments.admin.payment.reservationDays")}</label>
          <input
            id="dev-reservation-days"
            type="number"
            min="1"
            max={MAX_RESERVATION_DAYS}
            step="1"
            inputMode="numeric"
            value={reservationDays}
            onChange={(e) => onChange({ reservation_days: e.target.value })}
            aria-describedby="dev-reservation-days-hint"
          />
          <p className="form-hint" id="dev-reservation-days-hint">{t("developments.admin.payment.reservationDaysHint")}</p>
        </div>
      </div>

      {plans.map((plan, index) => {
        const id = `dev-plan-${plan._key}`;
        const rest = deliveryPct(plan);
        const invalid = Boolean(planProblem(plan));
        return (
          <fieldset key={plan._key} className="dev-admin-plan">
            <legend>{String(plan.name).trim() || t("developments.admin.payment.plan", { n: index + 1 })}</legend>
            <div className="dev-admin-plan__grid">
              <div className="form-field dev-admin-plan__name">
                <label htmlFor={`${id}-name`}>{t("developments.admin.payment.name")}</label>
                <input id={`${id}-name`} value={plan.name} maxLength={60} onChange={(e) => updatePlan(plan._key, { name: e.target.value })} />
              </div>
              <div className="form-field dev-admin-plan__name">
                <label htmlFor={`${id}-name-en`}>{t("developments.admin.payment.nameEn")}</label>
                <input id={`${id}-name-en`} value={plan.name_en || ""} maxLength={60} onChange={(e) => updatePlan(plan._key, { name_en: e.target.value })} />
              </div>
              {NUMBER_FIELDS.map(([field, attrs]) => (
                <div key={field} className="form-field">
                  <label htmlFor={`${id}-${field}`}>{t(`developments.admin.payment.${field}`)}</label>
                  <input
                    id={`${id}-${field}`}
                    type="number"
                    inputMode="decimal"
                    {...attrs}
                    value={plan[field]}
                    onChange={(e) => updatePlan(plan._key, { [field]: e.target.value })}
                  />
                </div>
              ))}
            </div>
            <div className="dev-admin-plan__foot">
              <span className={invalid || rest < 0 ? "form-error" : "form-hint"}>
                {t("developments.admin.payment.delivery", { pct: formatPct(Math.max(rest, 0), i18n.language) })}
              </span>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setPlans(plans.filter((p) => p._key !== plan._key))}>
                {t("developments.admin.payment.remove")}
              </button>
            </div>
          </fieldset>
        );
      })}

      {error && <span className="form-error">{t(`developments.admin.errors.${error}`)}</span>}

      <div className="dev-admin-payment__add">
        <button type="button" className="btn btn-outline btn-sm" onClick={() => addPlan()} disabled={full}>
          + {t("developments.admin.payment.add")}
        </button>
        {!full && templates.length > 0 && (
          <div className="dev-admin-suggestions" role="group" aria-labelledby="dev-plan-templates">
            <span id="dev-plan-templates" className="form-hint">{t("developments.admin.payment.templates")}</span>
            {templates.map((template) => (
              <button key={template.key} type="button" className="dev-admin-suggestion" onClick={() => addPlan(template)}>
                <span aria-hidden="true">+ </span>
                {template.name}
              </button>
            ))}
          </div>
        )}
        {full && <span className="form-hint">{t("developments.admin.payment.max", { count: MAX_PAYMENT_PLANS })}</span>}
      </div>
    </div>
  );
}
