import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { db } from "../../lib/dataStore";
import { exportToCsv } from "../../lib/csvExport";
import { formatMXN } from "../../lib/format";
import { summarizeByAdvisor } from "../../lib/commissions";
import { queries } from "../../lib/queries";
import { useQuery } from "../../lib/useQuery";
import "./admin.css";
import "../../components/CommissionsCard.css";
import { PAYMENT_METHODS } from "../../lib/paymentMethods";
import LoadingState from "../../components/LoadingState";
import { confirmDialog } from "../../lib/toast";
import LoadFailed from "../../components/LoadFailed";

const NONE = [];

// «Comisiones»: todas las comisiones registradas desde las liquidaciones, por asesor y estado, con lo que se debe y lo
// que ya se pagó. Solo la ven y manejan los socios (RLS; el apartado de Liquidaciones da la ruta, la base decide).
export default function AdminCommissions() {
  const { t, i18n } = useTranslation();
  const commissionsQ = useQuery(queries.commissions);
  const advisorsQ = useQuery(queries.advisors);
  const propertiesQ = useQuery(queries.properties);
  const [advisorFilter, setAdvisorFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("pendiente");
  const [monthFilter, setMonthFilter] = useState("");
  const [error, setError] = useState("");
  const [payDate, setPayDate] = useState({});
  const [payInfo, setPayInfo] = useState({}); // 1141: método y referencia por comisión
  const setInfo = (id, key, value) => setPayInfo((all) => ({ ...all, [id]: { ...all[id], [key]: value } }));
  const howPaid = (r) => [r.paid_method && t(`paymentMethods.${r.paid_method}`), r.paid_reference].filter(Boolean).join(" · ");
  const rows = commissionsQ.data ?? NONE;
  const advisors = advisorsQ.data ?? NONE;
  const properties = propertiesQ.data ?? NONE;
  const today = new Date().toLocaleDateString("en-CA");
  const longDate = (day) => (day ? new Date(`${day}T00:00:00`).toLocaleDateString(i18n.language?.startsWith("en") ? "en-US" : "es-MX", { dateStyle: "long" }) : "—");

  const visible = useMemo(() => rows.filter((r) => (!advisorFilter || r.advisor_id === advisorFilter) && (!statusFilter || r.status === statusFilter) && (!monthFilter || String(r.paid_on || r.created_at || "").startsWith(monthFilter))), [rows, advisorFilter, statusFilter, monthFilter]);
  const totals = useMemo(() => summarizeByAdvisor(rows), [rows]);
  const name = (id) => advisors.find((a) => a.id === id)?.name || "—";
  const title = (id) => properties.find((p) => p.id === id)?.title || "—";

  const exportVisible = () =>
    exportToCsv("comisiones.csv", visible, [
      { label: t("commissions.advisor"), value: (r) => name(r.advisor_id) },
      { label: t("salesReports.table.property"), value: (r) => title(r.property_id) },
      { label: t("commissions.concept"), value: (r) => t(`commissions.concepts.${r.concept}`) },
      { label: t("commissions.amount"), value: (r) => r.amount },
      { label: t("commissions.status"), value: (r) => (r.status === "pagada" ? t("commissions.paidState") : t("commissions.pending")) },
      { label: t("commissions.payDate"), value: (r) => r.paid_on || "" },
      { label: t("commissions.method"), value: (r) => (r.paid_method ? t(`paymentMethods.${r.paid_method}`) : "") },
      { label: t("commissions.reference"), value: (r) => r.paid_reference || "" },
    ]);

  // 1143: recibo en PDF de lo que se ve, para un asesor.
  const receipt = async () => {
    const total = visible.reduce((sum, r) => sum + Number(r.amount || 0), 0);
    const { downloadContractPdf } = await import("../../lib/contractPdf");
    await downloadContractPdf({
      title: t("commissions.receipt.title"),
      placeDate: longDate(today),
      paragraphs: [t("commissions.receipt.body", { name: name(advisorFilter), total: formatMXN(total) })],
      data: visible.map((r) => [`${title(r.property_id)} · ${t(`commissions.concepts.${r.concept}`)}`, `${formatMXN(r.amount)} · ${r.status === "pagada" ? [t("commissions.paidOn", { date: longDate(r.paid_on) }), howPaid(r)].filter(Boolean).join(" · ") : t("commissions.pending")}`]),
      clauses: [],
      signatures: [{ label: name(advisorFilter) }, { label: "ACL Propiedades" }],
      fileName: `Recibo_comisiones_${name(advisorFilter).replace(/\s+/g, "_")}.pdf`,
    });
  };

  const act = async (fn) => {
    setError("");
    try {
      await fn();
      await commissionsQ.reload();
    } catch {
      setError(t("commissions.errors.generic"));
    }
  };

  return (
    <div>
      <div className="admin-header">
        <h1>{t("commissions.navTitle")}</h1>
        <div className="admin-header__actions">
          <button type="button" className="btn btn-outline" onClick={() => act(receipt)} disabled={!advisorFilter || visible.length === 0} title={advisorFilter ? undefined : t("commissions.receipt.pickAdvisor")}>
            {t("commissions.receipt.button")}
          </button>
          <button type="button" className="btn btn-outline" onClick={exportVisible} disabled={visible.length === 0}>
            {t("common.exportCsv")}
          </button>
        </div>
      </div>
      <p className="form-hint">{t("commissions.pageHint")}</p>

      {totals.length > 0 && (
        <div className="admin-stats">
          {totals.map((entry) => (
            <div key={entry.advisor_id} className="card admin-stat">
              <strong>{name(entry.advisor_id)}</strong>
              <span>{t("commissions.owed", { amount: formatMXN(entry.pending) })}</span>
              <span className="form-hint">{t("commissions.paidTotal", { amount: formatMXN(entry.paid) })}</span>
            </div>
          ))}
        </div>
      )}

      <div className="agenda-filters">
        <div className="form-field">
          <label htmlFor="comm-advisor">{t("commissions.advisor")}</label>
          <select id="comm-advisor" value={advisorFilter} onChange={(e) => setAdvisorFilter(e.target.value)}>
            <option value="">{t("commissions.all")}</option>
            {advisors.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </div>
        <div className="form-field">
          <label htmlFor="comm-status">{t("commissions.status")}</label>
          <select id="comm-status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">{t("commissions.all")}</option>
            <option value="pendiente">{t("commissions.pending")}</option>
            <option value="pagada">{t("commissions.paidState")}</option>
          </select>
        </div>
        <div className="form-field">
          <label htmlFor="comm-month">{t("commissions.month")}</label>
          <input id="comm-month" type="month" value={monthFilter} onChange={(e) => setMonthFilter(e.target.value)} />
        </div>
      </div>

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

      {commissionsQ.loading ? (
        <LoadingState variant="lines" />
      ) : commissionsQ.error && commissionsQ.data === undefined ? (
        <LoadFailed onRetry={() => commissionsQ.reload().catch(() => {})} />
      ) : visible.length === 0 ? (
        <p className="card empty-state">{t("commissions.empty")}</p>
      ) : (
        <ul className="commissions-card__list">
          {visible.map((r) => (
            <li key={r.id} className="card commissions-card__item">
              <div>
                <strong>{name(r.advisor_id)}</strong> · {t(`commissions.concepts.${r.concept}`)} · <strong>{formatMXN(r.amount)}</strong>{" "}
                <span className={`prospect-chip${r.status === "pagada" ? "" : " prospect-chip--today"}`}>{r.status === "pagada" ? t("commissions.paidOn", { date: longDate(r.paid_on) }) : t("commissions.pending")}</span>
                <p className="form-hint">
                  <Link to={`/admin/propiedades/${r.property_id}/liquidacion`}>{title(r.property_id)}</Link>
                  {howPaid(r) ? ` · ${howPaid(r)}` : ""}
                </p>
              </div>
              <div className="commissions-card__actions">
                {r.status === "pendiente" ? (
                  <>
                    <input type="date" max={today} value={payDate[r.id] ?? today} onChange={(e) => setPayDate((d) => ({ ...d, [r.id]: e.target.value }))} aria-label={t("commissions.payDate")} />
                    <select value={payInfo[r.id]?.method || ""} onChange={(e) => setInfo(r.id, "method", e.target.value)} aria-label={t("commissions.method")}>
                      <option value="">{t("commissions.method")}</option>
                      {PAYMENT_METHODS.map((m) => (
                        <option key={m} value={m}>
                          {t(`paymentMethods.${m}`)}
                        </option>
                      ))}
                    </select>
                    <input maxLength={120} value={payInfo[r.id]?.reference || ""} onChange={(e) => setInfo(r.id, "reference", e.target.value)} placeholder={t("commissions.reference")} aria-label={t("commissions.reference")} />
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => act(() => db.setCommissionPaid(r.id, payDate[r.id] ?? today, payInfo[r.id]))}>
                      {t("commissions.markPaid")}
                    </button>
                  </>
                ) : (
                  <button type="button" className="btn btn-outline btn-sm" onClick={async () => await confirmDialog(t("commissions.confirmUndo")) && act(() => db.setCommissionPaid(r.id, null))}>
                    {t("commissions.undoPaid")}
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
