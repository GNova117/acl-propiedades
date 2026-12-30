import { useEffect, useState } from "react";
import { describeCriteria } from "../lib/alertMatch";
import { alertSearchPath } from "../lib/alertLink";
import { formatMXN, propertyTypeLabel } from "../lib/format";
import LinkNotice from "../components/LinkNotice";
import { usePrivatePage } from "../lib/usePrivatePage";
import { Link, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import Seo from "../components/Seo";
import { db } from "../lib/dataStore";
import "./PublicForms.css";

// Enlace de baja que llevan todos los avisos por WhatsApp (/alertas/baja/<token>).
// Se apaga sola la alerta de ese aviso; no hay que iniciar sesión ni dar datos.
export default function AlertUnsubscribe() {
  const { token } = useParams();
  const { t } = useTranslation();
  const [state, setState] = useState("idle"); // idle | working | done | notFound | error

  usePrivatePage(undefined);
  // 855: qué alerta es. undefined = sin saber (se deja el botón); null = el enlace no existe.
  const [alert, setAlert] = useState(undefined);
  useEffect(() => {
    let active = true;
    db.describeAlert(token)
      .then((data) => active && setAlert(data))
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [token]);

  const pause = async () => {
    setState("working");
    try {
      const result = await db.pauseAlert(token);
      setState(result?.ok ? "paused" : "notFound");
    } catch {
      setState("error");
    }
  };
  const summary = !alert
    ? ""
    : alert.kind === "search"
      ? describeCriteria(alert.criteria, { money: formatMXN }).map((part) => (part.key === "type" ? propertyTypeLabel(t, part.value) : part.value)).join(" · ") || t("alerts.unsubscribe.anyProperty")
      : alert.property || "";

  const unsubscribe = async () => {
    setState("working");
    try {
      const result = await db.unsubscribeAlert(token);
      setState(result?.ok ? "done" : "notFound");
    } catch {
      setState("error");
    }
  };

  return (
    <>
      <Seo title={t("alerts.unsubscribe.title")} description={t("alerts.unsubscribe.text")} noindex />
      <div className="container public-form-page">
        <div className="card public-form-card" style={{ marginTop: "2.5rem", textAlign: "center" }}>
          {state === "done" ? (
            <>
              <h1 style={{ fontSize: "1.6rem" }}>{t("alerts.unsubscribe.doneTitle")}</h1>
              <p className="form-hint">{t("alerts.unsubscribe.doneText")}</p>
              <Link to="/propiedades" className="btn btn-outline">
                {t("alerts.unsubscribe.browse")}
              </Link>
            </>
          ) : state === "paused" ? (
            <p role="status">{t("alerts.unsubscribe.paused")}</p>
          ) : state === "notFound" || alert === null ? (
            <LinkNotice title={t("alerts.unsubscribe.notFoundTitle")} text={t("alerts.unsubscribe.notFoundText")} />
          ) : (
            <>
              <h1 style={{ fontSize: "1.6rem" }}>{t("alerts.unsubscribe.title")}</h1>
              <p className="form-hint">{t("alerts.unsubscribe.text")}</p>
              {summary && <p><strong>{summary}</strong></p>}
              {state === "error" && <p className="form-error" role="alert">{t("alerts.errors.generic")}</p>}
              <button type="button" className="btn btn-primary" onClick={unsubscribe} disabled={state === "working"}>
                {state === "working" ? <span className="spinner" /> : null}
                {t("alerts.unsubscribe.button")}
              </button>
              {alert?.active && (
                <p>
                  <button type="button" className="btn btn-outline" onClick={pause} disabled={state === "working"}>
                    {t("alerts.unsubscribe.pause")}
                  </button>{" "}
                  {alert.kind === "search" && (
                    <Link className="btn btn-outline" to={alertSearchPath(alert.criteria)}>{t("alerts.unsubscribe.change")}</Link>
                  )}
                </p>
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
}
