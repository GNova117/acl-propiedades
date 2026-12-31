import { useState } from "react";
import { useTranslation } from "react-i18next";
import { db } from "../lib/dataStore";
import { formatMXN } from "../lib/format";
import { notify } from "../lib/toast";

// 1126: las rentas cerradas, en cuánto y cuándo vencen (la fecha de vencimiento se anota aquí).
export default function RentalsReport({ ventas, properties }) {
  const { t } = useTranslation();
  const [ends, setEnds] = useState({});
  const byId = Object.fromEntries(properties.map((p) => [p.id, p]));
  const rows = ventas
    .filter((v) => byId[v.property_id]?.operation === "renta")
    .sort((a, b) => String(b.fecha_venta).localeCompare(String(a.fecha_venta)));
  const today = new Date().toLocaleDateString("en-CA");
  const soon = new Date(Date.now() + 60 * 86400000).toLocaleDateString("en-CA");
  const amount = (v) => Number(v.final_price ?? byId[v.property_id]?.price ?? 0);

  const save = async (venta, date) => {
    setEnds((all) => ({ ...all, [venta.id]: date }));
    try {
      await db.setVentaLeaseEnd(venta.id, date);
    } catch {
      notify(t("rentals.saveError"));
    }
  };

  if (rows.length === 0) return <p className="card empty-state">{t("rentals.empty")}</p>;
  return (
    <div className="card sr-panel">
      <p>{t("rentals.summary", { count: rows.length, total: formatMXN(rows.reduce((sum, v) => sum + amount(v), 0)) })}</p>
      <div className="admin-table-wrapper">
        <table className="admin-table">
          <thead>
            <tr>
              <th>{t("salesReports.table.property")}</th>
              <th>{t("rentals.closedOn")}</th>
              <th>{t("rentals.amount")}</th>
              <th>{t("rentals.ends")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((v) => {
              const end = ends[v.id] ?? v.lease_end ?? "";
              return (
                <tr key={v.id}>
                  <td>{byId[v.property_id].title}</td>
                  <td>{v.fecha_venta}</td>
                  <td>{formatMXN(amount(v))}</td>
                  <td>
                    <input type="date" value={end} aria-label={`${t("rentals.ends")}: ${byId[v.property_id].title}`} onChange={(e) => save(v, e.target.value)} />
                    {end && end < today ? <span className="form-error"> {t("rentals.expired")}</span> : end && end <= soon ? <span className="form-hint"> {t("rentals.soon")}</span> : null}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
