import { useTranslation } from "react-i18next";
import { formatMXN } from "../lib/format";

// 979: cuánto va vendido por modelo y cuánto falta, para entregarlo a la constructora.
export default function SalesSummary({ units, models }) {
  const { t } = useTranslation();
  const rows = [...new Set(units.map((u) => u.model || ""))].map((key) => {
    const mine = units.filter((u) => (u.model || "") === key);
    const count = (status) => mine.filter((u) => u.status === status).length;
    return {
      key,
      name: key ? models.find((m) => m.key === key)?.name || key : t("developments.unit.landOnly"),
      total: mine.length,
      sold: count("vendida"),
      reserved: count("apartada"),
      available: count("disponible"),
      value: mine.filter((u) => u.status === "disponible").reduce((sum, u) => sum + (Number(u.price) || 0), 0),
    };
  });
  const columns = ["model", "total", "sold", "reserved", "available", "value"];
  return (
    <details className="dev-admin-units">
      <summary>{t("developments.admin.sales.title")}</summary>
      <div className="dev-admin-units__scroll">
        <table className="dev-admin-table">
          <thead>
            <tr>{columns.map((c) => <th key={c}>{t(`developments.admin.sales.${c}`)}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key}>
                <td>{r.name}</td>
                <td>{r.total}</td>
                <td>{r.sold}</td>
                <td>{r.reserved}</td>
                <td>{r.available}</td>
                <td>{formatMXN(r.value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
