import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { db } from "../../lib/dataStore";
import { DOC_TYPE_ASPECT, docTypesForClientType, isPdfDoc } from "../../lib/format";
import { downloadClientDocumentAsPdf } from "../../lib/clientDocPdf";
import DocumentCapture from "../../components/DocumentCapture";
import DocumentPreviewModal from "../../components/DocumentPreviewModal";
import ExpedienteAvaluoModal from "../../components/ExpedienteAvaluoModal";
import ClientValuations from "../../components/ClientValuations";
import AdminPortalLinkPanel from "../../components/portal/AdminPortalLinkPanel";
import AdminPortalDocumentReview from "../../components/portal/AdminPortalDocumentReview";
import AdminPortalTramitePanel from "../../components/portal/AdminPortalTramitePanel";
import ClientFileSharePanel from "../../components/ClientFileSharePanel";
import { requestedDocsFor } from "../../lib/clientPortal";
import { documentAgeDays, documentFreshness, documentsToRenew } from "../../lib/documentFreshness";
import "./admin.css";
import LoadingState from "../../components/LoadingState";
import { confirmDialog } from "../../lib/toast";
import { notifyLoadError, tryAction } from "../../lib/loadError";
import TrashPanel from "../../components/TrashPanel";

// Tope de Supabase Storage para el bucket client-documents: arriba de esto
// el servidor rechaza la subida, así que se avisa antes de intentarla (un
// escaneo de escrituras a 300 DPI se pasa fácil de este tamaño).
const MAX_PDF_MB = 50;

