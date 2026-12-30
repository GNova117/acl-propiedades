import { useTranslation } from "react-i18next";
import { formatMXN, propertyTypeLabel } from "../lib/format";
import "./ZoneStats.css";

// Franja de mercado de la página de una ciudad (/propiedades/zona/:ciudad):
// cuántas propiedades hay y cuánto cuesta lo típico. Viene de
// cityMarketSummary(); sin resumen (ciudad sin propiedades) no se pinta.
// 554: mientras llegan los datos (`loading`) se pinta la franja vacía con su altura: antes aparecía después (82 px) y empujaba
// hacia abajo el listado que ya se estaba viendo.
const PLACEHOLDER_ITEMS = 4;

export default function ZoneStats({ summary, city, loading = false }) {
  const { t } = useTranslation();
  if (loading) {
    return (
      <div className="zone-stats zone-stats--loading" aria-hidden="true">
        <ul>
          {Array.from({ length: PLACEHOLDER_ITEMS }, (_, index) => (
            <li key={index}>
              <strong>&nbsp;</strong>
              <span>&nbsp;</span>
            </li>
          ))}
        </ul>
      </div>
    );
  }
  if (!summary) return null;

  const items = [
    { value: summary.available, label: t("zoneStats.available", { count: summary.available }) },
    ...(summary.priceByType || []).slice(0, 2).map(({ type, price }) => ({ value: formatMXN(price), label: t("zoneStats.medianPriceOf", { type: propertyTypeLabel(t, type) }) })),
    summary.casaPerM2 && { value: formatMXN(summary.casaPerM2), label: t("zoneStats.casaPerM2") },
    summary.departamentoPerM2 && { value: formatMXN(summary.departamentoPerM2), label: t("zoneStats.departamentoPerM2") },
  ].filter(Boolean);

  return (
    <section className="zone-stats" aria-label={t("zoneStats.title", { city })}>
      <ul>
        {items.map((item) => (
          <li key={item.label}>
            <strong>{item.value}</strong>
            <span>{item.label}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
