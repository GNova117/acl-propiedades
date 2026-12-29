import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { db } from "../../lib/dataStore";
import { exportToCsv } from "../../lib/csvExport";
import { useAuth } from "../../context/useAuth.js";
import { computeFunnel, stageDurations } from "../../lib/funnelStats";
import { computeVisitBookingStats } from "../../lib/visitBookingStats";
import "./admin.css";
import "./AdminFunnel.css";
import { numberFormat } from "../../lib/numberFormat";

const PERIODS = [30, 90, 365, 0];
const CUSTOM = -1;

// Estadísticas del embudo de prospectos. RLS ya recorta del lado de Supabase: un
// asesor con login vinculado ve solo las cifras de SUS prospectos; la oficina ve
// todo y puede filtrar por asesor. Los números salen de funnelStats.js (pura).
export default function AdminFunnel() {
  const { t } = useTranslation();
  const { advisorId, hasSection } = useAuth();
  const seesAll = advisorId == null;
  const canAgenda = hasSection("agenda");
  const [citas, setCitas] = useState([]);
  const [prospects, setProspects] = useState([]);
  const [history, setHistory] = useState([]);
  const [advisors, setAdvisors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [period, setPeriod] = useState(90);
  const [advisorFilter, setAdvisorFilter] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  useEffect(() => {
    // Las visitas reservadas desde el sitio salen de la Agenda: solo se piden con ese apartado.
    Promise.all([db.getProspects(), db.getProspectStageHistory(), db.getAdvisors().catch(() => []), canAgenda ? db.getAgendaCitas().catch(() => []) : []])
      .then(([p, h, a, c]) => {
        setProspects(p);
        setHistory(h);
        setAdvisors(a);
        setCitas(c);
      })
      .catch((err) => setError(err.message || t("funnel.loadError")))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const range = useMemo(
    () => (period === CUSTOM && from && to ? { from: new Date(`${from}T00:00:00`).getTime(), to: new Date(`${to}T23:59:59`).getTime() } : null),
    [period, from, to]
  );

  const stats = useMemo(() => {
    const filtered = advisorFilter ? prospects.filter((p) => p.advisor_id === advisorFilter) : prospects;
    return computeFunnel({ prospects: filtered, history, periodDays: period > 0 ? period : null, range });
  }, [prospects, history, period, advisorFilter, range]);

  // El periodo de la misma duración justo anterior, para comparar.
  const previous = useMemo(() => {
    const span = range ? range.to - range.from : period > 0 ? period * 86400000 : null;
    if (!span) return null;
    const end = (range ? range.from : Date.now() - span) - 1;
    const filtered = advisorFilter ? prospects.filter((p) => p.advisor_id === advisorFilter) : prospects;
    return computeFunnel({ prospects: filtered, history, range: { from: end - span, to: end } });
  }, [prospects, history, period, advisorFilter, range]);

  const durations = useMemo(
    () => stageDurations(advisorFilter ? prospects.filter((p) => p.advisor_id === advisorFilter) : prospects, history),
    [prospects, history, advisorFilter]
  );

  const visitStats = useMemo(() => computeVisitBookingStats(citas, { periodDays: period > 0 ? period : null, advisorId: advisorFilter || null }), [citas, period, advisorFilter]);

  const advisorName = (id) => advisors.find((a) => a.id === id)?.name || t("funnel.noAdvisor");
  const num = (n) => numberFormat("es-MX", { maximumFractionDigits: 1 }).format(n);

  const rateBar = (rate) => (
    <span className="funnel-bar funnel-bar--inline" role="img" aria-label={`${num(rate)} %`}>
      <span style={{ width: `${Math.min(100, rate)}%` }} />
    </span>
  );

  const groupTable = (title, rows, nameOf, colLabel) => (
    <div className="card funnel-card">
      <h2>{title}</h2>
      <div className="admin-table-wrapper">
        <table className="admin-table">
          <thead>
            <tr>
              <th>{colLabel}</th>
              <th>{t("funnel.colTotal")}</th>
              <th>{t("funnel.colClosed")}</th>
              <th>{t("funnel.colRate")}</th>
              <th>{t("funnel.colDays")}</th>
              <th>{t("funnel.colFirstContact")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.key}>
                <td>{nameOf(row.key)}</td>
                <td>{row.total}</td>
                <td>{row.closed}</td>
                <td>
                  <span className="funnel-rate">
                    {rateBar(row.rate)}
                    {num(row.rate)} %
                  </span>
                </td>
                <td>{row.avgDaysToClose == null ? "—" : num(row.avgDaysToClose)}</td>
                <td>{row.avgHoursToFirstContact == null ? "—" : num(row.avgHoursToFirstContact)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );

  const maxLost = Math.max(1, ...stats.lostReasons.map((r) => r.count));

  const handleExport = () => {
    exportToCsv("embudo.csv", stats.funnel, [
      { label: t("funnel.colName"), value: (step) => t(`prospects.stages.${step.stage}`) },
      { label: t("funnel.colTotal"), key: "reached" },
      { label: t("funnel.colStagePct"), value: (step) => num(step.pctOfTotal) },
      { label: t("funnel.colConversion"), value: (step) => (step.conversionFromPrev == null ? "" : num(step.conversionFromPrev)) },
    ]);
  };

  return (
    <div>
      <div className="admin-header">
        <div>
          <h1>{t("funnel.title")}</h1>
          <p className="form-hint">{t("funnel.subtitle")}</p>
        </div>
        {!loading && stats.total > 0 && (
          <div className="admin-header__actions">
            <button type="button" className="btn btn-outline" onClick={handleExport}>
              {t("common.exportCsv")}
            </button>
          </div>
        )}
      </div>

      <div className="form-row" style={{ flexWrap: "wrap", marginBottom: "1.25rem" }}>
        {period === CUSTOM && (
          <>
            <div className="form-field">
              <label htmlFor="fn-from">{t("funnel.from")}</label>
              <input id="fn-from" type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} />
            </div>
            <div className="form-field">
              <label htmlFor="fn-to">{t("funnel.to")}</label>
              <input id="fn-to" type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} />
            </div>
          </>
        )}
        <div className="form-field">
          <label htmlFor="fn-period">{t("funnel.period")}</label>
          <select id="fn-period" value={period} onChange={(e) => setPeriod(Number(e.target.value))}>
            {[...PERIODS, CUSTOM].map((p) => (
              <option key={p} value={p}>
                {p === CUSTOM ? t("funnel.custom") : t(`funnel.periods.${p}`)}
              </option>
            ))}
          </select>
          <span className="form-hint">{t("funnel.periodHint")}</span>
        </div>
        {seesAll && (
          <div className="form-field">
            <label htmlFor="fn-advisor">{t("funnel.advisor")}</label>
            <select id="fn-advisor" value={advisorFilter} onChange={(e) => setAdvisorFilter(e.target.value)}>
              <option value="">{t("funnel.allAdvisors")}</option>
              {advisors.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {previous && !loading && (
        <p className="form-hint" role="status">
          {t("funnel.compare", { total: previous.total, closed: previous.closed, rate: num(previous.closeRate) })}
        </p>
      )}
      {durations.length > 0 && !loading && (
        <div className="card funnel-card" data-testid="stage-durations">
          <h2>{t("funnel.durationsTitle")}</h2>
          <ul>
            {durations.map((d) => (
              <li key={d.stage}>
                {t(`prospects.stages.${d.stage}`)}: <strong>{t("funnel.durationDays", { days: num(d.days) })}</strong> ({d.count})
              </li>
            ))}
          </ul>
        </div>
      )}

      {error && <p className="form-error" role="alert">{error}</p>}
      {loading ? (
        <p className="form-hint">…</p>
      ) : stats.total === 0 ? (
        <p className="form-hint">{t("funnel.empty")}</p>
      ) : (
        <>
          <div className="funnel-kpis">
            <div className="card funnel-kpi">
              <strong>{stats.total}</strong>
              <span>{t("funnel.kpi.total")}</span>
            </div>
            <div className="card funnel-kpi">
              <strong>{stats.active}</strong>
              <span>{t("funnel.kpi.active")}</span>
            </div>
            <div className="card funnel-kpi">
              <strong>{stats.closed}</strong>
              <span>{t("funnel.kpi.closed")}</span>
            </div>
            <div className="card funnel-kpi">
              <strong>{stats.lost}</strong>
              <span>{t("funnel.kpi.lost")}</span>
            </div>
            <div className="card funnel-kpi funnel-kpi--accent">
              <strong>{num(stats.closeRate)} %</strong>
              <span>{t("funnel.kpi.rate")}</span>
            </div>
            <div className="card funnel-kpi">
              <strong>{stats.avgDaysToClose == null ? "—" : num(stats.avgDaysToClose)}</strong>
              <span>{t("funnel.kpi.days")}</span>
              <small>{stats.avgDaysToClose == null ? t("funnel.kpi.noDays") : t("funnel.kpi.daysHint", { median: num(stats.medianDaysToClose) })}</small>
            </div>
            <div className="card funnel-kpi">
              <strong>{stats.avgHoursToFirstContact == null ? "—" : num(stats.avgHoursToFirstContact)}</strong>
              <span>{t("funnel.kpi.firstContact")}</span>
              <small>{stats.avgHoursToFirstContact == null ? t("funnel.kpi.noFirstContact") : t("funnel.kpi.firstContactHint", { median: num(stats.medianHoursToFirstContact) })}</small>
            </div>
          </div>

          <div className="card funnel-card">
            <h2>{t("funnel.funnelTitle")}</h2>
            <p className="form-hint">{t("funnel.funnelHint")}</p>
            <ol className="funnel-steps">
              {stats.funnel.map((step) => (
                <li key={step.stage}>
                  <div className="funnel-step__head">
                    <span>{t(`prospects.stages.${step.stage}`)}</span>
                    <strong>
                      {step.reached} <span className="funnel-step__pct">({num(step.pctOfTotal)} %)</span>
                    </strong>
                  </div>
                  <div className="funnel-bar" role="img" aria-label={`${step.reached} · ${num(step.pctOfTotal)} %`}>
                    <span style={{ width: `${step.pctOfTotal}%` }} />
                  </div>
                  {step.people.length > 0 && (
                    <details className="funnel-people">
                      <summary>{t("funnel.seePeople")}</summary>
                      <ul>
                        {step.people.map((p) => (
                          <li key={p.id}>
                            <Link to={`/admin/prospectos/${p.id}`}>{p.name}</Link>
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}
                  {step.conversionFromPrev != null && (
                    <span className="funnel-step__conv">
                      ↳ {t("funnel.toNext", { pct: num(step.conversionFromPrev) })}
                    </span>
                  )}
                </li>
              ))}
            </ol>
          </div>

          <div className="funnel-grid">
            {groupTable(t("funnel.bySourceTitle"), stats.bySource, (key) => t(`prospects.sources.${key}`, { defaultValue: key }), t("funnel.colName"))}
            {seesAll && !advisorFilter && groupTable(t("funnel.byAdvisorTitle"), stats.byAdvisor, advisorName, t("funnel.advisor"))}
          </div>

          <div className="card funnel-card">
            <h2>{t("funnel.lostTitle")}</h2>
            {stats.lostReasons.length === 0 ? (
              <p className="form-hint">{t("funnel.lostEmpty")}</p>
            ) : (
              <ul className="funnel-lost">
                {stats.lostReasons.map((r) => (
                  <li key={r.reason || "none"}>
                    <div className="funnel-step__head">
                      <span>{r.reason || t("funnel.noReason")}</span>
                      <strong>{r.count}</strong>
                    </div>
                    <div className="funnel-bar funnel-bar--lost" role="img" aria-label={String(r.count)}>
                      <span style={{ width: `${(r.count / maxLost) * 100}%` }} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <p className="form-hint mb-0">{t("funnel.lostTip")}</p>
          </div>
          <p className="form-hint">{t("funnel.historyNote")}</p>
        </>
      )}

      {canAgenda && !loading && (
        <section className="funnel-visits" aria-labelledby="funnel-visits-title">
          <h2 id="funnel-visits-title">{t("funnel.visits.title")}</h2>
          <p className="form-hint">{t("funnel.visits.hint")}</p>
          {visitStats.openRequests > 0 && (
            <p className="funnel-visits__warn" role="status">
              {t("funnel.visits.openRequests", { count: visitStats.openRequests })} <Link to="/admin/agenda">{t("funnel.visits.openRequestsLink")}</Link>
            </p>
          )}
          {visitStats.booked === 0 ? (
            <p className="form-hint">{t("funnel.visits.empty")}</p>
          ) : (
            <>
              <div className="funnel-kpis">
                <div className="card funnel-kpi">
                  <strong>{visitStats.booked}</strong>
                  <span>{t("funnel.visits.booked")}</span>
                  <small>{t("funnel.visits.upcomingHint", { count: visitStats.upcoming })}</small>
                </div>
                <div className="card funnel-kpi funnel-kpi--accent">
                  <strong>{visitStats.attendanceRate == null ? "—" : `${num(visitStats.attendanceRate)} %`}</strong>
                  <span>{t("funnel.visits.attendance")}</span>
                  <small>{visitStats.closed === 0 ? t("funnel.visits.noClosed") : t("funnel.visits.attendanceHint", { attended: visitStats.attended, closed: visitStats.closed })}</small>
                </div>
                <div className="card funnel-kpi">
                  <strong>{visitStats.noShow}</strong>
                  <span>{t("funnel.visits.noShow")}</span>
                </div>
                <div className="card funnel-kpi">
                  <strong>{visitStats.cancelled}</strong>
                  <span>{t("funnel.visits.cancelled")}</span>
                  <small>{t("funnel.visits.cancelledHint", { pct: num(visitStats.cancellationRate ?? 0), client: visitStats.cancelledByClient, advisor: visitStats.cancelledByAdvisor })}</small>
                </div>
                <div className="card funnel-kpi">
                  <strong>{visitStats.avgLeadDays == null ? "—" : num(visitStats.avgLeadDays)}</strong>
                  <span>{t("funnel.visits.leadDays")}</span>
                  <small>{t("funnel.visits.rescheduledHint", { count: visitStats.rescheduled })}</small>
                </div>
              </div>

              {visitStats.toClose > 0 && (
                <p className="funnel-visits__warn" role="status">
                  {t("funnel.visits.toClose", { count: visitStats.toClose })} <Link to="/admin/mi-dia">{t("funnel.visits.toCloseLink")}</Link>
                </p>
              )}
              {visitStats.attendanceConfirmed != null && visitStats.attendanceUnconfirmed != null && (
                <p className="form-hint">{t("funnel.visits.confirmInsight", { confirmed: num(visitStats.attendanceConfirmed), unconfirmed: num(visitStats.attendanceUnconfirmed) })}</p>
              )}

              {seesAll && !advisorFilter && visitStats.byAdvisor.length > 1 && (
                <div className="card admin-table-wrapper">
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>{t("funnel.advisor")}</th>
                        <th>{t("funnel.visits.booked")}</th>
                        <th>{t("funnel.visits.colAttended")}</th>
                        <th>{t("funnel.visits.noShow")}</th>
                        <th>{t("funnel.visits.cancelled")}</th>
                        <th>{t("funnel.visits.attendance")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {visitStats.byAdvisor.map((row) => (
                        <tr key={row.advisorId || "none"}>
                          <td>{advisorName(row.advisorId)}</td>
                          <td>{row.booked}</td>
                          <td>{row.attended}</td>
                          <td>{row.noShow}</td>
                          <td>{row.cancelled}</td>
                          <td>{row.attendanceRate == null ? "—" : `${num(row.attendanceRate)} %`}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </section>
      )}
    </div>
  );
}
