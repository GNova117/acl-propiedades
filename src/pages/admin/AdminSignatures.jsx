import FilterSelect from "../../components/FilterSelect";
import { dateLocale } from "../../lib/dateLocale";
import RowMore from "../../components/RowMore";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { db } from "../../lib/dataStore";
import { useAuth } from "../../context/useAuth.js";
import SigningCredentials from "../../components/SigningCredentials";
import { SIGNING_MAX_PDF_BYTES, effectiveStatus, fileToBase64, imageFileToFingerprintPng, signingAgeDays, signingLink, signingNeedsReminder, signingProgress, signingReminderAgeDays, signingReminderFields, signingReminderText } from "../../lib/signing";
import { whatsappDigits } from "../../lib/format";
import { buildSignedPdf, downloadSignedPdf } from "../../lib/signedPdf";
import "./admin.css";
import LoadingState from "../../components/LoadingState";
import { confirmDialog, notify } from "../../lib/toast";
import FileDrop from "../../components/FileDrop";

const STATUS_CLASS = { pendiente: "badge-reserved", firmado: "badge-available", cancelado: "badge-sold", expirado: "badge-sold", bloqueado: "badge-sold" };

// Firmas de contratos: el personal sube un PDF (o lo manda desde el generador de
// documentos), le da al cliente un enlace privado y un código, y aquí ve quién ya
// firmó, agrega la huella capturada con el lector y descarga el PDF firmado.
export default function AdminSignatures() {
  const { t } = useTranslation();
  const { session } = useAuth();
  const [requests, setRequests] = useState([]);
  const [clients, setClients] = useState([]);
  const [properties, setProperties] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ clientId: "", signerName: "", title: "", propertyId: "", days: "7" });
  const [file, setFile] = useState(null);
  const [formError, setFormError] = useState("");
  const [creating, setCreating] = useState(false);
  const [credentials, setCredentials] = useState(null); // { request, phone }
  const [moreCredentials, setMoreCredentials] = useState([]); // 1099: los de los demás firmantes, de uno en uno
  const [otherSigners, setOtherSigners] = useState("");
  const [busyId, setBusyId] = useState(null);
  const [fingerprintFor, setFingerprintFor] = useState(null); // solicitud a la que se le agrega la huella
  const [fingerprintPreview, setFingerprintPreview] = useState("");
  const fileInput = useRef(null);

  const load = () => {
    setLoading(true);
    Promise.all([db.getSigningRequests(), db.getClients().catch(() => []), db.getProperties({}).catch(() => [])])
      .then(([reqs, cls, props]) => {
        setRequests(reqs);
        setClients(cls);
        setProperties(props);
        setError("");
      })
      .catch((err) => setError(err.message || t("signing.admin.loadError")))
      .finally(() => setLoading(false));
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- a propósito: el efecto no debe repetirse por esto
  useEffect(load, []);

  const clientById = useMemo(() => Object.fromEntries(clients.map((c) => [c.id, c])), [clients]);
  const plain = (v) => String(v || "").normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
  const visible = requests.filter(
    (r) =>
      (!statusFilter || effectiveStatus(r) === statusFilter) &&
      plain(`${r.title} ${r.signer_name} ${clientById[r.client_id]?.name || ""}`).includes(plain(search.trim()))
  );
  const groupText = (groupId) => {
    const group = requests.filter((r) => r.group_id === groupId);
    const missing = group.filter((r) => r.status !== "firmado").map((r) => r.signer_name);
    return missing.length === 0
      ? t("signing.admin.groupDone", { total: group.length })
      : t("signing.admin.groupMissing", { done: group.length - missing.length, total: group.length, names: missing.join(", ") });
  };
  const setField = (key) => (e) => setForm((prev) => ({ ...prev, [key]: e.target.value }));

  const chooseClient = (e) => {
    const id = e.target.value;
    setForm((prev) => ({ ...prev, clientId: id, signerName: clientById[id]?.name || prev.signerName }));
  };

  const chooseFile = (e) => {
    const picked = e.target.files?.[0] || null;
    setFile(picked);
    if (picked && !form.title.trim()) setForm((prev) => ({ ...prev, title: picked.name.replace(/\.pdf$/i, "") }));
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    setFormError("");
    const missing = [
      !form.clientId && t("signing.admin.client"),
      !form.signerName.trim() && t("signing.admin.signerName"),
      !form.title.trim() && t("signing.admin.docTitle"),
      !file && t("signing.admin.pdf"),
    ].filter(Boolean);
    if (missing.length > 0) {
      setFormError(t("signing.admin.missing", { fields: missing.join(", ") }));
      return;
    }
    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
      setFormError(t("signing.admin.onlyPdf"));
      return;
    }
    if (file.size > SIGNING_MAX_PDF_BYTES) {
      setFormError(t("signing.admin.tooBig", { mb: SIGNING_MAX_PDF_BYTES / 1048576 }));
      return;
    }
    setCreating(true);
    try {
      // 1099: cada firmante recibe su enlace y su código; quedan agrupados para ver quién falta.
      const signers = [form.signerName, ...otherSigners.split("\n")].map((name) => name.trim()).filter(Boolean);
      const documentB64 = await fileToBase64(file);
      const groupId = signers.length > 1 ? crypto.randomUUID() : null;
      const all = [];
      for (const signerName of signers) {
        const created = await db.createSigningRequest({
          clientId: form.clientId,
          propertyId: form.propertyId || null,
          title: form.title.trim(),
          signerName,
          documentB64,
          expiresDays: Number(form.days) || 7,
        });
        // Sin la columna (SQL 0177) quedan como solicitudes sueltas.
        if (groupId) await db.updateSigningRequest(created.id, { group_id: groupId }).catch(() => {});
        all.push({ request: { ...created, title: form.title.trim(), signer_name: signerName }, phone: all.length === 0 ? clientById[form.clientId]?.phone : undefined });
      }
      setCredentials(all[0]);
      setMoreCredentials(all.slice(1));
      setOtherSigners("");
      setShowForm(false);
      setForm({ clientId: "", signerName: "", title: "", propertyId: "", days: "7" });
      setFile(null);
      if (fileInput.current) fileInput.current.value = "";
      load();
    } catch (err) {
      setFormError(err.message || t("signing.admin.createError"));
    } finally {
      setCreating(false);
    }
  };

  const run = async (id, action, fallback) => {
    setBusyId(id);
    try {
      await action();
    } catch (err) {
      notify(err.message || fallback);
    } finally {
      setBusyId(null);
    }
  };

  const regenerate = (r) =>
    run(r.id, async () => {
      const { code } = await db.regenerateSigningCode(r.id);
      setCredentials({ request: { token: r.token, code, title: r.title, signer_name: r.signer_name }, phone: clientById[r.client_id]?.phone });
      load();
    }, t("signing.admin.actionError"));

  const extend = (r) =>
    run(r.id, async () => {
      await db.updateSigningRequest(r.id, { expires_at: new Date(Date.now() + 7 * 86400000).toISOString(), status: "pendiente" });
      load();
    }, t("signing.admin.actionError"));

  const cancel = async (r) => {
    if (!await confirmDialog(t("signing.admin.confirmCancel"))) return;
    return run(r.id, async () => {
      await db.updateSigningRequest(r.id, { status: "cancelado" });
      load();
    }, t("signing.admin.actionError"));
  };

  const remove = async (r) => {
    if (!await confirmDialog(t("signing.admin.confirmDelete"))) return;
    return run(r.id, async () => {
      await db.deleteSigningRequest(r.id);
      load();
    }, t("signing.admin.actionError"));
  };

  // Recordatorio por WhatsApp al cliente (solo el enlace, nunca el código). Se anota
  // cuándo y cuántas veces para no insistirle a ciegas (439); si la base aún no tiene
  // esas columnas (migración 0143) el recordatorio sale igual y simplemente no se anota.
  const remind = (r) => {
    let digits = whatsappDigits(clientById[r.client_id]?.phone);
    if (digits.length === 10) digits = `52${digits}`;
    // Sin teléfono completo no se abre WhatsApp ni se anota como enviado.
    if (digits.length < 12) return notify(t("signing.admin.noPhone"));
    window.open(`https://wa.me/${digits}?text=${encodeURIComponent(signingReminderText(r))}`, "_blank", "noopener,noreferrer");
    const fields = signingReminderFields(r);
    setRequests((prev) => prev.map((x) => (x.id === r.id ? { ...x, ...fields } : x)));
    db.updateSigningRequest(r.id, fields).catch(() => {});
  };

  const download = (r) =>
    run(r.id, async () => {
      const full = await db.getSigningRequestFull(r.id);
      await downloadSignedPdf(full);
    }, t("signing.admin.actionError"));

  const saveToFile = (r) =>
    run(r.id, async () => {
      const full = await db.getSigningRequestFull(r.id);
      const bytes = await buildSignedPdf(full);
      const blob = new Blob([bytes], { type: "application/pdf" });
      await db.addClientDocument({ client_id: r.client_id, doc_type: "contrato", blob, quality_metrics: {} });
      await db.updateSigningRequest(r.id, { sealed_at: new Date().toISOString() });
      load();
      notify(t("signing.admin.savedToFile"));
    }, t("signing.admin.actionError"));

  // ── Huella ──
  const startFingerprint = (r) => {
    setFingerprintFor(r);
    setFingerprintPreview("");
  };

  const loadFingerprintImage = async (imageFile) => {
    try {
      setFingerprintPreview(await imageFileToFingerprintPng(imageFile));
    } catch {
      notify(t("signing.admin.badImage"));
    }
  };

  // Ctrl+V con la imagen copiada desde el programa del lector.
  useEffect(() => {
    if (!fingerprintFor) return undefined;
    const onPaste = (e) => {
      const item = Array.from(e.clipboardData?.items || []).find((i) => i.type.startsWith("image/"));
      if (item) loadFingerprintImage(item.getAsFile());
    };
    document.addEventListener("paste", onPaste);
    return () => document.removeEventListener("paste", onPaste);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fingerprintFor]);

  const saveFingerprint = () =>
    run(fingerprintFor.id, async () => {
      const email = session?.user?.email || "demo";
      await db.updateSigningRequest(fingerprintFor.id, {
        fingerprint_b64: fingerprintPreview,
        fingerprint_by: email,
        fingerprint_at: new Date().toISOString(),
      });
      setFingerprintFor(null);
      setFingerprintPreview("");
      load();
    }, t("signing.admin.actionError"));

  const fmt = (iso) => (iso ? new Date(iso).toLocaleString(dateLocale(), { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—");

  return (
    <div>
      <div className="admin-header">
        <div>
          <h1>{t("signing.admin.title")}</h1>
          <p className="form-hint">{t("signing.admin.subtitle")}</p>
        </div>
        <div className="admin-header__actions">
          <button type="button" className="btn btn-primary" onClick={() => setShowForm((v) => !v)}>
            {t("signing.admin.new")}
          </button>
        </div>
      </div>

      <p className="form-hint">
        {t("signing.admin.legalNote")}
      </p>

      {credentials && <SigningCredentials request={credentials.request} phone={credentials.phone} key={credentials.request.token} onClose={() => { setCredentials(moreCredentials[0] || null); setMoreCredentials((list) => list.slice(1)); }} />}

      {showForm && (
        <form className="card admin-form mb-6" onSubmit={handleCreate} noValidate>
          <div className="form-row">
            <div className="form-field">
              <label htmlFor="sg-client">{t("signing.admin.client")} *</label>
              <FilterSelect id="sg-client" value={form.clientId} onChange={chooseClient}>
                <option value="">{t("signing.admin.choose")}</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </FilterSelect>
            </div>
            <div className="form-field">
              <label htmlFor="sg-signer">{t("signing.admin.signerName")} *</label>
              <input id="sg-signer" value={form.signerName} onChange={setField("signerName")} />
            </div>
            <div className="form-field">
              <label htmlFor="sg-others">{t("signing.admin.otherSigners")}</label>
              <textarea id="sg-others" rows={2} value={otherSigners} onChange={(e) => setOtherSigners(e.target.value)} />
              <span className="form-hint">{t("signing.admin.otherSignersHint")}</span>
            </div>
          </div>
          <div className="form-field">
            <label htmlFor="sg-title">{t("signing.admin.docTitle")} *</label>
            <input id="sg-title" value={form.title} onChange={setField("title")} placeholder={t("signing.admin.docTitlePlaceholder")} />
          </div>
          <div className="form-field">
            <label htmlFor="sg-file">{t("signing.admin.pdf")} *</label>
            <FileDrop><input id="sg-file" ref={fileInput} type="file" accept="application/pdf,.pdf" onChange={chooseFile} /></FileDrop>
            <span className="form-hint">{t("signing.admin.pdfHint", { mb: SIGNING_MAX_PDF_BYTES / 1048576 })}</span>
          </div>
          <div className="form-row">
            <div className="form-field">
              <label htmlFor="sg-property">{t("signing.admin.property")}</label>
              <FilterSelect id="sg-property" value={form.propertyId} onChange={setField("propertyId")}>
                <option value="">{t("signing.admin.none")}</option>
                {properties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {[p.code, p.title].filter(Boolean).join(" · ")}
                  </option>
                ))}
              </FilterSelect>
            </div>
            <div className="form-field">
              <label htmlFor="sg-days">{t("signing.admin.validity")}</label>
              <input id="sg-days" type="number" min="1" max="60" value={form.days} onChange={setField("days")} />
            </div>
          </div>
          {formError && <span className="form-error">{formError}</span>}
          <div className="admin-form__actions">
            <button type="submit" className="btn btn-primary" disabled={creating}>
              {creating ? <span className="spinner" /> : null}
              {t("signing.admin.create")}
            </button>
            <button type="button" className="btn btn-outline" onClick={() => setShowForm(false)}>
              {t("common.cancel")}
            </button>
          </div>
        </form>
      )}

      {fingerprintFor && (
        <div className="card" style={{ padding: "1.25rem", marginBottom: "1.5rem" }}>
          <h3 className="mt-0">{t("signing.admin.fingerprintTitle", { title: fingerprintFor.title })}</h3>
          <p className="form-hint">{t("signing.admin.fingerprintHint")}</p>
          <div style={{ display: "flex", gap: "1rem", flexWrap: "wrap", alignItems: "center" }}>
            <FileDrop><input type="file" accept="image/*" onChange={(e) => e.target.files?.[0] && loadFingerprintImage(e.target.files[0])} /></FileDrop>
            {fingerprintPreview && (
              <img src={`data:image/png;base64,${fingerprintPreview}`} alt={t("signing.admin.fingerprintPreview")} style={{ height: 96, background: "#fff", border: "1px solid var(--color-border)", borderRadius: 6 }} />
            )}
          </div>
          <div style={{ display: "flex", gap: "0.5rem", marginTop: "1rem" }}>
            <button type="button" className="btn btn-primary btn-sm" disabled={!fingerprintPreview || busyId === fingerprintFor.id} onClick={saveFingerprint}>
              {t("signing.admin.fingerprintSave")}
            </button>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => setFingerprintFor(null)}>
              {t("common.cancel")}
            </button>
          </div>
          <p className="form-hint mb-0 mt-3">
            {t("signing.admin.fingerprintNote")}
          </p>
        </div>
      )}

      {error && <p className="form-error" role="alert">{error}</p>}

      <div className="agenda-filters">
        <div className="form-field">
          <label htmlFor="sg-search">{t("common.search")}</label>
          <input id="sg-search" type="search" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <div className="form-field">
          <label htmlFor="sg-status">{t("common.status")}</label>
          <select id="sg-status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">{t("signing.admin.allStatuses")}</option>
            {["pendiente", "firmado", "expirado", "cancelado", "bloqueado"].map((key) => (
              <option key={key} value={key}>
                {t(`signing.status.${key}`)}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="card admin-table-wrapper">
        <table className="admin-table">
          <thead>
            <tr>
              <th>{t("signing.admin.colDocument")}</th>
              <th>{t("signing.admin.colClient")}</th>
              <th>{t("common.status")}</th>
              <th>{t("signing.admin.colDates")}</th>
              <th>{t("common.actions")}</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={5}><LoadingState variant="rows" /></td>
              </tr>
            ) : visible.length === 0 ? (
              <tr>
                <td colSpan={5}>{t(requests.length === 0 ? "signing.admin.empty" : "signing.admin.noMatches")}</td>
              </tr>
            ) : (
              visible.map((r) => {
                const status = effectiveStatus(r);
                const progress = signingProgress(r);
                return (
                  <tr key={r.id}>
                    <td style={{ whiteSpace: "normal", maxWidth: 260 }}>
                      <strong>{r.title}</strong>
                      <span className="form-hint d-block m-0">
                        {r.signer_name}
                      </span>
                      {r.group_id && <span className="form-hint d-block m-0">{groupText(r.group_id)}</span>}
                    </td>
                    <td>{clientById[r.client_id]?.name || "—"}</td>
                    <td>
                      <span className={`badge ${STATUS_CLASS[status] || ""}`}>{t(`signing.status.${status}`)}</span>
                      {status === "pendiente" && signingAgeDays(r) >= 3 && (
                        <span className="form-error" style={{ display: "block", margin: 0, fontSize: "0.78rem" }}>
                          {t("signing.admin.waiting", { count: signingAgeDays(r) })}
                        </span>
                      )}
                      {progress && (
                        <span className={`signing-progress signing-progress--${progress}`} data-testid={`signing-progress-${progress}`}>
                          {t(`signing.progress.${progress}`)}
                        </span>
                      )}
                      {status === "pendiente" && r.last_reminder_at && (
                        <span className="form-hint d-block m-0" data-testid="signing-reminded">
                          {t("signing.admin.reminded", { count: r.reminder_count || 1, when: t(`signing.admin.remindedAgo`, { count: signingReminderAgeDays(r) ?? 0 }) })}
                        </span>
                      )}
                      {r.fingerprint_at && <span className="form-hint d-block m-0">{t("signing.admin.withFingerprint")}</span>}
                    </td>
                    <td className="form-hint ws-normal">
                      {status === "firmado" ? (
                        <>
                          {t("signing.admin.signedAt")}: {fmt(r.signed_at)}
                          {r.signer_ip ? <span className="d-block">IP {r.signer_ip}</span> : null}
                        </>
                      ) : (
                        <>
                          {t("signing.admin.createdAt")}: {fmt(r.created_at)}
                          <span className="d-block">
                            {t("signing.admin.expiresAt")}: {fmt(r.expires_at)}
                          </span>
                        </>
                      )}
                    </td>
                    <td className="admin-table__actions">
                      {status === "firmado" && (
                        <>
                          <button type="button" className="btn btn-primary btn-sm" onClick={() => download(r)} disabled={busyId === r.id}>
                            {t("signing.admin.downloadSigned")}
                          </button>
                        </>
                      )}
                      {(status === "pendiente" || status === "bloqueado" || status === "expirado") && (
                        <>
                          {status !== "expirado" && (
                            <button type="button" className="btn btn-outline btn-sm" onClick={() => navigator.clipboard?.writeText(signingLink(r.token))}>
                              {t("signing.credentials.copyLink")}
                            </button>
                          )}
                          {status === "pendiente" && (
                            <button type="button" className={`btn btn-sm ${signingNeedsReminder(r) ? "btn-primary" : "btn-outline"}`} onClick={() => remind(r)}>
                              {t("signing.admin.remind")}
                            </button>
                          )}
                        </>
                      )}
                      {/* 337: lo de menor uso y lo destructivo, tras «Más». */}
                      <RowMore>
                        {status === "firmado" && (
                          <>
                            <button type="button" className="btn btn-outline btn-sm" onClick={() => startFingerprint(r)}>
                              {r.fingerprint_at ? t("signing.admin.replaceFingerprint") : t("signing.admin.addFingerprint")}
                            </button>
                            {r.client_id && (
                              <button type="button" className="btn btn-outline btn-sm" onClick={() => saveToFile(r)} disabled={busyId === r.id}>
                                {r.sealed_at ? t("signing.admin.savedAgain") : t("signing.admin.saveToFile")}
                              </button>
                            )}
                          </>
                        )}
                        {(status === "pendiente" || status === "bloqueado" || status === "expirado") && (
                          <>
                            {status === "expirado" && (
                              <button type="button" className="btn btn-outline btn-sm" disabled={busyId === r.id} onClick={() => extend(r)}>
                                {t("signing.admin.extend")}
                              </button>
                            )}
                            <button type="button" className="btn btn-outline btn-sm" onClick={() => regenerate(r)} disabled={busyId === r.id}>
                              {t("signing.admin.newCode")}
                            </button>
                            <button type="button" className="btn btn-outline btn-sm" onClick={() => cancel(r)} disabled={busyId === r.id}>
                              {t("signing.admin.cancel")}
                            </button>
                          </>
                        )}
                        <button type="button" className="btn btn-danger btn-sm" onClick={() => remove(r)} disabled={busyId === r.id}>
                          {t("common.delete")}
                        </button>
                      </RowMore>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

