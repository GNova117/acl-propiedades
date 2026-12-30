import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { usePrivatePage } from "../lib/usePrivatePage";
import Logo from "../components/Logo";
import ThemeToggle from "../components/ThemeToggle";
import LanguageToggle from "../components/LanguageToggle";
import LinkExpiry from "../components/LinkExpiry";
import { db } from "../lib/dataStore";
import "./PublicVisitReport.css";

// Expediente que recibe el notario o el banco (/expediente/<token>; auditoría 1122). Pide el código de 6 números antes de mostrar
// nada; los archivos se abren con enlaces que duran 10 minutos. Fuera de PublicLayout: el token no debe llegar a analítica.
export default function PublicClientFile() {
  const { token } = useParams();
  const { t, i18n } = useTranslation();
  const [code, setCode] = useState("");
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  usePrivatePage(t("fileShare.public.title"));
  const locale = i18n.language?.startsWith("en") ? "en-US" : "es-MX";

  const open = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const data = await db.openClientFileShare(token, code.trim());
      if (data.error) setError(data.error);
      else setResult(data);
    } catch {
      setError("server");
    }
    setBusy(false);
  };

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
        <h1>{result ? t("fileShare.public.of", { name: result.client.name }) : t("fileShare.public.title")}</h1>

        {!result && (
          <form onSubmit={open} className="card public-report__notice">
            <label>
              {t("fileShare.public.code")}
              <input type="text" inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} required value={code} onChange={(e) => setCode(e.target.value)} />
            </label>
            <button type="submit" className="btn btn-primary" disabled={busy}>{t("fileShare.public.open")}</button>
            {error && <p role="alert">{t(`fileShare.public.errors.${error}`, { defaultValue: t("fileShare.public.errors.server") })}</p>}
          </form>
        )}

        {result && (
          <>
            <LinkExpiry date={result.expires_at} />
            {result.documents.length === 0 ? (
              <p className="card public-report__notice">{t("fileShare.public.empty")}</p>
            ) : (
              <ul data-testid="file-share-documents">
                {result.documents.map((d) => (
                  <li key={d.id} className="card public-report__notice">
                    <a href={d.url} target="_blank" rel="noopener noreferrer">{t(`documentCapture.docTypes.${d.doc_type}`, { defaultValue: d.doc_type })}</a>
                    {d.captured_at && <span> · {new Date(d.captured_at).toLocaleDateString(locale)}</span>}
                  </li>
                ))}
              </ul>
            )}
            <p className="form-hint">{t("fileShare.public.privacy")}</p>
          </>
        )}
      </main>

      <footer className="public-report__footer">
        <span>ACL Propiedades</span>
      </footer>
    </div>
  );
}
