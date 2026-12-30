import { useEffect, useState } from "react";
import { usePrivatePage } from "../lib/usePrivatePage";
import { Link, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import Logo from "../components/Logo";
import ThemeToggle from "../components/ThemeToggle";
import LanguageToggle from "../components/LanguageToggle";
import LoadingState from "../components/LoadingState";
import { db } from "../lib/dataStore";
import { emptyIntakeForm, INTAKE_CONSENT_VERSION, INTAKE_ERROR_FIELDS, intakeAdvisorContact, intakeAdvisorUrl, intakeGroups, intakePayload, validateIntakeAll } from "../lib/clientIntake";
import "./PublicVisitReport.css";
import "./PublicClientIntake.css";
import LinkExpiry from "../components/LinkExpiry";
import LinkNotice from "../components/LinkNotice";
import NotForMe from "../components/NotForMe";
import { OFFICE, officeFullAddress } from "../lib/office";

// Un campo del expediente: mismos tipos que el formulario del panel (texto, teléfono, correo, fecha, lista, lista con texto libre,
// área de texto). Las ayudas cortas (p. ej. «11 dígitos») salen debajo del campo.
function IntakeField({ field, value, onChange, error }) {
  const id = `intake-${field.key}`;
  const describedBy = [field.hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ") || undefined;
  const common = { id, value, onChange, "aria-invalid": error ? true : undefined, "aria-describedby": describedBy };
  let control;
  if (field.type === "textarea") control = <textarea {...common} rows={3} />;
  else if (field.type === "select") {
    control = (
      <select {...common}>
        <option value="">—</option>
        {field.options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    );
  } else if (field.type === "combo") {
    control = (
      <>
        <input {...common} type="text" list={`${id}-options`} autoComplete="off" />
        <datalist id={`${id}-options`}>
          {field.options.map((option) => (
            <option key={option} value={option} />
          ))}
        </datalist>
      </>
    );
  } else {
    const type = field.type === "date" ? "date" : field.type || "text";
    control = <input {...common} type={type} inputMode={field.inputMode} maxLength={field.maxLength} autoComplete="off" />;
  }
  return (
    <div className={`form-field${field.full ? " public-intake__full" : ""}`}>
      <label htmlFor={id}>{field.label}</label>
      {control}
      {field.hint && (
        <span className="form-hint" id={`${id}-hint`}>
          {field.hint}
        </span>
      )}
      {error && (
        <span className="form-error" id={`${id}-error`} role="alert">
          {error}
        </span>
      )}
    </div>
  );
}

// Página pública /registro/<token>: el cliente captura sus propios datos (nombre, teléfono, correo y su expediente) y al enviar
// se crea en el panel. El asesor ya eligió si es comprador, vendedor o ambos: aquí no se pregunta. Sin iniciar sesión; el enlace
// sirve una sola vez y vence a los 7 días. Vive FUERA de PublicLayout (igual que /seleccion/ y /visita/): ese layout manda cada
// ruta a Google Analytics y el token, que es lo que da acceso, no debe llegar ahí.
export default function PublicClientIntake() {
  const { token } = useParams();
  const { t } = useTranslation();
  const [state, setState] = useState({ token: null, status: "loading", type: null });
  const current = state.token === token ? state : { status: "loading", type: null };
  const [form, setForm] = useState(null);
  const [consent, setConsent] = useState(false);
  const [errors, setErrors] = useState([]); // [{ field, code }]; sin campo = error general
  const draftKey = `acl_intake_draft_${token}`;
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  // El asesor que mandó el enlace: al terminar, el cliente puede avisarle por WhatsApp. Sin asesor (o si no se pudo cargar), a la oficina.
  const [advisor, setAdvisor] = useState({ token: null, data: null });

  usePrivatePage(t("intake.pageTitle"));

  useEffect(() => {
    let cancelled = false;
    db.getClientIntakeStatus(token)
      .then((data) => {
        if (cancelled) return;
        setState({ token, status: data?.status || "invalido", type: data?.type || null, expiresAt: data?.expires_at || null });
        if (data?.status === "activo") {
          // 834: lo que ya se había escrito en este teléfono (una llamada o una recarga no lo borran).
          let draft = null;
          try {
            draft = JSON.parse(localStorage.getItem(`acl_intake_draft_${token}`) || "null");
          } catch {
            /* sin almacenamiento o ilegible */
          }
          setForm({ ...emptyIntakeForm(data.type), ...(draft || {}) });
        }
        // El contacto del asesor viene con el estado del enlace (el público no lee su teléfono de la tabla de asesores).
        if (data?.advisor) setAdvisor({ token, data: data.advisor });
      })
      .catch(() => !cancelled && setState({ token, status: "error", type: null }));
    return () => {
      cancelled = true;
    };
  }, [token]);

  useEffect(() => {
    if (!form || sent) return;
    try {
      if (Object.values(form).some(Boolean)) localStorage.setItem(draftKey, JSON.stringify(form));
    } catch {
      /* sin almacenamiento: no hay borrador */
    }
  }, [form, sent, draftKey]);

  const clearError = (key) => setErrors((prev) => prev.filter((p) => p.field !== key));
  const change = (key) => (e) => {
    setForm((prev) => ({ ...prev, [key]: key === "rfc" || key === "curp" ? e.target.value.toUpperCase() : e.target.value }));
    clearError(key);
  };

  const errorText = (code) => t(`intake.errors.${code}`, { defaultValue: t("intake.errors.generic") });

  const submit = async (e) => {
    e.preventDefault();
    const problems = validateIntakeAll(form, { consent });
    if (problems.length) {
      setErrors(problems);
      const first = problems[0].field;
      document.getElementById(first === "consent" ? "intake-consent" : `intake-${first}`)?.focus();
      return;
    }
    setBusy(true);
    setErrors([]);
    try {
      const result = await db.submitClientIntake(token, intakePayload(form, current.type), INTAKE_CONSENT_VERSION);
      if (result?.ok) {
        try {
          localStorage.removeItem(draftKey);
        } catch {
          /* igual */
        }
        setSent(true);
      } else if (["invalido", "revocado", "usado", "expirado"].includes(result?.error)) setState({ token, status: result.error, type: null });
      else setErrors([{ field: INTAKE_ERROR_FIELDS[result?.error] || null, code: result?.error || "generic" }]);
    } catch {
      setErrors([{ field: null, code: "generic" }]);
    } finally {
      setBusy(false);
    }
  };

  const advisorData = advisor.token === token ? advisor.data : null;
  const advisorContact = intakeAdvisorContact(advisorData);
  const groups = current.status === "activo" && form ? intakeGroups(current.type) : [];
  const fieldError = (key) => {
    const found = errors.find((p) => p.field === key);
    return found ? errorText(found.code) : null;
  };
  const generalError = errors.find((p) => !p.field);

  return (
    <div className="public-report public-intake">
      <header className="public-report__bar">
        <Link to="/" className="public-report__logo" aria-label="ACL Propiedades">
          <Logo size="sm" />
        </Link>
        <div className="public-report__tools">
          <ThemeToggle />
          <LanguageToggle />
        </div>
      </header>

      <main className="public-intake__main">
        {current.status === "loading" && <LoadingState variant="lines" />}

        {["invalido", "revocado", "usado", "expirado", "error"].includes(current.status) && !sent && (
          <LinkNotice title={t(`intake.notice.${current.status}.title`)} text={t(`intake.notice.${current.status}.body`)} onRetry={current.status === "error" ? () => window.location.reload() : undefined} />
        )}

        {sent && (
          <div className="card public-intake__card" role="status">
            <h1>{t("intake.thanksTitle")}</h1>
            <p>{t("intake.thanksBody")}</p>
            <a className="btn btn-primary" href={intakeAdvisorUrl(advisorData, form?.name)} target="_blank" rel="noopener noreferrer">
              {t("intake.tellAdvisor", { name: advisorContact.isOffice ? t("intake.theOffice") : advisorContact.name })}
            </a>
            <Link to="/" className="btn btn-outline">
              {t("intake.backHome")}
            </Link>
          </div>
        )}

        {current.status === "activo" && form && !sent && (
          <form className="card public-intake__card" onSubmit={submit} noValidate>
            <h1>{t("intake.title")}</h1>
            <p>{t("intake.intro")}</p>
            <LinkExpiry date={current.expiresAt} />

            <section className="public-intake__section" aria-labelledby="intake-contact">
              <h2 id="intake-contact">{t("intake.contactTitle")}</h2>
              <div className="public-intake__grid">
                <div className="form-field public-intake__full">
                  <label htmlFor="intake-name">{t("intake.name")}</label>
                  <input id="intake-name" value={form.name} onChange={change("name")} autoComplete="name" maxLength={120} aria-invalid={fieldError("name") ? true : undefined} />
                  {fieldError("name") && (
                    <span className="form-error" role="alert">
                      {fieldError("name")}
                    </span>
                  )}
                </div>
                <div className="form-field">
                  <label htmlFor="intake-phone">{t("intake.phone")}</label>
                  <input id="intake-phone" type="tel" inputMode="tel" value={form.phone} onChange={change("phone")} autoComplete="tel" maxLength={30} aria-invalid={fieldError("phone") ? true : undefined} />
                  {fieldError("phone") && (
                    <span className="form-error" role="alert">
                      {fieldError("phone")}
                    </span>
                  )}
                </div>
                <div className="form-field">
                  <label htmlFor="intake-email">{t("intake.email")}</label>
                  <input id="intake-email" type="email" value={form.email} onChange={change("email")} autoComplete="email" maxLength={160} aria-invalid={fieldError("email") ? true : undefined} />
                  {fieldError("email") && (
                    <span className="form-error" role="alert">
                      {fieldError("email")}
                    </span>
                  )}
                </div>
              </div>
            </section>

            {groups.map((group) => (
              <section className="public-intake__section" key={group.key} aria-labelledby={`intake-g-${group.key}`}>
                <h2 id={`intake-g-${group.key}`}>{group.title}</h2>
                {group.key === "personal" && <p className="form-hint">{t("intake.optionalHint")}</p>}
                <div className="public-intake__grid">
                  {group.fields.map((field) => (
                    <IntakeField key={field.key} field={field} value={form[field.key]} onChange={change(field.key)} error={fieldError(field.key)} />
                  ))}
                </div>
              </section>
            ))}

            <div className="form-field public-intake__consent">
              <label>
                <input id="intake-consent" type="checkbox" checked={consent} onChange={(e) => { setConsent(e.target.checked); clearError("consent"); }} />
                <span>
                  {t("intake.consentBefore")}{" "}
                  <Link to="/aviso-de-privacidad" target="_blank" rel="noopener noreferrer">
                    {t("intake.consentLink")}
                  </Link>
                  .
                </span>
              </label>
              {fieldError("consent") && (
                <span className="form-error" role="alert">
                  {fieldError("consent")}
                </span>
              )}
            </div>

            {(generalError || errors.length > 1) && (
              <p className="form-error" role="alert">
                {generalError ? errorText(generalError.code) : t("intake.fixFields", { count: errors.length })}
              </p>
            )}
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {busy ? <span className="spinner" /> : null}
              {t("intake.submit")}
            </button>
            <p className="form-hint">{t("intake.privacyNote")}</p>
          </form>
        )}
      </main>

      <footer className="public-report__footer">
        <span>
          {OFFICE.name} · {officeFullAddress()}
        </span>
        <a href={`tel:${OFFICE.phoneTel}`}>{OFFICE.phoneDisplay}</a>
        <span>{t("linkHelp.intakeWhy")}</span>
        <NotForMe />
      </footer>
    </div>
  );
}
