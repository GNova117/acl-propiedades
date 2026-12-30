import { dateLocale } from "../../lib/dateLocale";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { db } from "../../lib/dataStore";
import { useAuth } from "../../context/useAuth.js";
import { formatMXN, propertyTypeLabel, whatsappDigits } from "../../lib/format";
import { describeCriteria, matchesCriteria } from "../../lib/alertMatch";
import { exportToCsv } from "../../lib/csvExport";
import { stripAccents } from "../../lib/propertySearch";
import "./admin.css";
import LoadingState from "../../components/LoadingState";
import { confirmDialog, notify } from "../../lib/toast";

// Alertas que pidieron los visitantes del sitio (avisos por WhatsApp de propiedades
// nuevas y de bajas de precio). El personal las ve, las apaga o borra y puede pasar
// a la persona a Prospectos. No se puede cambiar el teléfono ni los criterios.
const PAGE = 30;

export default function AdminAlerts() {
  const { t } = useTranslation();
  const { hasSection } = useAuth();
  const [alerts, setAlerts] = useState([]);
  const [properties, setProperties] = useState([]);
  const [prospects, setProspects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState(null);
  const [kindFilter, setKindFilter] = useState("");
  const [search, setSearch] = useState("");
  const [shownCount, setShownCount] = useState(PAGE);

  const load = () => {
    setLoading(true);
    Promise.all([db.getAlerts(), db.getProperties({}).catch(() => []), db.getProspects().catch(() => [])])
      .then(([a, p, pr]) => {
        setAlerts(a);
        setProperties(p);
        setProspects(pr);
        setError("");
      })
      .catch((err) => setError(err.message || t("alerts.admin.loadError")))
      .finally(() => setLoading(false));
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- a propósito: el efecto no debe repetirse por esto
  useEffect(load, []);

  const propertyById = useMemo(() => Object.fromEntries(properties.map((p) => [p.id, p])), [properties]);
  const last10 = (v) => whatsappDigits(v).slice(-10);
  // 1021: buscador por nombre, teléfono o correo.
  const needle = stripAccents(search.trim()).toLowerCase();
  const shown = alerts.filter((a) => (!kindFilter || a.kind === kindFilter) && (!needle || stripAccents(`${a.name} ${a.phone || ""} ${a.email || ""}`).toLowerCase().includes(needle)));
  const available = useMemo(() => properties.filter((p) => p.active && !p.archived_at && (p.status ?? "disponible") === "disponible"), [properties]);
  const matchCount = (a) => available.filter((p) => matchesCriteria(p, a.criteria)).length;

  const run = async (id, action) => {
    setBusyId(id);
    try {
      await action();
    } catch (err) {
      notify(err.message || t("alerts.admin.actionError"));
    } finally {
      setBusyId(null);
    }
  };

  const toggle = (a) => run(a.id, async () => { await db.setAlertActive(a.id, !a.active); load(); });
  const remove = async (a) => {
    if (!await confirmDialog(t("alerts.admin.confirmDelete"))) return;
    return run(a.id, async () => { await db.deleteAlert(a.id); load(); });
  };

  const detail = (a) => {
    if (a.kind === "price" || a.kind === "available") {
      const p = propertyById[a.property_id];
      return p ? (
        <>
          <strong>{p.title}</strong>
          <span className="form-hint d-block m-0">
            {a.kind === "available"
              ? t("alerts.admin.availableNow", { status: t(`propertyStatus.${p.status}`, { defaultValue: p.status }) })
              : `${t("alerts.admin.priceThen")}: ${formatMXN(a.price_at_subscribe)} → ${t("alerts.admin.priceNow")}: ${formatMXN(p.price)}`}
          </span>
        </>
      ) : (
        "—"
      );
    }
    const parts = describeCriteria(a.criteria, { money: formatMXN });
    return parts.length === 0
      ? t("alerts.anyProperty")
      : parts.map(({ key, value }) => `${t(`alerts.criteria.${key}`)}: ${key === "type" ? propertyTypeLabel(t, value) : value}`).join(" · ");
  };

  // Pasa a la persona a Prospectos (origen "alerta"), avisando si ya hay uno con ese teléfono.
  const makeProspect = (a) =>
    run(a.id, async () => {
      const existing = prospects.find((p) => last10(p.phone) && last10(p.phone) === last10(a.phone));
      if (existing && !await confirmDialog(t("alerts.admin.prospectExists", { name: existing.name }))) return;
      const summary = a.kind !== "search" ? propertyById[a.property_id]?.title || "" : detail(a);
      await db.addProspect({
        name: a.name,
        phone: a.phone || null,
        email: a.email || null,
        source: "alerta",
        stage: "nuevo",
        advisor_id: null,
        property_id: a.kind !== "search" ? a.property_id : null,
        looking_for: typeof summary === "string" ? summary : null,
        // Los criterios de la búsqueda quedan como "qué busca" estructurado, para
        // cruzarlo con las propiedades (ver prospectMatch.js).
        ...(a.kind === "search" && Object.keys(a.criteria || {}).length > 0 ? { search_criteria: a.criteria } : {}),
        notes: t("alerts.admin.prospectNote", { kind: t(`alerts.admin.kind_${a.kind}`) }),
        last_contact_at: null,
        next_followup_at: null,
        lost_reason: null,
      });
      notify(t("alerts.admin.prospectCreated"));
      load();
    });

  const fmt = (iso) => (iso ? new Date(iso).toLocaleDateString(dateLocale(), { day: "2-digit", month: "short", year: "numeric" }) : "—");

  const handleExport = (ext) =>
    exportToCsv(`alertas.${ext}`, shown, [
      { label: t("alerts.admin.colPerson"), key: "name" },
      { label: t("visits.form.prospectPhone"), value: (a) => a.phone || "" },
      { label: "Email", value: (a) => a.email || "" },
      { label: t("alerts.admin.colType"), value: (a) => t(`alerts.admin.kind_${a.kind}`) },
      { label: t("alerts.admin.created"), value: (a) => fmt(a.created_at) },
      { label: t("alerts.admin.lastNotified"), value: (a) => fmt(a.last_notified_at) },
      { label: t("common.status"), value: (a) => t(a.active ? "alerts.admin.active" : "alerts.admin.off") },
    ]);

  return (
    <div>
      <div className="admin-header">
        <div>
          <h1>{t("alerts.admin.title")}</h1>
          <p className="form-hint">{t("alerts.admin.subtitle")}</p>
        </div>
        <div className="admin-header__actions">
          <button type="button" className="btn btn-outline" onClick={() => handleExport("csv")} disabled={shown.length === 0}>
            {t("common.exportCsv")}
          </button>
          <button type="button" className="btn btn-outline" onClick={() => handleExport("xlsx")} disabled={shown.length === 0}>
            {t("common.exportXlsx")}
          </button>
        </div>
      </div>

      <div className="form-field" style={{ maxWidth: 360 }}>
        <label htmlFor="al-search">{t("common.search")}</label>
        <input id="al-search" type="search" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>
      <div className="form-field" style={{ maxWidth: 260, marginBottom: "1.25rem" }}>
        <label htmlFor="al-kind">{t("alerts.admin.filterKind")}</label>
        <select id="al-kind" value={kindFilter} onChange={(e) => setKindFilter(e.target.value)}>
          <option value="">{t("alerts.admin.all")}</option>
          <option value="search">{t("alerts.admin.kind_search")}</option>
          <option value="price">{t("alerts.admin.kind_price")}</option>
          <option value="available">{t("alerts.admin.kind_available")}</option>
        </select>
      </div>

      {error && <p className="form-error" role="alert">{error}</p>}

      <div className="card admin-table-wrapper">
        <table className="admin-table">
          <thead>
            <tr>
              <th>{t("alerts.admin.colPerson")}</th>
              <th>{t("alerts.admin.colType")}</th>
              <th>{t("alerts.admin.colDetail")}</th>
              <th>{t("alerts.admin.colDates")}</th>
              <th>{t("common.status")}</th>
              <th>{t("common.actions")}</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={6}><LoadingState variant="rows" /></td>
              </tr>
            ) : shown.length === 0 ? (
              <tr>
                <td colSpan={6}>{t("alerts.admin.empty")}</td>
              </tr>
            ) : (
              shown.slice(0, shownCount).map((a) => (
                <tr key={a.id}>
                  <td>
                    <strong>{a.name}</strong>
                    <span className="form-hint d-block m-0">
                      {a.contact_method === "email" ? (
                        <a href={`mailto:${a.email}`}>{a.email}</a>
                      ) : (
                        <a href={`https://wa.me/${a.phone}`} target="_blank" rel="noopener noreferrer">
                          {(a.phone || "").replace(/^52/, "")}
                        </a>
                      )}
                    </span>
                  </td>
                  <td>{t(`alerts.admin.kind_${a.kind}`)}</td>
                  <td style={{ whiteSpace: "normal", maxWidth: 320 }}>
                    {detail(a)}
                    {a.kind === "search" && a.active && <span className="form-hint d-block m-0">{t("alerts.admin.matchesToday", { count: matchCount(a) })}</span>}
                  </td>
                  <td className="form-hint ws-normal">
                    {t("alerts.admin.created")}: {fmt(a.created_at)}
                    <span className="d-block">
                      {t("alerts.admin.lastNotified")}: {fmt(a.last_notified_at)}
                    </span>
                    {a.last_send_error && (
                      <span className="d-block form-error" title={a.last_send_error} data-testid="alert-send-error">
                        {t("alerts.admin.sendFailed", { date: fmt(a.last_send_at), error: a.last_send_error.slice(0, 80) })}
                      </span>
                    )}
                  </td>
                  <td>
                    <span className={`badge ${a.active ? "badge-available" : "badge-sold"}`}>{t(a.active ? "alerts.admin.active" : "alerts.admin.off")}</span>
                  </td>
                  <td className="admin-table__actions">
                    <button type="button" className="btn btn-outline btn-sm" onClick={() => toggle(a)} disabled={busyId === a.id}>
                      {t(a.active ? "alerts.admin.turnOff" : "alerts.admin.turnOn")}
                    </button>
                    {hasSection("prospectos") && (
                      <button type="button" className="btn btn-outline btn-sm" onClick={() => makeProspect(a)} disabled={busyId === a.id}>
                        {t("alerts.admin.makeProspect")}
                      </button>
                    )}
                    <button type="button" className="btn btn-danger btn-sm" onClick={() => remove(a)} disabled={busyId === a.id}>
                      {t("common.delete")}
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      {shown.length > shownCount && (
        <p className="center">
          <button type="button" className="btn btn-outline" onClick={() => setShownCount((n) => n + PAGE)}>
            {t("visits.showMore", { count: shown.length - shownCount })}
          </button>
        </p>
      )}
    </div>
  );
}
