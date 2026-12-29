import { dateLocale } from "../../lib/dateLocale";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { db } from "../../lib/dataStore";
import { daysInTrash, isArchived } from "../../lib/propertyTrash";
import { propertyTypeLabel } from "../../lib/format";
import { confirmDialog, notify } from "../../lib/toast";
import { notifyLoadError } from "../../lib/loadError";
import LoadingState from "../../components/LoadingState";
import "./admin.css";

// 454 y 412: papelera de propiedades (restaurar o eliminar para siempre), propiedades archivadas y la regla que archiva solas las
// vendidas con más de N días. Nada de esto se borra: la papelera y el archivo solo apartan la propiedad del listado y del sitio público.
const MIN_DAYS = 30;
const MAX_DAYS = 3650;

export default function AdminPropertyTrash() {
  const { t } = useTranslation();
  const [trashed, setTrashed] = useState(null);
  const [archived, setArchived] = useState([]);
  const [rule, setRule] = useState(undefined); // undefined = cargando · null = la base aún no tiene la regla
  const [enabled, setEnabled] = useState(false);
  const [days, setDays] = useState("180");
  const [dueCount, setDueCount] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [notes, setNotes] = useState({});
  useEffect(() => {
    Promise.resolve(db.getPropertyTrashNotes()).then((rows) => setNotes(Object.fromEntries(rows.map((n) => [n.property_id, n])))).catch(() => {});
  }, []);

  const load = useCallback(async () => {
    try {
      const [bin, all] = await Promise.all([db.getProperties({ trashed: true }), db.getProperties({})]);
      setTrashed(bin);
      setArchived(all.filter(isArchived));
    } catch (error) {
      notifyLoadError(error);
      setTrashed([]);
    }
  }, []);

  useEffect(() => {
    // El modo demo no tiene corrida diaria: se aplica la regla al abrir esta pantalla.
    db.archiveDueProperties?.().catch(() => {}).finally(load);
    db.getArchiveRule().then((r) => {
      setRule(r);
      if (r) {
        setEnabled(Boolean(r.enabled));
        setDays(String(r.days));
      }
    }).catch(() => setRule(null));
  }, [load]);

  const validDays = Number.isInteger(Number(days)) && Number(days) >= MIN_DAYS && Number(days) <= MAX_DAYS;
  useEffect(() => {
    if (!validDays) return undefined;
    let active = true;
    db.countSoldToArchive(Number(days)).then((n) => active && setDueCount(n)).catch(() => active && setDueCount(null));
    return () => {
      active = false;
    };
  }, [days, validDays]);

  const run = async (id, action) => {
    setBusyId(id);
    try {
      await action();
      await load();
    } catch (error) {
      notify(error.message || t("common.saveError"));
    } finally {
      setBusyId(null);
    }
  };

  const removeForever = async (property) => {
    if (!(await confirmDialog(t("propertyTrash.deleteForeverConfirm", { title: property.title })))) return;
    run(property.id, () => db.deleteProperty(property.id));
  };

  const saveRule = async (event) => {
    event.preventDefault();
    if (!validDays) return;
    try {
      await db.saveArchiveRule({ enabled, days: Number(days) });
      notify(t("propertyTrash.rule.saved"));
    } catch (error) {
      notify(error.message || t("common.saveError"));
    }
  };

  const daysLabel = (property) => {
    const count = daysInTrash(property) ?? 0;
    return count === 0 ? t("propertyTrash.today") : t("propertyTrash.days", { count });
  };

  const table = (rows, kind) => (
    <div className="admin-table-wrap">
      <table className="admin-table">
        <thead>
          <tr>
            <th>{t("detail.code")}</th>
            <th>{t("common.title")}</th>
            <th>{t("properties.type")}</th>
            <th>{kind === "trash" ? t("propertyTrash.deletedAgo") : t("propertyTrash.archivedOn")}</th>
            <th>{t("common.actions")}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((property) => (
            <tr key={property.id} className="admin-row">
              <td className="cell-code">{property.code || "—"}</td>
              <td className="cell-title">
                {property.title}
                {kind === "trash" && notes[property.id] && (
                  <span className="form-hint d-block m-0">{[notes[property.id].reason, notes[property.id].actor].filter(Boolean).join(" · ")}</span>
                )}
              </td>
              <td>{propertyTypeLabel(t, property.type)}</td>
              <td>
                {kind === "trash" ? daysLabel(property) : new Date(property.archived_at).toLocaleDateString(dateLocale())}
              </td>
              <td className="admin-table__actions cell-actions">
                <button type="button" className="btn btn-primary btn-sm" disabled={busyId === property.id} onClick={() => run(property.id, () => db.restoreProperty(property.id))}>
                  {t("propertyTrash.restore")}
                </button>
                {kind === "trash" && (
                  <button type="button" className="btn btn-danger btn-sm" disabled={busyId === property.id} onClick={() => removeForever(property)}>
                    {t("propertyTrash.deleteForever")}
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  return (
    <div>
      <div className="admin-header">
        <h1>{t("propertyTrash.title")}</h1>
      </div>

      <section aria-labelledby="trash-heading">
        <h2 id="trash-heading">{t("propertyTrash.trashHeading")}</h2>
        <p className="form-hint">{t("propertyTrash.trashHint")}</p>
        {trashed === null ? <LoadingState variant="rows" /> : trashed.length === 0 ? <p data-testid="trash-empty">{t("propertyTrash.trashEmpty")}</p> : table(trashed, "trash")}
      </section>

      <section aria-labelledby="archive-heading">
        <h2 id="archive-heading">{t("propertyTrash.archiveHeading")}</h2>
        <p className="form-hint">{t("propertyTrash.archiveHint")}</p>
        {archived.length === 0 ? <p data-testid="archive-empty">{t("propertyTrash.archiveEmpty")}</p> : table(archived, "archive")}
      </section>

      {rule !== undefined && (
        <section aria-labelledby="rule-heading">
          <h2 id="rule-heading">{t("propertyTrash.rule.heading")}</h2>
          {rule === null ? (
            <p className="form-hint">{t("propertyTrash.rule.unavailable")}</p>
          ) : (
            <form onSubmit={saveRule} className="form-field">
              <p className="form-hint">{t("propertyTrash.rule.hint")}</p>
              <label htmlFor="archive-enabled">
                <input id="archive-enabled" type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} /> {t("propertyTrash.rule.enable")}
              </label>
              <div className="form-field">
                <label htmlFor="archive-days">{t("propertyTrash.rule.days")}</label>
                <input id="archive-days" type="number" min={MIN_DAYS} max={MAX_DAYS} step="1" value={days} onChange={(e) => setDays(e.target.value)} aria-invalid={!validDays} />
                {!validDays && <span className="form-error" role="alert">{t("propertyTrash.rule.invalidDays", { min: MIN_DAYS, max: MAX_DAYS })}</span>}
                {validDays && dueCount != null && <span className="form-hint" data-testid="archive-due">{t("propertyTrash.rule.due", { count: dueCount })}</span>}
              </div>
              <button type="submit" className="btn btn-primary btn-sm" disabled={!validDays}>{t("common.save")}</button>
            </form>
          )}
        </section>
      )}
    </div>
  );
}
