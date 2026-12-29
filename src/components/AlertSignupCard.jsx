import { useEffect, useState } from "react";
import { fillBlanks, useSharedContact } from "../lib/sharedContact";
import { errorId, fieldErrorProps, focusFirstError } from "../lib/formErrors";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { db } from "../lib/dataStore";
import { formatMXN, propertyTypeLabel } from "../lib/format";
import { describeCriteria } from "../lib/alertMatch";
import { isValidPhone } from "../lib/lead";
import "./AlertSignupCard.css";
import { trackConversion } from "../lib/conversions";
import { lastSubmitAt } from "../lib/rateLimitStore";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const ERRORS = {
  bad_phone: "alerts.errors.badPhone",
  bad_email: "alerts.errors.badEmail",
  name_required: "alerts.errors.name",
  limit: "alerts.errors.limit",
  property_unavailable: "alerts.errors.unavailable",
  bad_criteria: "alerts.errors.generic",
};

// Tarjeta para pedir avisos por WhatsApp: en el listado, "avísame cuando haya una
// propiedad como estas" (mode "search", con los filtros actuales) y en la ficha,
// "avísame si baja de precio" (mode "price"). Pide nombre y WhatsApp, con el
// consentimiento a la vista; cada aviso lleva su enlace para darse de baja.
// `variant` (opcional, por defecto = mode) solo cambia los textos (título,
// subtítulo, botón, éxito) sin tocar la lógica de negocio (`kind: mode` sigue
// siendo "search" o "price" para que el backend/la Edge Function de avisos no
// necesiten un tercer caso) — lo usa PropertyDetail para "avísame de algo
// similar" en una propiedad ya vendida/apartada, reusando mode="search".
export default function AlertSignupCard({ mode, variant = mode, criteria, property, matchCount, ignored = [] }) {
  const { t } = useTranslation();
  // «price» (avísame si baja) y «available» (avísame si se libera, 387) son de una propiedad; «search», de un listado.
  const forProperty = mode === "price" || mode === "available";
  const [form, setForm] = useState(() => fillBlanks({ name: "", phone: "", email: "", empresa: "" }));
  const shareContact = useSharedContact(setForm); // 308
  const [contactMethod, setContactMethod] = useState("whatsapp");
  const [errors, setErrors] = useState({});
  const [status, setStatus] = useState("idle"); // idle | sending | success | duplicate | error
  const [errorKey, setErrorKey] = useState("");
  const rateKey = `acl_alert_${mode}_last_submit`;

  // Si cambian los criterios (otro filtro en el listado) un aviso ya confirmado o con error vuelve a ofrecerse, sin tirar lo que la
  // persona estaba escribiendo: antes el listado remontaba la tarjeta con `key` en cada tecla y se borraban su nombre y teléfono.
  const criteriaKey = JSON.stringify(criteria ?? {});
  useEffect(() => {
    setStatus((current) => (current === "success" || current === "duplicate" || current === "error" ? "idle" : current));
  }, [criteriaKey]);

  const change = (e) => setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));

  const chips = mode === "search" ? describeCriteria(criteria, { money: formatMXN }) : [];

  const summary = () => {
    if (forProperty) return `${property.title} (${formatMXN(property.price)})`;
    return chips
      .map(({ key, value }) => `${t(`alerts.criteria.${key}`)}: ${key === "type" ? propertyTypeLabel(t, value) : value}`)
      .join(" · ") || t("alerts.anyProperty");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const next = {};
    if (!form.name.trim()) next.name = t("contact.required");
    if (contactMethod === "whatsapp") {
      if (!form.phone.trim()) next.phone = t("contact.required");
      else if (!isValidPhone(form.phone)) next.phone = t("contactRequest.invalidPhone");
    } else {
      if (!form.email.trim()) next.email = t("contact.required");
      else if (!EMAIL_RE.test(form.email)) next.email = t("contact.invalidEmail");
    }
    setErrors(next);
    if (Object.keys(next).length > 0) {
      focusFirstError(next, ["name", "phone", "email"], { name: `alert-${mode}-name`, phone: `alert-${mode}-phone`, email: `alert-${mode}-email` });
      return;
    }

    // Campo trampa lleno: éxito falso, sin escribir nada.
    if (form.empresa.trim()) {
      setStatus("success");
      return;
    }
    try {
      const last = lastSubmitAt(rateKey);
      if (Date.now() - last < 30_000) {
        setErrorKey("alerts.errors.wait");
        setStatus("error");
        return;
      }
    } catch {
      /* sin almacenamiento */
    }

    setStatus("sending");
    try {
      const result = await db.subscribeAlert({
        kind: mode,
        name: form.name.trim(),
        phone: contactMethod === "whatsapp" ? form.phone.trim() : "",
        contactMethod,
        email: contactMethod === "email" ? form.email.trim() : "",
        criteria: mode === "search" ? criteria : {},
        propertyId: forProperty ? property.id : null,
      });
      if (result?.error) {
        setErrorKey(ERRORS[result.error] || "alerts.errors.generic");
        setStatus("error");
        return;
      }
      try {
        window.localStorage.setItem(rateKey, String(Date.now()));
      } catch {
        /* sin almacenamiento */
      }
      setStatus(result?.duplicate ? "duplicate" : "success");
      if (!result?.duplicate) trackConversion("alert_signup", { mode, property_id: forProperty ? property?.id : undefined });
      // Aviso interno: llega a Mensajes (y de ahí a Prospectos) para que el equipo sepa que hay un interesado.
      db.submitContactMessage({
        name: form.name.trim(),
        email: contactMethod === "email" ? form.email.trim() : "",
        phone: contactMethod === "whatsapp" ? form.phone.trim() : "",
        message: `${mode === "price" ? "Pidió aviso de baja de precio" : mode === "available" ? "Pidió aviso si se libera la propiedad apartada" : "Pidió avisos de propiedades nuevas"} — ${summary()}`,
        property_id: forProperty ? property.id : null,
        channel: "alerta",
      }).catch(() => {});
    } catch {
      setErrorKey("alerts.errors.generic");
      setStatus("error");
    }
  };

  const channel = t(contactMethod === "email" ? "alerts.channelEmail" : "alerts.channelWhatsapp");

  if (status === "success" || status === "duplicate") {
    return (
      <div className="card alert-signup">
        <h2 className="alert-signup__title">{t(`alerts.${variant}.title`)}</h2>
        <p className="form-hint text-success mb-0">
          {t(status === "duplicate" ? "alerts.duplicate" : `alerts.${variant}.success`, { channel })}
        </p>
      </div>
    );
  }

  return (
    <div className="card alert-signup">
      <h2 className="alert-signup__title">{t(`alerts.${variant}.title`)}</h2>
      <p className="form-hint">{t(`alerts.${variant}.subtitle`)}</p>

      {mode === "search" && (
        <p className="alert-signup__criteria">
          {chips.length === 0 ? (
            <span className="alert-signup__chip">{t("alerts.anyProperty")}</span>
          ) : (
            chips.map(({ key, value }) => (
              <span className="alert-signup__chip" key={key}>
                {t(`alerts.criteria.${key}`)}: {key === "type" ? propertyTypeLabel(t, value) : value}
              </span>
            ))
          )}
          {typeof matchCount === "number" && <span className="form-hint">{t("alerts.todayMatches", { count: matchCount })}</span>}
        </p>
      )}
      {mode === "search" && ignored.length > 0 && <p className="form-hint">{t("alerts.notIncluded", { filters: ignored.join(", ") })}</p>}
      {forProperty && (
        <p className="alert-signup__criteria">
          <span className="alert-signup__chip">
            {t("alerts.currentPrice")}: {formatMXN(property.price)}
          </span>
        </p>
      )}

      <form onSubmit={handleSubmit} onBlur={() => shareContact(form)} noValidate>
        <div aria-hidden="true" className="hp-field">
          <label htmlFor={`alert-${mode}-empresa`}>Empresa</label>
          <input id={`alert-${mode}-empresa`} name="empresa" value={form.empresa} onChange={change} tabIndex={-1} autoComplete="off" />
        </div>
        <div className="form-field">
          <label htmlFor={`alert-${mode}-name`}>{t("contact.name")} <span aria-hidden="true">*</span></label>
          <input id={`alert-${mode}-name`} name="name" autoComplete="name" value={form.name} onChange={change} {...fieldErrorProps(`alert-${mode}-name`, errors.name)} />
          {errors.name && <span id={errorId(`alert-${mode}-name`)} className="form-error">{errors.name}</span>}
        </div>

        <fieldset className="form-field">
          <legend>{t("alerts.contactMethod")}</legend>
          <div className="alert-signup__method">
            <label>
              <input type="radio" name={`alert-${mode}-method`} checked={contactMethod === "whatsapp"} onChange={() => setContactMethod("whatsapp")} />
              {t("alerts.whatsapp")}
            </label>
            <label>
              <input type="radio" name={`alert-${mode}-method`} checked={contactMethod === "email"} onChange={() => setContactMethod("email")} />
              {t("alerts.email")}
            </label>
          </div>
        </fieldset>

        {contactMethod === "whatsapp" ? (
          <div className="form-field">
            <label htmlFor={`alert-${mode}-phone`}>{t("alerts.whatsapp")} <span aria-hidden="true">*</span></label>
            <input
              id={`alert-${mode}-phone`}
              name="phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              placeholder={t("contactRequest.phonePlaceholder")}
              value={form.phone}
              onChange={change}
              {...fieldErrorProps(`alert-${mode}-phone`, errors.phone)}
            />
            {errors.phone && <span id={errorId(`alert-${mode}-phone`)} className="form-error">{errors.phone}</span>}
          </div>
        ) : (
          <div className="form-field">
            <label htmlFor={`alert-${mode}-email`}>{t("alerts.email")} <span aria-hidden="true">*</span></label>
            <input
              id={`alert-${mode}-email`}
              name="email"
              type="email"
              autoComplete="email"
              value={form.email}
              onChange={change}
              {...fieldErrorProps(`alert-${mode}-email`, errors.email)}
            />
            {errors.email && <span id={errorId(`alert-${mode}-email`)} className="form-error">{errors.email}</span>}
          </div>
        )}
        {status === "error" && <p className="form-error" role="alert">{t(errorKey || "alerts.errors.generic")}</p>}
        <button type="submit" className="btn btn-primary btn-block" disabled={status === "sending"}>
          {status === "sending" ? <span className="spinner" /> : null}
          {t(`alerts.${variant}.submit`)}
        </button>
        <p className="form-hint mt-3 mb-0">
          {t("alerts.consent", { channel })} <Link to="/aviso-de-privacidad">{t("contact.privacyLinkLabel")}</Link>.
        </p>
      </form>
    </div>
  );
}
