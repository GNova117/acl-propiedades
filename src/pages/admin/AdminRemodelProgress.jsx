import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { db } from "../../lib/dataStore";
import "./admin.css";
import LoadingState from "../../components/LoadingState";
import { confirmDialog, notify } from "../../lib/toast";
import { notifyLoadError, tryAction } from "../../lib/loadError";
import { REMODEL_STAGES } from "../../lib/remodel";
import RemodelShareLinks from "../../components/RemodelShareLinks";

const ENTRY_TYPES = [
  { key: "avance", labelKey: "remodelProgress.avanceTab" },
  { key: "recibo", labelKey: "remodelProgress.reciboTab" },
];

export default function AdminRemodelProgress() {
  const { id } = useParams();
  const { t, i18n } = useTranslation();
  const [project, setProject] = useState(null);
  const [clientPhone, setClientPhone] = useState("");
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [addingType, setAddingType] = useState(null);
  // 1065: se pueden elegir varias fotos de una vez; comparten la etapa y la nota.
  const [pending, setPending] = useState([]);
  const [pendingStage, setPendingStage] = useState("");
  const [pendingNote, setPendingNote] = useState("");
  const [saving, setSaving] = useState(false);

  const load = () => {
    setLoading(true);
    Promise.all([db.getRemodelProjectById(id), db.getRemodelProgress(id)]).then(([projectData, entryData]) => {
      setProject(projectData);
      setEntries(entryData);
      setLoading(false);
      // El teléfono del cliente (si el proyecto lo tiene) arma el botón de WhatsApp del enlace de avance.
      if (projectData?.client_id) Promise.resolve(db.getClientById(projectData.client_id)).then((c) => setClientPhone(c?.phone || "")).catch(() => {});
    }).catch((err) => { notifyLoadError(err); setLoading(false); });
  };

  useEffect(load, [id]);

  const resetPending = () => {
    pending.forEach((p) => URL.revokeObjectURL(p.preview));
    setAddingType(null);
    setPending([]);
    setPendingStage("");
    setPendingNote("");
  };

  const handleFileSelect = (type) => (e) => {
    const files = [...(e.target.files || [])];
    e.target.value = "";
    if (!files.length) return;
    pending.forEach((p) => URL.revokeObjectURL(p.preview));
    setAddingType(type);
    setPending(files.map((file) => ({ file, preview: URL.createObjectURL(file) })));
    setPendingNote("");
  };

  const handleConfirmAdd = async () => {
    if (!pending.length || !addingType) return;
    setSaving(true);
    let done = 0;
    try {
      for (const { file } of pending) {
        await db.addRemodelProgress({ remodel_project_id: id, entry_type: addingType, blob: file, note: pendingNote.trim(), stage: addingType === "avance" ? pendingStage : "" });
        done += 1;
      }
      resetPending();
      load();
    } catch (err) {
      notify(err.message || t("common.saveError"));
      // Las que sí se subieron no se vuelven a mandar al reintentar.
      if (done) {
        setPending(pending.slice(done));
        db.getRemodelProgress(id).then(setEntries).catch(() => {});
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (entryId) => {
    if (!await confirmDialog(t("common.confirmDelete"))) return;
    await tryAction(() => db.deleteRemodelProgress(entryId));
    load();
  };

  if (loading) return <LoadingState />;

  return (
    <div>
      <div className="admin-header">
        <div>
          <h1>{t("remodelProgress.title")}</h1>
          <p className="form-hint">{project?.name}</p>
        </div>
        <Link to="/admin/remodelaciones" className="btn btn-outline">
          {t("common.close")}
        </Link>
      </div>

      <RemodelShareLinks projectId={id} projectName={project?.name} entries={entries} clientPhone={clientPhone} />

      <div className="admin-doc-grid">
        {ENTRY_TYPES.map(({ key, labelKey }) => {
          const entriesOfType = entries.filter((e) => e.entry_type === key);
          return (
            <div className="card admin-doc-card" key={key}>
              <h3>{t(labelKey)}</h3>

              {entriesOfType.length === 0 ? (
                <p className="form-hint">{t("remodelProgress.noEntries")}</p>
              ) : (
                <div className="admin-doc-card__list">
                  {entriesOfType.map((entry) => (
                    <div className="admin-doc-card__item" key={entry.id}>
                      <img src={entry.signed_url} alt="" />
                      {entry.stage && <span className="badge badge-reserved">{t(`remodelProgress.stages.${entry.stage}`)}</span>}
                      {entry.note && <p className="m-0">{entry.note}</p>}
                      <span className="form-hint">
                        {t("remodelProgress.addedAt")} {new Date(entry.created_at).toLocaleString(i18n.language)}
                      </span>
                      <button type="button" className="btn btn-danger btn-sm" onClick={() => handleDelete(entry.id)}>
                        {t("common.delete")}
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {addingType === key && pending.length > 0 ? (
                <div className="admin-doc-card__item">
                  {pending.map((p) => <img key={p.preview} src={p.preview} alt="" />)}
                  {key === "avance" && (
                    <select aria-label={t("remodelProgress.stage")} value={pendingStage} onChange={(e) => setPendingStage(e.target.value)}>
                      <option value="">{t("remodelProgress.stageNone")}</option>
                      {REMODEL_STAGES.map((s) => <option key={s} value={s}>{t(`remodelProgress.stages.${s}`)}</option>)}
                    </select>
                  )}
                  <textarea
                    rows={2}
                    placeholder={t("remodelProgress.notePlaceholder")}
                    value={pendingNote}
                    onChange={(e) => setPendingNote(e.target.value)}
                  />
                  <div className="admin-table__actions">
                    <button type="button" className="btn btn-primary btn-sm" onClick={handleConfirmAdd} disabled={saving}>
                      {saving ? <span className="spinner" /> : null}
                      {t("remodelProgress.confirmAdd")}
                    </button>
                    <button type="button" className="btn btn-outline btn-sm" onClick={resetPending} disabled={saving}>
                      {t("remodelProgress.cancelAdd")}
                    </button>
                  </div>
                </div>
              ) : (
                <label className="btn btn-primary btn-sm" style={{ cursor: "pointer" }}>
                  <input type="file" accept="image/*" multiple onChange={handleFileSelect(key)} hidden />
                  {t("remodelProgress.addPhoto")}
                </label>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
