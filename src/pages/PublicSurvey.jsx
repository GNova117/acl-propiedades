import { useEffect, useState } from "react";
import { usePrivatePage } from "../lib/usePrivatePage";
import { Link, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import Logo from "../components/Logo";
import ThemeToggle from "../components/ThemeToggle";
import LanguageToggle from "../components/LanguageToggle";
import { db } from "../lib/dataStore";
import { surveyOutcome } from "../lib/visitSurvey";
import "./PublicVisitReport.css";
import "./PublicSurvey.css";
import LoadingState from "../components/LoadingState";
import LinkNotice from "../components/LinkNotice";
import { OFFICE_WHATSAPP } from "../lib/office";
import { linkHelpUrl } from "../lib/linkHelp";

// Enlace a «Escribir una reseña» de Google (opcional: VITE_GOOGLE_REVIEW_URL). Sin él, la invitación a reseñar no se muestra.
const GOOGLE_REVIEW_URL = import.meta.env.VITE_GOOGLE_REVIEW_URL || "";
const COMMENT_MAX = 500;
const REASONS = ["precio", "tamano", "ubicacion", "estado"];

// Página pública /opinion/<token>: el cliente califica su visita (1 a 5) y puede dejar un comentario. El token es el
// de su visita (/visita/<token>); la visita debe estar «realizada». Una sola respuesta por visita. Vive FUERA de
// PublicLayout, igual que /visita/ e /informe/: ese layout manda cada ruta a Google Analytics y el token no debe llegar ahí.
export default function PublicSurvey() {
  const { token } = useParams();
  const { t } = useTranslation();
  const [state, setState] = useState({ token: null, status: "loading", data: null });
  const current = state.token === token ? state : { status: "loading", data: null };
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [comment, setComment] = useState("");
  const [reasons, setReasons] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(null); // { rating } al enviar

  usePrivatePage(t("survey.pageTitle"));

  useEffect(() => {
    let cancelled = false;
    db.getVisitSurvey(token)
      .then((data) => !cancelled && setState({ token, status: data?.status || "invalido", data }))
      .catch(() => !cancelled && setState({ token, status: "error", data: null }));
    return () => {
      cancelled = true;
    };
  }, [token]);

  const submit = async (e) => {
    e.preventDefault();
    if (!rating) {
      setError(t("survey.pickRating"));
      return;
    }
    setBusy(true);
    setError("");
    try {
      const tags = REASONS.filter((k) => reasons.includes(k)).map((k) => t(`survey.reasons.${k}`, { lng: "es" }));
      const text = [tags.length ? `[${tags.join(", ")}]` : "", comment.trim()].filter(Boolean).join(" ").slice(0, COMMENT_MAX);
      const result = await db.submitVisitFeedback(token, rating, text || null);
      if (result?.ok) setSent({ rating });
      else if (result?.error === "already_answered") setState({ token, status: "respondida", data: current.data });
      else setError(t(`survey.errors.${result?.error}`, { defaultValue: t("survey.errors.generic") }));
    } catch {
      setError(t("survey.errors.generic"));
    } finally {
      setBusy(false);
    }
  };

  const property = current.data?.property;
  const label = property ? (property.code ? `${property.title} (${property.code})` : property.title) : "";
  const shown = hover || rating;
  const outcome = sent ? surveyOutcome(sent.rating, { googleReviewUrl: GOOGLE_REVIEW_URL }) : null;

  return (
    <div className="public-report public-survey">
      <header className="public-report__bar">
        <Link to="/" className="public-report__logo" aria-label="ACL Propiedades">
          <Logo size="sm" />
        </Link>
        <div className="public-report__tools">
          <ThemeToggle />
          <LanguageToggle />
        </div>
      </header>

      <main className="public-survey__main">
        {current.status === "loading" && <LoadingState variant="lines" />}

        {["invalido", "error", "no_disponible", "respondida"].includes(current.status) && !sent && (
          <LinkNotice title={t(`survey.notice.${current.status}.title`)} text={t(`survey.notice.${current.status}.body`)} onRetry={current.status === "error" ? () => window.location.reload() : undefined} />
        )}

        {current.status === "ok" && !sent && (
          <form className="card public-survey__card" onSubmit={submit} noValidate>
            <h1>{t("survey.title")}</h1>
            {label && <p className="public-survey__property">{label}</p>}
            <p>{t("survey.intro")}</p>

            <fieldset className="public-survey__stars">
              <legend>{t("survey.ratingLabel")}</legend>
              {/* Botones de opción de verdad: se mueven con las flechas del teclado. */}
              <div onMouseLeave={() => setHover(0)}>
                {[1, 2, 3, 4, 5].map((value) => (
                  <label key={value} className={`public-survey__star${value <= shown ? " is-on" : ""}`} onMouseEnter={() => setHover(value)}>
                    <input
                      type="radio"
                      name="rating"
                      className="public-survey__radio"
                      value={value}
                      checked={rating === value}
                      aria-checked={rating === value}
                      aria-label={t("survey.starAria", { count: value })}
                      onChange={() => {
                        setRating(value);
                        setError("");
                      }}
                    />
                    <span aria-hidden="true">★</span>
                  </label>
                ))}
              </div>
              {shown > 0 && <span className="public-survey__word">{t(`survey.words.${shown}`)}</span>}
            </fieldset>

            <fieldset className="public-survey__reasons">
              <legend>{t("survey.reasonsLabel")}</legend>
              {REASONS.map((key) => (
                <label key={key}>
                  <input type="checkbox" checked={reasons.includes(key)} onChange={(e) => setReasons((prev) => (e.target.checked ? [...prev, key] : prev.filter((k) => k !== key)))} />
                  {t(`survey.reasons.${key}`)}
                </label>
              ))}
            </fieldset>

            <div className="form-field">
              <label htmlFor="survey-comment">{t("survey.commentLabel")}</label>
              <textarea id="survey-comment" rows={4} maxLength={COMMENT_MAX} value={comment} onChange={(e) => setComment(e.target.value)} placeholder={t("survey.commentPlaceholder")} />
              <span className="form-hint">{t("survey.privacy")}</span>
            </div>

            {error && <p className="form-error" role="alert">{error}</p>}
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {busy ? <span className="spinner" /> : null}
              {t("survey.submit")}
            </button>
          </form>
        )}

        {sent && (
          <div className="card public-survey__card" role="status">
            <h1>{t("survey.thanksTitle")}</h1>
            <p>{t(outcome.invite ? "survey.thanksHappy" : "survey.thanksOther")}</p>
            {outcome.invite && (
              <a className="btn btn-primary" href={GOOGLE_REVIEW_URL} target="_blank" rel="noopener noreferrer">
                {t("survey.googleCta")}
              </a>
            )}
            {sent.rating <= 3 && (
              <a className="btn btn-primary" href={linkHelpUrl(OFFICE_WHATSAPP, t("linkHelp.badVisit", { lng: "es" }))} target="_blank" rel="noopener noreferrer">
                {t("linkHelp.talkToSomeone")}
              </a>
            )}
            <Link to="/" className="btn btn-outline">{t("survey.backHome")}</Link>
          </div>
        )}
      </main>
    </div>
  );
}
