import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { db } from "../../lib/dataStore";
import { useAuth } from "../../context/useAuth.js";
import VisitReportView from "../../components/VisitReportView";
import VisitProspect from "../../components/VisitProspect";
import { formatVisitDate, formatVisitDateTime, reasonLabel, reportUrl } from "../../lib/visitReport";
import { visitPdfLabels } from "../../lib/visitReportLabels";
import { monthLabel, monthOptions, monthPayload, parseMonthValue } from "../../lib/visitMonthly";
import "../../components/VisitReportView.css";
import "./admin.css";
import "./AdminVisits.css";
import LoadingState from "../../components/LoadingState";
import { confirmDialog, notify } from "../../lib/toast";

// Informe de visitas de UNA propiedad: la vista previa exacta de lo que recibe
// el vendedor (mismo componente, mismo JSON anonimizado), el enlace privado
// para mandárselo y el PDF. Debajo, el registro interno con los nombres de los
// prospectos y las notas, que el vendedor nunca ve.
//
// La ruta es /admin/visitas/propiedad/:propertyId sin importar el tipo de
// propiedad (a diferencia de la Bitácora, que cuelga de /propiedades o
// /naves-industriales): este apartado se otorga por rol 'visitas', no por el
// tipo de propiedad, y así no hay dos rutas para lo mismo.
import { normalizeMxWhatsapp } from "../../lib/format";

