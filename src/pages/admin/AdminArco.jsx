import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { db } from "../../lib/dataStore";
import { confirmDialog, notify } from "../../lib/toast";
import LoadingState from "../../components/LoadingState";
import "./admin.css";

// Derechos ARCO (Acceso, Rectificación, Cancelación, Oposición): atender a quien pide ver o borrar sus datos. La persona se busca
// por teléfono o correo completo (nunca por nombre). Todo vive en la base (migración 0127); aquí solo se pide y se muestra.
// Rectificación y Oposición se atienden con las pantallas de siempre (editar el registro / quitar la alerta).
const SOURCES = ["contact_messages", "prospectos", "property_alerts", "agenda_citas", "property_visits", "property_holds", "development_holds", "clients"];

// Un renglón corto para reconocer cada registro sin mostrar todo el expediente.
function rowLabel(table, row) {
  const parts = [row.name || row.contact_name || row.prospect_name || row.buyer_name, row.phone || row.contact_phone || row.prospect_phone || row.buyer_phone, row.email || row.contact_email, row.titulo];
  return parts.filter(Boolean).join(" · ") || row.id;
}

export default function AdminArco() {
  const { t, i18n } = useTranslation();
  const [query, setQuery] = useState("");
  const [searched, setSearched] = useState("");
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(null);
  const [requests, setRequests] = useState(null);
  const [requestsError, setRequestsError] = useState(false);

  const loadRequests = () =>
    db
      .getArcoRequests()
      .then((rows) => {
        setRequests(rows);
        setRequestsError(false);
      })
      .catch(() => setRequestsError(true));
  useEffect(() => {
    loadRequests();
  }, []);

  const search = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    setDone(null);
    setResult(null);
    try {
      const q = query.trim();
      setResult(await db.arcoSearch(q));
      setSearched(q);
    } catch (err) {
      setError(err.message || t("arco.error"));
    } finally {
      setBusy(false);
    }
  };

  const total = result ? SOURCES.reduce((n, s) => n + (result[s]?.filas?.length || 0), 0) : 0;
  const erasable = result ? SOURCES.reduce((n, s) => n + (result[s]?.accion === "retain" ? 0 : result[s]?.filas?.length || 0), 0) : 0;

  const download = async () => {
    setBusy(true);
    try {
      // Al descargar sí se deja constancia de la solicitud de acceso.
      const data = await db.arcoSearch(searched, { record: true });
      const blob = new Blob([JSON.stringify({ solicitud: "Acceso (ARCO)", generado: new Date().toISOString(), datos: data }, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `ARCO_acceso_${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      loadRequests();
    } catch (err) {
      notify(err.message || t("arco.error"));
    } finally {
      setBusy(false);
    }
  };

  // La misma información en un PDF que la persona sí puede leer.
  const downloadReadable = async () => {
    setBusy(true);
    try {
      const data = await db.arcoSearch(searched, { record: true });
      const paragraphs = [];
      for (const source of SOURCES) {
        const rows = data[source]?.filas || [];
        if (rows.length === 0) continue;
        paragraphs.push(t(`arco.sources.${source}`).toUpperCase());
        for (const row of rows) {
          paragraphs.push(
            Object.entries(row)
              .filter(([key, value]) => value !== null && value !== "" && key !== "id" && !key.endsWith("_id"))
              .map(([key, value]) => `${key.replace(/_/g, " ")}: ${typeof value === "object" ? JSON.stringify(value) : value}`)
              .join(". ")
          );
        }
      }
      const { downloadContractPdf } = await import("../../lib/contractPdf");
      await downloadContractPdf({
        title: t("arco.pdfTitle"),
        placeDate: new Date().toLocaleDateString("es-MX", { dateStyle: "long" }),
        paragraphs: paragraphs.length ? paragraphs : [t("arco.none")],
        fileName: "ARCO_acceso",
      });
      loadRequests();
    } catch (err) {
      notify(err.message || t("arco.error"));
    } finally {
      setBusy(false);
    }
  };

  // 1169: se anota lo que pide (rectificación u oposición) con su fecha límite.
  const register = async (kind) => {
    setBusy(true);
    try {
      await db.arcoRegister(searched, kind);
      await loadRequests();
    } catch (err) {
      notify(err.message || t("arco.error"));
    } finally {
      setBusy(false);
    }
  };

  const resolve = async (id) => {
    try {
      await db.arcoResolve(id);
      await loadRequests();
    } catch (err) {
      notify(err.message || t("arco.error"));
    }
  };

  const erase = async () => {
    if (!(await confirmDialog(t("arco.confirm", { count: erasable })))) return;
    setBusy(true);
    try {
      setDone(await db.arcoCancel(searched));
      setResult(null);
      loadRequests();
    } catch (err) {
      notify(err.message || t("arco.error"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <div className="admin-header">
        <div>
          <h1>{t("arco.title")}</h1>
          <p className="form-hint">{t("arco.subtitle")}</p>
        </div>
      </div>

      <form className="card admin-card-pad" onSubmit={search} style={{ marginBottom: "1.25rem" }}>
        <div className="form-field">
          <label htmlFor="arco-q">{t("arco.queryLabel")}</label>
          <input id="arco-q" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("arco.queryPlaceholder")} autoComplete="off" />
          <span className="form-hint">{t("arco.queryHint")}</span>
        </div>
        <button type="submit" className="btn btn-primary" disabled={busy || query.trim().length < 5}>
          {busy ? <span className="spinner" /> : null}
          {t("arco.search")}
        </button>
      </form>

      {error && <p className="form-error" role="alert">{error}</p>}

      {done && (
        <div className="card admin-card-pad" role="status">
          <h2>{t("arco.doneTitle")}</h2>
          <ul>
            {Object.entries(done).map(([key, n]) => (
              <li key={key}>
                {t(`arco.sources.${key}`, { defaultValue: key })}: {n}
              </li>
            ))}
          </ul>
          <p className="form-hint">{t("arco.doneNote")}</p>
        </div>
      )}

      {result && (
        <div className="card admin-card-pad">
          <h2>{t("arco.resultsTitle", { count: total })}</h2>
          {total === 0 && <p>{t("arco.none")}</p>}
          {SOURCES.filter((s) => result[s]?.filas?.length).map((s) => (
            <section key={s} style={{ marginBottom: "1rem" }}>
              <h3>
                {t(`arco.sources.${s}`)} ({result[s].filas.length})
                <span className={`badge ${result[s].accion === "retain" ? "badge-reserved" : "badge-sold"}`} style={{ marginLeft: "0.5rem" }}>
                  {t(`arco.action.${result[s].accion}`)}
                </span>
              </h3>
              <ul>
                {result[s].filas.slice(0, 20).map((row) => (
                  <li key={row.id}>{rowLabel(s, row)}</li>
                ))}
                {result[s].filas.length > 20 && <li>{t("arco.andMore", { count: result[s].filas.length - 20 })}</li>}
              </ul>
            </section>
          ))}
          {total > 0 && (
            <p>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => register("rectificacion")} disabled={busy}>{t("arco.registerFix")}</button>{" "}
              <button type="button" className="btn btn-outline btn-sm" onClick={() => register("oposicion")} disabled={busy}>{t("arco.registerOpposition")}</button>
            </p>
          )}
          {total > 0 && (
            <div className="admin-actions" style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap" }}>
              <button type="button" className="btn btn-outline" onClick={download} disabled={busy}>
                {t("arco.download")}
              </button>
              <button type="button" className="btn btn-outline" onClick={downloadReadable} disabled={busy}>
                {t("arco.downloadPdf")}
              </button>
              {erasable > 0 && (
                <button type="button" className="btn btn-danger" onClick={erase} disabled={busy}>
                  {t("arco.erase", { count: erasable })}
                </button>
              )}
            </div>
          )}
        </div>
      )}

      <div className="card admin-card-pad" style={{ marginTop: "1.25rem" }}>
        <h2>{t("arco.historyTitle")}</h2>
        {requestsError ? (
          <p className="form-error" role="alert">
            {t("common.loadError")}{" "}
            <button type="button" className="btn btn-outline btn-sm" onClick={loadRequests}>{t("common.retry")}</button>
          </p>
        ) : requests === null ? (
          <LoadingState />
        ) : requests.length === 0 ? (
          <p className="form-hint">{t("arco.historyEmpty")}</p>
        ) : (
          <table className="admin-table">
            <thead>
              <tr>
                <th>{t("arco.when")}</th>
                <th>{t("arco.kind")}</th>
                <th>{t("arco.who")}</th>
                <th>{t("arco.status")}</th>
              </tr>
            </thead>
            <tbody>
              {requests.map((r) => (
                <tr key={r.id}>
                  <td>{new Date(r.created_at).toLocaleString(i18n.language)}</td>
                  <td>{t(`arco.kinds.${r.kind}`, { defaultValue: r.kind })}</td>
                  <td>{r.performed_by}</td>
                  <td>
                    {r.status === "abierta" ? (
                      <>
                        {r.due_on ? t("arco.due", { date: new Date(`${r.due_on}T00:00:00`).toLocaleDateString(i18n.language) }) : t("arco.open")}{" "}
                        <button type="button" className="btn btn-outline btn-sm" onClick={() => resolve(r.id)}>{t("arco.resolve")}</button>
                      </>
                    ) : (
                      t("arco.resolved")
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
