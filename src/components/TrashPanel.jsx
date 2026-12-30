import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { confirmDialog, notify } from "../lib/toast";

// Papelera de un apartado (clientes, documentos, mensajes): lo borrado se puede restaurar o borrar para siempre. Plegada y al
// final de la pantalla; no aparece si no hay nada. `reload` cambia cuando quien la usa acaba de mandar algo aquí.
//   load()      → Promise de filas
//   describe(r) → { name, detail }
export default function TrashPanel({ load, describe, onRestore, onDelete, reload = 0, onChanged }) {
  const { t, i18n } = useTranslation();
  const [rows, setRows] = useState([]);
  const [failed, setFailed] = useState(false);
  const [busyId, setBusyId] = useState(null);

  const refresh = useCallback(
    () =>
      load()
        .then((data) => {
          setRows(data);
          setFailed(false);
        })
        .catch(() => setFailed(true)),
    // `load` cambia en cada dibujado de quien lo usa: se vuelve a pedir solo cuando cambia `reload`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );
  useEffect(() => {
    refresh();
  }, [refresh, reload]);

  const act = async (row, action) => {
    setBusyId(row.id);
    try {
      await action(row.id);
      await refresh();
      onChanged?.();
    } catch (err) {
      console.error(err);
      notify(t("trash.actionError"));
    } finally {
      setBusyId(null);
    }
  };

  const removeForever = async (row) => {
    if (!(await confirmDialog(t("trash.deleteForeverConfirm", { name: describe(row).name })))) return;
    act(row, onDelete);
  };

  if (failed) {
    return (
      <p className="form-error mt-5" role="alert">
        {t("trash.loadError")}{" "}
        <button type="button" className="btn btn-outline btn-sm" onClick={refresh}>
          {t("loadError.retry")}
        </button>
      </p>
    );
  }
  if (rows.length === 0) return null;

  return (
    <details className="card mt-5" data-testid="trash-panel">
      <summary>{t("trash.title", { count: rows.length })}</summary>
      <p className="form-hint">{t("trash.hint")}</p>
      <ul className="blocked-list">
        {rows.map((row) => {
          const { name, detail } = describe(row);
          return (
            <li key={row.id}>
              <span>
                <strong>{name}</strong>{" "}
                <span className="form-hint">{[detail, t("trash.deletedOn", { date: new Date(row.deleted_at).toLocaleDateString(i18n.language) })].filter(Boolean).join(" · ")}</span>
              </span>
              <span>
                <button type="button" className="btn btn-outline btn-sm" disabled={busyId === row.id} onClick={() => act(row, onRestore)}>
                  {t("trash.restore")}
                </button>{" "}
                <button type="button" className="btn btn-danger btn-sm" disabled={busyId === row.id} onClick={() => removeForever(row)}>
                  {t("trash.deleteForever")}
                </button>
              </span>
            </li>
          );
        })}
      </ul>
    </details>
  );
}