export default function AdminPropertyVisits() {
  const { propertyId } = useParams();
  const { t, i18n } = useTranslation();
  const { advisorId } = useAuth();
  const seesAll = advisorId == null;
  const [searchParams, setSearchParams] = useSearchParams();
  // ?mes=2026-09 → informe solo de ese mes (el que se le manda al propietario); sin él, todo el historial.
  const month = parseMonthValue(searchParams.get("mes")) ? searchParams.get("mes") : "";

  const [report, setReport] = useState(null);
  const [visits, setVisits] = useState([]);
  const [advisors, setAdvisors] = useState([]);
  const [link, setLink] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [busy, setBusy] = useState(false);
  const [copyState, setCopyState] = useState("");
  const [pdfBusy, setPdfBusy] = useState(false);
  const [emailTo, setEmailTo] = useState("");
  const [emailStatus, setEmailStatus] = useState("idle"); // idle | sending | sent | error
  const urlInput = useRef(null);
  // 1047 y 1048: el informe va al dueño ligado a la propiedad, sin escribir su teléfono ni su correo.
  const [owner, setOwner] = useState(null);
  useEffect(() => {
    let cancelled = false;
    db.getPropertyOwner(propertyId)
      .then((found) => {
        if (cancelled || !found) return;
        setOwner(found);
        setEmailTo((current) => current || found.email || "");
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [propertyId]);
  // Fijo por carga: los días en el mercado no cambian mientras la página está abierta.
  const now = useMemo(() => new Date(), []);

  const load = () => {
    setLoading(true);
    Promise.all([db.getVisitReport(propertyId), db.getVisits({ propertyId }), db.getReportLink(propertyId), db.getAdvisors()])
      .then(([reportData, visitData, linkData, advisorData]) => {
        setReport(reportData);
        setVisits(visitData);
        setLink(linkData);
        setAdvisors(advisorData);
        setLoadError("");
      })
      .catch((err) => setLoadError(err.message || "Error"))
      .finally(() => setLoading(false));
  };

  useEffect(load, [propertyId]);

  const advisorName = (id) => advisors.find((a) => a.id === id)?.name || "—";
  // 1049: con un mes elegido, el enlace que se manda muestra solo ese mes.
  const url = link ? `${reportUrl(link.token)}${month ? `?mes=${month}` : ""}` : "";
  const propertyTitle = report?.property?.title || "";
  const shownReport = useMemo(() => (report && month ? monthPayload(report, month) : report), [report, month]);
  const periodLabel = month ? monthLabel(month, i18n.language) : "";
  const months = useMemo(() => monthOptions(12, now), [now]);
  const queue = (searchParams.get("cola") || "").split(",").filter(Boolean);
  const setMonth = (value) => setSearchParams(value ? { mes: value } : {}, { replace: true });
  const back = `/admin/visitas/propiedad/${propertyId}`;

  const run = async (action) => {
    setBusy(true);
    try {
      await action();
    } catch (err) {
      notify(err.message || t("visits.form.saveError"));
    } finally {
      setBusy(false);
    }
  };

  const createLink = () => run(async () => setLink(await db.saveReportLink(propertyId)));

  const regenerateLink = async () => {
    if (!await confirmDialog(t("visits.share.confirmRegenerate"))) return;
    return run(async () => {
      setLink(await db.saveReportLink(propertyId));
      setCopyState("");
    });
  };

  const disableLink = async () => {
    if (!await confirmDialog(t("visits.share.confirmDisable"))) return;
    return run(async () => {
      await db.deleteReportLink(propertyId);
      setLink(null);
      setCopyState("");
    });
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopyState("copied");
    } catch {
      // Sin permiso de portapapeles (o http en una prueba en el celular): se deja
      // el enlace seleccionado para copiarlo a mano.
      urlInput.current?.select();
      setCopyState("manual");
    }
  };

  const handleDeleteVisit = async (id) => {
    if (!await confirmDialog(t("visits.confirmDelete"))) return;
    try {
      await db.deleteVisit(id);
      load();
    } catch (err) {
      notify(err.message || t("visits.form.saveError"));
    }
  };

  const ownerDigits = normalizeMxWhatsapp(owner?.phone) || "";
  const whatsappHref = `https://wa.me/${ownerDigits}?text=${encodeURIComponent(t("visits.share.whatsappMessage", { title: propertyTitle, url }))}`;

  const sendByEmail = async () => {
    if (!emailTo.trim()) return;
    setEmailStatus("sending");
    try {
      await db.sendEmail({
        to: emailTo.trim(),
        subject: t("visits.share.emailSubject", { title: propertyTitle }),
        html: `<p>${t("visits.share.emailBody", { title: propertyTitle })}</p><p><a href="${url}">${url}</a></p>`,
      });
      setEmailStatus("sent");
    } catch (err) {
      notify(err.message || t("visits.share.emailError"));
      setEmailStatus("error");
    }
  };

  const handleDownloadPdf = async () => {
    setPdfBusy(true);
    try {
      const { downloadVisitReportPdf } = await import("../../lib/visitReportPdf");
      await downloadVisitReportPdf(
        shownReport,
        visitPdfLabels(t, i18n.language, shownReport, new Date(), periodLabel),
        `informe-visitas-${report.property.code || propertyTitle}${month ? `-${month}` : ""}`
      );
    } catch (err) {
      notify(err.message || t("visits.report.pdfError"));
    } finally {
      setPdfBusy(false);
    }
  };

  if (loading && !report) return <LoadingState />;

  if (loadError || !report) {
    return (
      <div>
        <div className="admin-header">
          <h1>{t("visits.propertyTitle")}</h1>
          <Link to="/admin/visitas" className="btn btn-outline">
            {t("visits.backToList")}
          </Link>
        </div>
        <p className="form-error" role="alert">{loadError ? t("visits.loadError", { error: loadError }) : t("visits.property.notFound")}</p>
      </div>
    );
  }

  return (
    <div className="visit-property">
      {queue.length > 0 && month && (
        <p className="visit-note">
          <Link className="btn btn-primary btn-sm" to={`/admin/visitas/propiedad/${queue[0]}?mes=${month}${queue.length > 1 ? `&cola=${queue.slice(1).join(",")}` : ""}`}>
            {t("visits.monthly.next", { count: queue.length })}
          </Link>
        </p>
      )}
      <div className="admin-header">
        <div>
          <h1>{t("visits.propertyTitle")}</h1>
          <p className="form-hint">{[report.property.code, propertyTitle].filter(Boolean).join(" · ")}</p>
        </div>
        <div className="admin-header__actions">
          <Link to={`/admin/visitas/nueva?propiedad=${propertyId}`} className="btn btn-primary">
            {t("visits.newVisit")}
          </Link>
          <button type="button" className="btn btn-outline" onClick={handleDownloadPdf} disabled={pdfBusy}>
            {pdfBusy ? <span className="spinner" /> : null}
            {t("visits.report.downloadPdf")}
          </button>
        </div>
      </div>

      <section className="card visit-share">
        <h2>{t("visits.share.title")}</h2>
        <p className="visit-note">{t("visits.share.intro")}</p>
        {link ? (
          <>
            <div className="visit-share__url">
              <input ref={urlInput} type="text" readOnly value={url} aria-label={t("visits.share.linkLabel")} onFocus={(e) => e.target.select()} />
              <button type="button" className="btn btn-outline" onClick={copyLink}>
                {copyState === "copied" ? `✓ ${t("visits.share.copied")}` : t("visits.share.copy")}
              </button>
            </div>
            {copyState === "manual" && <p className="visit-note">{t("visits.share.copyManual")}</p>}
            <div className="visit-share__actions">
              <a href={url} target="_blank" rel="noreferrer" className="btn btn-outline btn-sm">
                {t("visits.share.open")}
              </a>
              <a href={whatsappHref} target="_blank" rel="noreferrer" className="btn btn-outline btn-sm">
                {t("visits.share.whatsapp")}
              </a>
              <button type="button" className="btn btn-outline btn-sm" onClick={regenerateLink} disabled={busy}>
                {t("visits.share.regenerate")}
              </button>
              <button type="button" className="btn btn-danger btn-sm" onClick={disableLink} disabled={busy}>
                {t("visits.share.disable")}
              </button>
            </div>
            <p className="visit-note mt-3 mb-0">
              {t("visits.share.createdOn", { date: formatVisitDate(link.created_at, i18n.language) })}
              {link.expires_at ? ` ${t("visits.share.expiresOn", { date: formatVisitDate(link.expires_at, i18n.language) })}` : ""} {t("visits.share.rotateHint")}
            </p>
            <div className="visit-share__email" style={{ marginTop: "0.9rem", display: "flex", gap: "0.5rem", flexWrap: "wrap", alignItems: "flex-end" }}>
              <div className="form-field" style={{ marginBottom: 0, flex: "1 1 220px" }}>
                <label htmlFor="visit-email-to">{t("visits.share.emailLabel")}</label>
                <input
                  id="visit-email-to"
                  type="email"
                  value={emailTo}
                  onChange={(e) => {
                    setEmailTo(e.target.value);
                    setEmailStatus("idle");
                  }}
                  placeholder="propietario@correo.com"
                />
              </div>
              <button type="button" className="btn btn-outline btn-sm" onClick={sendByEmail} disabled={!emailTo.trim() || emailStatus === "sending"}>
                {emailStatus === "sending" ? <span className="spinner" /> : null}
                {emailStatus === "sent" ? `✓ ${t("visits.share.emailSent")}` : t("visits.share.emailSend")}
              </button>
            </div>
          </>
        ) : (
          <button type="button" className="btn btn-primary" onClick={createLink} disabled={busy}>
            {busy ? <span className="spinner" /> : null}
            {t("visits.share.create")}
          </button>
        )}
      </section>

      <section>
        <h2 className="visit-section-title">{t("visits.preview.title")}</h2>
        <p className="visit-note">{t("visits.preview.hint")}</p>
        <div className="form-field" style={{ maxWidth: 280 }}>
          <label htmlFor="visit-period">{t("visits.monthly.period")}</label>
          <select id="visit-period" value={month} onChange={(e) => setMonth(e.target.value)}>
            <option value="">{t("visits.monthly.allTime")}</option>
            {months.map((value) => (
              <option key={value} value={value}>
                {monthLabel(value, i18n.language)}
              </option>
            ))}
          </select>
        </div>
        {month && <p className="visit-note">{t("visits.monthly.linkNote")}</p>}
        <VisitReportView payload={shownReport} now={now} periodLabel={periodLabel} />
      </section>

      <section>
        <h2 className="visit-section-title">{t("visits.internal.title")}</h2>
        <p className="visit-note">
          {t("visits.internal.hint")} {!seesAll && t("visits.internal.ownOnly")}
        </p>
        <div className="card admin-table-wrapper">
          <table className="admin-table visits-table">
            <thead>
              <tr>
                <th>{t("visits.table.when")}</th>
                <th>{t("visits.table.prospect")}</th>
                <th>{t("visits.table.interest")}</th>
                <th>{t("visits.table.reasons")}</th>
                {seesAll && <th>{t("visits.table.advisor")}</th>}
                <th>{t("visits.table.comment")}</th>
                <th>{t("common.actions")}</th>
              </tr>
            </thead>
            <tbody>
              {visits.length === 0 ? (
                <tr>
                  <td colSpan={seesAll ? 7 : 6}>{t("visits.internal.empty")}</td>
                </tr>
              ) : (
                visits.map((visit) => (
                  <tr key={visit.id}>
                    <td className="visits-table__when">{formatVisitDateTime(visit.visited_at, i18n.language)}</td>
                    <td>
                      <VisitProspect visit={visit} />
                    </td>
                    <td>
                      <span className={`vr-badge vr-badge--${visit.interest}`}>{t(`visits.interest.${visit.interest}`)}</span>
                    </td>
                    <td className="visits-table__reasons">
                      {visit.reasons?.length > 0 ? (
                        <ul className="vr-chips">
                          {visit.reasons.map((key) => (
                            <li key={key}>{reasonLabel(t, key)}</li>
                          ))}
                        </ul>
                      ) : (
                        "—"
                      )}
                    </td>
                    {seesAll && <td>{advisorName(visit.advisor_id)}</td>}
                    <td className="visits-table__comment">
                      {visit.comments ? <span>{visit.comments}</span> : "—"}
                      {visit.internal_notes && (
                        <div className="visit-note" style={{ margin: "0.35rem 0 0" }}>
                          <strong>{t("visits.form.internalNotes")}:</strong> {visit.internal_notes}
                        </div>
                      )}
                    </td>
                    <td className="admin-table__actions">
                      <Link to={`/admin/visitas/${visit.id}`} state={{ from: back }} className="btn btn-outline btn-sm">
                        {t("common.edit")}
                      </Link>
                      <button type="button" className="btn btn-danger btn-sm" onClick={() => handleDeleteVisit(visit.id)}>
                        {t("common.delete")}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