export default function AdminClientDocuments() {
  const { id } = useParams();
  const { t, i18n } = useTranslation();
  const [client, setClient] = useState(null);
  const [documents, setDocuments] = useState([]);
  const [linkedClient, setLinkedClient] = useState(null);
  const [loading, setLoading] = useState(true);
  const [capturingType, setCapturingType] = useState(null);
  const [expedienteOpen, setExpedienteOpen] = useState(false);
  const [previewDoc, setPreviewDoc] = useState(null);
  const [downloadingId, setDownloadingId] = useState(null);
  const [downloadErrorId, setDownloadErrorId] = useState(null);
  const [downloadErrorDetail, setDownloadErrorDetail] = useState("");
  const [uploadingType, setUploadingType] = useState(null);
  const [uploadErrorType, setUploadErrorType] = useState(null);
  const [uploadErrorDetail, setUploadErrorDetail] = useState("");
  const [monthFilter, setMonthFilter] = useState("");
  const [yearFilter, setYearFilter] = useState("");
  const [stateFilter, setStateFilter] = useState("");
  const [tramite, setTramite] = useState(null);
  const [trashTick, setTrashTick] = useState(0);

  const load = () => {
    Promise.all([db.getClientById(id), db.getClientDocuments(id)]).then(([clientData, docs]) => {
      setClient(clientData);
      setDocuments(docs);
      setLoading(false);
    }).catch((err) => { notifyLoadError(err); setLoading(false); });
  };

  useEffect(load, [id]);

  useEffect(() => {
    db.getClientTramite(id).then(setTramite).catch(() => setTramite(null));
  }, [id]);

  // El cliente vinculado (expediente conjunto) solo se usa para
  // preseleccionarlo al armar el expediente para avalúos.
  useEffect(() => {
    db.getClientLink(id).then((link) => setLinkedClient(link?.other_client || null)).catch(notifyLoadError);
  }, [id]);

  const handleAccept = async ({ blob, qualityMetrics }) => {
    await db.addClientDocument({ client_id: id, doc_type: capturingType, blob, quality_metrics: qualityMetrics });
    setCapturingType(null);
    load();
  };

  // Un PDF ya existente se sube tal cual, sin pasar por la cámara ni por
  // el análisis de nitidez/brillo de DocumentCapture.jsx — ese análisis es
  // de imagen, no aplica a un PDF.
  const handlePdfUpload = async (docType, e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploadErrorType(null);
    setUploadErrorDetail("");
    if (file.size > MAX_PDF_MB * 1024 * 1024) {
      setUploadErrorType(docType);
      setUploadErrorDetail(
        t("documentCapture.pdfTooLarge", { size: (file.size / (1024 * 1024)).toFixed(1), max: MAX_PDF_MB })
      );
      return;
    }
    setUploadingType(docType);
    try {
      await db.addClientDocument({ client_id: id, doc_type: docType, blob: file, quality_metrics: {} });
      load();
    } catch (err) {
      // Sin esto la promesa quedaba rechazada sin dueño: el botón no hacía
      // nada visible y no había forma de saber por qué no subió.
      console.error("addClientDocument", err);
      setUploadErrorType(docType);
      setUploadErrorDetail(t("documentCapture.uploadError", { detail: err?.message || String(err) }));
    } finally {
      setUploadingType(null);
    }
  };

  const handleDeleteDoc = async (docId) => {
    const doc = documents.find((d) => d.id === docId);
    const name = `${t(`documentCapture.docTypes.${doc?.doc_type}`)} — ${client?.name || ""}`;
    if (!await confirmDialog(t("trash.documentConfirm", { name }))) return;
    if (!(await tryAction(() => db.trashClientDocument(docId)))) return;
    setTrashTick((n) => n + 1);
    load();
  };

  const handleDownload = async (doc) => {
    setDownloadingId(doc.id);
    setDownloadErrorId(null);
    try {
      await downloadClientDocumentAsPdf(doc, `${client?.name || "cliente"}_${doc.doc_type}`);
    } catch (err) {
      console.error("downloadClientDocumentAsPdf", err);
      setDownloadErrorId(doc.id);
      setDownloadErrorDetail(err?.message || String(err));
    } finally {
      setDownloadingId(null);
    }
  };

  const months = t("dateFilter.months", { returnObjects: true });

  const years = useMemo(() => {
    const set = new Set(documents.filter((d) => d.captured_at).map((d) => new Date(d.captured_at).getFullYear()));
    return Array.from(set).sort((a, b) => b - a);
  }, [documents]);

  const filteredDocuments = useMemo(() => {
    if (!monthFilter && !yearFilter && !["pendiente", "rechazado"].includes(stateFilter)) return documents;
    return documents.filter((d) => {
      if (stateFilter === "pendiente" && !(d.source === "client_portal" && d.review_status !== "valido" && d.review_status !== "rechazado")) return false;
      if (stateFilter === "rechazado" && d.review_status !== "rechazado") return false;
      if (!monthFilter && !yearFilter) return true;
      if (!d.captured_at) return false;
      const date = new Date(d.captured_at);
      if (monthFilter && date.getMonth() + 1 !== Number(monthFilter)) return false;
      if (yearFilter && date.getFullYear() !== Number(yearFilter)) return false;
      return true;
    });
  }, [documents, monthFilter, yearFilter, stateFilter]);

  // Los del tipo de cliente y, además, cualquier otro que haya llegado (p. ej.
  // el asesor le pidió por el portal un estado de cuenta a un comprador): si
  // no, lo que subió el cliente no aparecería aquí para revisarlo.
  const baseDocTypes = docTypesForClientType(client?.type);
  const gridDocTypes = [...baseDocTypes, ...[...new Set(documents.map((d) => d.doc_type))].filter((d) => !baseDocTypes.includes(d))];

  // 1018: con un estado elegido solo se ven los tipos que lo tienen (o, en «faltantes», los que no tienen nada).
  const visibleDocTypes = gridDocTypes.filter((type) => {
    if (stateFilter === "faltante") return !documents.some((d) => d.doc_type === type);
    if (stateFilter) return filteredDocuments.some((d) => d.doc_type === type);
    return true;
  });

  // 438: comprobantes y constancias con más de 3 meses (o a punto) que conviene volver a pedir.
  const toRenew = documentsToRenew(documents);

  if (loading) return <LoadingState />;

  return (
    <div>
      <div className="admin-header">
        <div>
          <h1>{t("admin.clientDocuments")}</h1>
          <p className="form-hint">{client?.name}</p>
        </div>
        <div className="admin-header__actions">
          <button type="button" className="btn btn-primary" onClick={() => setExpedienteOpen(true)}>
            {t("expedienteAvaluo.title")}
          </button>
          <Link to={`/admin/clientes/${id}`} className="btn btn-outline">
            {t("common.close")}
          </Link>
        </div>
      </div>

      <AdminPortalLinkPanel clientId={id} requestedDocs={client ? requestedDocsFor(tramite, client.type) : []} />
      {client && <ClientFileSharePanel key={`share-${client.id}`} clientId={client.id} />}
      {client && <AdminPortalTramitePanel key={client.id} client={client} documents={documents} onSaved={setTramite} />}

      {toRenew.length > 0 && (
        <div className="card docs-renew" role="status" data-testid="docs-renew">
          <strong>{t("documentFreshness.title", { count: toRenew.length })}</strong>
          <ul className="docs-renew__list">
            {toRenew.map((x) => (
              <li key={x.docType} className={`doc-fresh doc-fresh--${x.state}`}>
                {t(`documentCapture.docTypes.${x.docType}`)} — {t(`documentFreshness.${x.state}`, { days: x.ageDays })}
              </li>
            ))}
          </ul>
          <p className="form-hint mb-0">{t("documentFreshness.hint")}</p>
        </div>
      )}

      <div className="form-row" style={{ maxWidth: 480, marginBottom: "1.25rem" }}>
        <div className="form-field">
          <label htmlFor="doc-month-filter">{t("dateFilter.month")}</label>
          <select id="doc-month-filter" value={monthFilter} onChange={(e) => setMonthFilter(e.target.value)}>
            <option value="">{t("dateFilter.allMonths")}</option>
            {months.map((name, i) => (
              <option key={i} value={i + 1}>{name}</option>
            ))}
          </select>
        </div>
        <div className="form-field">
          <label htmlFor="doc-state-filter">{t("common.status")}</label>
          <select id="doc-state-filter" value={stateFilter} onChange={(e) => setStateFilter(e.target.value)}>
            <option value="">{t("documentCapture.states.all")}</option>
            <option value="pendiente">{t("documentCapture.states.pending")}</option>
            <option value="rechazado">{t("documentCapture.states.rejected")}</option>
            <option value="faltante">{t("documentCapture.states.missing")}</option>
          </select>
        </div>
        <div className="form-field">
          <label htmlFor="doc-year-filter">{t("dateFilter.year")}</label>
          <select id="doc-year-filter" value={yearFilter} onChange={(e) => setYearFilter(e.target.value)}>
            <option value="">{t("dateFilter.allYears")}</option>
            {years.map((y) => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>
        </div>
      </div>

      <ClientValuations clientId={id} />

      {stateFilter && visibleDocTypes.length === 0 && <p className="form-hint">{t("documentCapture.noneInState")}</p>}

      <div className="admin-doc-grid">
        {visibleDocTypes.map((docType) => {
          const docsOfType = filteredDocuments.filter((d) => d.doc_type === docType);
          return (
            <div className="card admin-doc-card" key={docType}>
              <h3>{t(`documentCapture.docTypes.${docType}`)}</h3>

              {docsOfType.length === 0 ? (
                <p className="form-hint">{t("documentCapture.noDocuments")}</p>
              ) : (
                <div className="admin-doc-card__list">
                  {docsOfType.map((doc) => (
                    <div className="admin-doc-card__item" key={doc.id}>
                      {isPdfDoc(doc) ? (
                        <button type="button" className="admin-doc-card__pdf" onClick={() => setPreviewDoc(doc)}>
                          📄 {t("documentCapture.viewPdf")}
                        </button>
                      ) : (
                        <button type="button" className="admin-doc-card__thumb" onClick={() => setPreviewDoc(doc)}>
                          <img src={doc.signed_url} alt={`${t(`documentCapture.docTypes.${doc.doc_type}`, { defaultValue: doc.doc_type })} — ${client?.name || ""}`} />
                        </button>
                      )}
                      <span className="form-hint">
                        {t("documentCapture.capturedAt")} {new Date(doc.captured_at).toLocaleString(i18n.language)}
                      </span>
                      {(documentFreshness(doc) === "stale" || documentFreshness(doc) === "soon") && !docsOfType.some((o) => o !== doc && new Date(o.captured_at) > new Date(doc.captured_at)) && (
                        <span className={`doc-fresh doc-fresh--${documentFreshness(doc)}`} data-testid="doc-fresh">
                          {t(`documentFreshness.${documentFreshness(doc)}`, { days: documentAgeDays(doc) })}
                        </span>
                      )}
                      {doc.source === "client_portal" && (
                        <AdminPortalDocumentReview doc={doc} clientId={id} onChanged={load} />
                      )}
                      {downloadErrorId === doc.id && (
                        <p className="form-error" role="alert">
                          {t("documentCapture.downloadError")} ({downloadErrorDetail})
                        </p>
                      )}
                      <div className="admin-doc-card__item-actions">
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          onClick={() => handleDownload(doc)}
                          disabled={downloadingId === doc.id}
                        >
                          {downloadingId === doc.id ? <span className="spinner" /> : null}
                          {t("documentCapture.downloadPdf")}
                        </button>
                        <button type="button" className="btn btn-danger btn-sm" onClick={() => handleDeleteDoc(doc.id)}>
                          {t("common.delete")}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {uploadErrorType === docType && <p className="form-error" role="alert">{uploadErrorDetail}</p>}

              <div className="admin-doc-card__actions">
                <button type="button" className="btn btn-primary btn-sm" onClick={() => setCapturingType(docType)}>
                  {t("documentCapture.addDocument")}
                </button>
                <label className="btn btn-outline btn-sm">
                  <input
                    type="file"
                    accept="application/pdf"
                    hidden
                    disabled={uploadingType === docType}
                    onChange={(e) => handlePdfUpload(docType, e)}
                  />
                  {uploadingType === docType ? <span className="spinner" /> : null}
                  {uploadingType === docType ? t("documentCapture.uploading") : t("documentCapture.uploadPdf")}
                </label>
              </div>
            </div>
          );
        })}
      </div>

      <TrashPanel
        load={() => db.getTrashedClientDocuments(id)}
        describe={(d) => ({ name: t(`documentCapture.docTypes.${d.doc_type}`, { defaultValue: d.doc_type }), detail: d.captured_at ? new Date(d.captured_at).toLocaleDateString(i18n.language) : "" })}
        onRestore={(docId) => db.restoreClientDocument(docId)}
        onDelete={(docId) => db.deleteTrashedClientDocument(docId)}
        onChanged={load}
        reload={trashTick}
      />

      {capturingType && (
        <DocumentCapture
          docType={capturingType}
          aspectRatio={DOC_TYPE_ASPECT[capturingType]}
          onAccept={handleAccept}
          onCancel={() => setCapturingType(null)}
        />
      )}

      {previewDoc && (
        <DocumentPreviewModal
          doc={previewDoc}
          title={t(`documentCapture.docTypes.${previewDoc.doc_type}`)}
          subtitle={client?.name}
          filePrefix={`${client?.name || "cliente"}_${previewDoc.doc_type}`}
          onClose={() => setPreviewDoc(null)}
        />
      )}

      {expedienteOpen && client && (
        <ExpedienteAvaluoModal client={client} linkedClient={linkedClient} onClose={() => setExpedienteOpen(false)} />
      )}
    </div>
  );
}
