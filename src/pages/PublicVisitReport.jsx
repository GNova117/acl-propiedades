import { useEffect, useMemo, useState } from "react";
import { usePrivatePage } from "../lib/usePrivatePage";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import Logo from "../components/Logo";
import ThemeToggle from "../components/ThemeToggle";
import LanguageToggle from "../components/LanguageToggle";
import VisitReportView from "../components/VisitReportView";
import { db } from "../lib/dataStore";
import { formatVisitDate } from "../lib/visitReport";
import { monthLabel, monthPayload, parseMonthValue } from "../lib/visitMonthly";
import { visitPdfLabels } from "../lib/visitReportLabels";
import "./PublicVisitReport.css";
import LoadingState from "../components/LoadingState";
import { notify } from "../lib/toast";
import LinkExpiry from "../components/LinkExpiry";
import LinkNotice from "../components/LinkNotice";
import { OFFICE_WHATSAPP } from "../lib/office";
import { linkHelpUrl } from "../lib/linkHelp";

// Informe de visitas que recibe el vendedor por un enlace privado
// (/informe/<token>): solo lectura, sin iniciar sesión, sin nombres de
// prospectos (la base de datos ni siquiera se los manda).
//
// Vive FUERA de PublicLayout a propósito: ese layout registra cada ruta en
// Google Analytics, y el token (que es lo que da acceso) no debe llegar ahí —
// tampoco necesita el menú, el botón de WhatsApp ni las decoraciones del sitio.
export default function PublicVisitReport() {
  const { token } = useParams();
  const { t, i18n } = useTranslation();
  // status: "loading" | "ready" | "invalid" (enlace inexistente/regenerado/
  // desactivado) | "error". Se guarda junto con el token al que pertenece: si el
  // token de la URL cambia, el resultado viejo deja de aplicar y se vuelve a
  // "loading" derivándolo al renderizar, sin poner estado dentro del efecto.
  const [result, setResult] = useState({ token: null, status: "loading", payload: null });
  const [searchParams] = useSearchParams();
  const month = parseMonthValue(searchParams.get("mes")) ? searchParams.get("mes") : "";
  const monthly = useMemo(() => (month && result.payload ? { ...result, payload: monthPayload(result.payload, month) } : result), [result, month]);
  const state = monthly.token === token ? monthly : { status: "loading", payload: null };
  const [pdfBusy, setPdfBusy] = useState(false);
  const now = useMemo(() => new Date(), []);

  // Que no se indexe ni se archive, y que el navegador no mande el enlace como
  // "referrer" a otros sitios. Se quitan al salir para no dejar esas etiquetas
  // pegadas al navegar dentro de la SPA.
  usePrivatePage(t("visits.public.pageTitle"));

  useEffect(() => {
    let cancelled = false;
    db.getVisitReportByToken(token)
      .then((payload) => !cancelled && setResult(payload ? { token, status: "ready", payload } : { token, status: "invalid", payload: null }))
      .catch(() => !cancelled && setResult({ token, status: "error", payload: null }));
    return () => {
      cancelled = true;
    };
  }, [token]);

  const handleDownloadPdf = async () => {
    setPdfBusy(true);
    try {
      const { downloadVisitReportPdf } = await import("../lib/visitReportPdf");
      const { payload } = state;
      await downloadVisitReportPdf(payload, visitPdfLabels(t, i18n.language, payload, new Date()), `informe-visitas-${payload.property.code || "acl"}`);
    } catch (err) {
      notify(err.message || t("visits.report.pdfError"));
    } finally {
      setPdfBusy(false);
    }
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
        <h1>{t("visits.public.title")}</h1>

        {state.status === "loading" && <LoadingState variant="lines" />}

        {state.status === "invalid" && <LinkNotice title={t("visits.public.invalidTitle")} text={t("visits.public.invalidBody")} />}
        {state.status === "error" && <LinkNotice title={t("visits.public.errorTitle")} text={t("visits.public.errorBody")} onRetry={() => window.location.reload()} />}

        {state.status === "ready" && (
          <>
            <p className="public-report__intro">{t("visits.public.intro")}</p>
            {month && <p className="form-hint">{monthLabel(month, i18n.language)}</p>}
            <LinkExpiry date={state.payload?.link_expires_at} className="form-hint vr-noprint" />
            <VisitReportView payload={state.payload} now={now} />
            <div className="public-report__actions vr-noprint">
              <button type="button" className="btn btn-primary" onClick={handleDownloadPdf} disabled={pdfBusy}>
                {pdfBusy ? <span className="spinner" /> : null}
                {t("visits.report.downloadPdf")}
              </button>
              <a className="btn btn-outline" href={linkHelpUrl(OFFICE_WHATSAPP, t("linkHelp.reportReply", { lng: "es", property: state.payload.property.title }))} target="_blank" rel="noopener noreferrer">
                {t("linkHelp.replyAdvisor")}
              </a>
            </div>
          </>
        )}
      </main>

      <footer className="public-report__footer">
        <span>ACL Propiedades</span>
        {state.status === "ready" && <span>{t("visits.public.updated", { date: formatVisitDate(now.toISOString(), i18n.language) })}</span>}
      </footer>
    </div>
  );
}
