import { useTranslation } from "react-i18next";
import { formatMXN } from "../lib/format";
import { normalizeOperation } from "../lib/operationType";
import { queries } from "../lib/queries";
import { useQuery } from "../lib/useQuery";

// 958: mientras se captura el precio, cuánto sale por metro y cómo queda contra las de la misma colonia y operación.
export default function PriceContext({ price, area, zone, operation, excludeId }) {
  const { t } = useTranslation();
  const properties = useQuery(queries.properties).data ?? [];
  if (!(Number(price) > 0) || !(Number(area) > 0)) return null;
  const mine = Number(price) / Number(area);
  const others = properties
    .filter((p) => p.id !== excludeId && !p.archived_at && p.zone === zone && normalizeOperation(p.operation_type) === normalizeOperation(operation) && p.price > 0 && p.area_m2 > 0)
    .map((p) => p.price / p.area_m2)
    .sort((a, b) => a - b);
  const mid = others.length ? (others[(others.length - 1) >> 1] + others[others.length >> 1]) / 2 : 0;
  return (
    <span className="form-hint">
      {t("propertyForm.pricePerM2", { value: formatMXN(Math.round(mine)) })}
      {mid > 0 && ` · ${t("propertyForm.zoneMedian", { value: formatMXN(Math.round(mid)), count: others.length, pct: `${mine >= mid ? "+" : ""}${Math.round((mine / mid - 1) * 100)}` })}`}
    </span>
  );
}
