import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { db } from "../lib/dataStore";
import { similarSales } from "../lib/closedSales";
import { formatMXN } from "../lib/format";

// 1087: las tres ventas cerradas por la oficina que más se parecen a lo que se está valuando.
export default function ClosedSales({ zoneName, builtArea }) {
  const { t, i18n } = useTranslation();
  const [data, setData] = useState({ ventas: [], properties: [] });

  useEffect(() => {
    let cancelled = false;
    Promise.all([db.getVentas(), db.getProperties({})])
      .then(([ventas, properties]) => !cancelled && setData({ ventas, properties }))
      .catch(() => {}); // sin permiso para ver ventas, simplemente no se muestra
    return () => {
      cancelled = true;
    };
  }, []);

  const rows = useMemo(() => similarSales({ ...data, zone: zoneName, builtArea }), [data, zoneName, builtArea]);
  if (!zoneName || data.ventas.length === 0) return null;

  return (
    <section className="card valuation-card" aria-labelledby="closed-sales-title" data-testid="closed-sales">
      <h2 id="closed-sales-title" className="valuation-card__title">{t("valuation.closed.title")}</h2>
      {rows.length === 0 ? (
        <p className="form-hint">{t("valuation.closed.empty")}</p>
      ) : (
        <div className="admin-table-wrapper">
          <table className="admin-table">
            <thead>
              <tr>
                <th>{t("salesReports.table.property")}</th>
                <th>{t("salesReports.table.date")}</th>
                <th>{t("salesReports.table.price")}</th>
                <th>{t("valuation.perM2")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td>{row.property.title} · {row.property.zone}{row.area > 0 ? ` · ${row.area} m²` : ""}</td>
                  <td>{row.fecha ? new Date(`${row.fecha}T12:00:00`).toLocaleDateString(i18n.language === "en" ? "en-US" : "es-MX", { month: "short", year: "numeric" }) : "—"}</td>
                  <td>{formatMXN(row.price)}</td>
                  <td>{row.perM2 ? formatMXN(row.perM2) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
