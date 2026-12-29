import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { db } from "../lib/dataStore";
import { dateLocale } from "../lib/dateLocale";
import { formatMXN } from "../lib/format";

// 971: cuánto costaba cada unidad y cuándo cambió.
export default function UnitPriceLog({ developmentId }) {
  const { t } = useTranslation();
  const [rows, setRows] = useState([]);
  useEffect(() => {
    Promise.resolve(db.getDevelopmentPriceLog(developmentId)).then(setRows).catch(() => {});
  }, [developmentId]);
  if (!rows.length) return null;
  return (
    <details className="card mt-5" data-testid="unit-price-log">
      <summary>{t("developments.admin.priceLog", { count: rows.length })}</summary>
      <ul>
        {rows.map((row) => (
          <li key={row.id}>
            {new Date(row.at).toLocaleDateString(dateLocale())} · {row.unit}: {formatMXN(Number(row.old_price))} → {formatMXN(Number(row.new_price))}
            {row.actor && <span className="form-hint"> ({row.actor})</span>}
          </li>
        ))}
      </ul>
    </details>
  );
}
