import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { usePrivatePage } from "../lib/usePrivatePage";
import Logo from "../components/Logo";
import ThemeToggle from "../components/ThemeToggle";
import LanguageToggle from "../components/LanguageToggle";
import LoadingState from "../components/LoadingState";
import LinkExpiry from "../components/LinkExpiry";
import { db } from "../lib/dataStore";
import "./PublicVisitReport.css";
import "./PublicRemodelProgress.css";

// Avance de la obra que recibe el cliente por un enlace privado (/avance/<token>; auditoría 451): las fotos de avance con su nota
// y fecha, de la más antigua a la más reciente. Solo lectura, sin sesión. Nunca recibos, materiales ni montos (ver la función
// edge `avance-obra`). Vive FUERA de PublicLayout por la misma razón que /informe/<token>: el token no debe llegar a analítica.
export default function PublicRemodelProgress() {
  const { token } = useParams();
  const { t, i18n } = useTranslation();
  const [result, setResult] = useState({ token: null, status: "loading", payload: null });
  // Se deriva al renderizar: si el token de la URL cambia, el resultado viejo deja de aplicar.
  const state = result.token === token ? result : { status: "loading", payload: null };
  usePrivatePage(t("remodelPublic.pageTitle"));

  useEffect(() => {
    let cancelled = false;
    Promise.resolve(db.getPublicRemodelProgress(token))
      .then((payload) => !cancelled && setResult(payload ? { token, status: "ready", payload } : { token, status: "invalid", payload: null }))
      .catch(() => !cancelled && setResult({ token, status: "error", payload: null }));
    return () => {
      cancelled = true;
    };
  }, [token]);

  const locale = i18n.language?.startsWith("en") ? "en-US" : "es-MX";
  const entries = state.payload?.entries || [];

  return (
    <div className="public-report">
      <header className="public-report__bar">
        <Link to="/" className="public-report__logo" aria-label="ACL Propiedades">
          <Logo size="sm" />
        </Link>
        <div className="public-report__tools">
          <ThemeToggle />
          <LanguageToggle />
        </div>
      </header>

      <main className="public-report__main">
        <h1>{state.status === "ready" ? state.payload.project.name : t("remodelPublic.title")}</h1>

        {state.status === "loading" && <LoadingState variant="lines" />}

        {state.status === "invalid" && (
          <div className="card public-report__notice">
            <h2>{t("remodelPublic.invalidTitle")}</h2>
            <p>{t("remodelPublic.invalidBody")}</p>
          </div>
        )}

        {state.status === "error" && (
          <div className="card public-report__notice">
            <h2>{t("remodelPublic.errorTitle")}</h2>
            <p>{t("remodelPublic.errorBody")}</p>
          </div>
        )}

        {state.status === "ready" && (
          <>
            <p className="public-report__intro">{t("remodelPublic.intro")}</p>
            <LinkExpiry date={state.payload.expires_at} />
            {entries.length === 0 ? (
              <p className="card public-report__notice" data-testid="remodel-empty">{t("remodelPublic.empty")}</p>
            ) : (
              <ol className="remodel-public__timeline" data-testid="remodel-timeline">
                {entries.map((entry) => (
                  <li key={entry.id} className="card remodel-public__entry">
                    <a href={entry.url} target="_blank" rel="noopener noreferrer" aria-label={t("remodelPublic.openPhoto")}>
                      <img src={entry.url} alt={entry.note || t("remodelPublic.photoAlt", { date: new Date(entry.created_at).toLocaleDateString(locale) })} loading="lazy" decoding="async" />
                    </a>
                    <div className="remodel-public__text">
                      <strong>{new Date(entry.created_at).toLocaleDateString(locale, { day: "numeric", month: "long", year: "numeric" })}</strong>
                      {entry.note && <p>{entry.note}</p>}
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </>
        )}
      </main>

      <footer className="public-report__footer">
        <span>ACL Propiedades</span>
        <span>{t("remodelPublic.footer")}</span>
      </footer>
    </div>
  );
}
