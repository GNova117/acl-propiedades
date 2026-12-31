import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { advisorVisitStats, inMonth, monthLabel, monthOptions, topReasons } from "../lib/visitMonthly";
import { percentages, reasonLabel } from "../lib/visitReport";
import LoadingState from "./LoadingState";
import SortableTh from "./SortableTh";
import { nextSort, sortRows } from "../lib/tableTools";
import "./VisitsByAdvisor.css";

const COLUMNS = [
  ["advisor", "visits.table.advisor"],
  ["clients", "visits.byAdvisor.clients"],
  ["visits", "visits.report.totalVisits"],
  ["properties", "visits.byAdvisor.properties"],
  ["interested", "visits.report.interested"],
  ["offers", "visits.byAdvisor.offers"],
  ["potential", "visits.potentialClient"],
];

// Resumen por asesor y motivos más comunes de no venta, por mes o de todo el
// tiempo. Solo lo ve quien puede ver las visitas de todos (con un asesor
// vinculado la lista ya viene recortada a las suyas y el resumen no tendría
// sentido).
export default function VisitsByAdvisor({ visits, advisors }) {
  const { t, i18n } = useTranslation();
  const [period, setPeriod] = useState("");
  const months = useMemo(() => monthOptions(12), []);
  // 1046: las columnas se ordenan al tocar su encabezado.
  const [sort, setSort] = useState(null);
  const stats = useMemo(() => {
    const rows = advisorVisitStats(visits, period || null);
    if (!sort) return rows;
    const value = (r) => (sort.column === "advisor" ? advisors.find((a) => a.id === r.advisorId)?.name || "" : r[sort.column]);
    return sortRows(rows, sort, { [sort.column]: value });
  }, [visits, period, sort, advisors]);
  const reasons = useMemo(() => {
    const scoped = period ? visits.filter((v) => inMonth(v.visited_at, period)) : visits;
    const list = topReasons(scoped);
    const pcts = percentages(list.map((r) => r.count));
    return list.map((r, i) => ({ ...r, pct: pcts[i] }));
  }, [visits, period]);
  const name = (id) => advisors.find((a) => a.id === id)?.name || t("visits.byAdvisor.unassigned");

  return (
    <section className="card visits-by-advisor">
      <h2 className="mt-0">{t("visits.byAdvisor.title")}</h2>
      <div className="form-field" style={{ maxWidth: 280 }}>
        <label htmlFor="vba-period">{t("visits.monthly.period")}</label>
        <select id="vba-period" value={period} onChange={(e) => setPeriod(e.target.value)}>
          <option value="">{t("visits.monthly.allTime")}</option>
          {months.map((value) => (
            <option key={value} value={value}>
              {monthLabel(value, i18n.language)}
            </option>
          ))}
        </select>
      </div>
      <div className="admin-table-wrapper">
        <table className="admin-table">
          <thead>
            <tr>
              {COLUMNS.map(([column, label]) => (
                <SortableTh key={column} column={column} sort={sort} onSort={(c) => setSort((prev) => nextSort(prev, c))}>
                  {t(label)}
                </SortableTh>
              ))}
            </tr>
          </thead>
          <tbody>
            {stats.length === 0 ? (
              <tr>
                <td colSpan={7}>{t("visits.noMatches")}</td>
              </tr>
            ) : (
              stats.map((row) => (
                <tr key={row.advisorId || "none"}>
                  <td>{name(row.advisorId)}</td>
                  <td>
                    <strong>{row.clients}</strong>
                  </td>
                  <td>{row.visits}</td>
                  <td>{row.properties}</td>
                  <td>{row.interested}</td>
                  <td>{row.offers}</td>
                  <td>{row.potential}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      <p className="visit-note">{t("visits.byAdvisor.clientsNote")}</p>
      {reasons.length > 0 && (
        <>
          <h3>{t("visits.byAdvisor.reasonsTitle")}</h3>
          <ul className="vr-chips">
            {reasons.map((r) => (
              <li key={r.key}>
                {reasonLabel(t, r.key)} · {r.pct}% ({r.count})
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

// 566: el lugar del resumen mientras llegan las visitas, con su título y una altura parecida a la del resumen ya armado.
export function VisitsByAdvisorLoading() {
  const { t } = useTranslation();
  return (
    <section className="card visits-by-advisor visits-by-advisor--loading">
      <h2 className="mt-0">{t("visits.byAdvisor.title")}</h2>
      <LoadingState variant="rows" count={5} />
    </section>
  );
}
