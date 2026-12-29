import { dateLocale } from "../lib/dateLocale";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { formatMXN } from "../lib/format";
import { priceHistory, stepChartPath } from "../lib/priceHistory";
import "./PriceHistoryChart.css";

// 424: gráfica de escalones del precio de la propiedad a lo largo del tiempo (de la bitácora de cambios). Es un SVG con título y
// descripción para lectores de pantalla; la tabla de cambios de abajo sigue siendo el detalle accesible. Sin cambios de precio no se dibuja.
const WIDTH = 640;
const HEIGHT = 220;
const PAD = { padLeft: 74, padRight: 16, padTop: 16, padBottom: 34 };

const shortDate = (iso) => new Date(iso).toLocaleDateString(dateLocale(), { day: "numeric", month: "short", year: "2-digit" });

export default function PriceHistoryChart({ changes, property }) {
  const { t } = useTranslation();
  const { points, summary } = useMemo(() => priceHistory(changes, property), [changes, property]);
  const geometry = useMemo(() => stepChartPath(points, { width: WIDTH, height: HEIGHT, until: summary?.until, ...PAD }), [points, summary]);
  if (!summary) return null;

  const direction = summary.percent < 0 ? "down" : summary.percent > 0 ? "up" : "flat";
  const description = t(`priceHistory.summary.${direction}`, { from: formatMXN(summary.first), to: formatMXN(summary.last), percent: Math.abs(summary.percent), count: summary.changes });

  return (
    <section className="card price-history" aria-labelledby="price-history-title" data-testid="price-history">
      <h2 id="price-history-title">{t("priceHistory.title")}</h2>
      <p className="price-history__summary">{description}</p>
      <svg className="price-history__chart" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-labelledby="price-history-svg-title">
        <title id="price-history-svg-title">{t("priceHistory.chartTitle")}</title>
        {/* Líneas guía y precios del eje */}
        <line className="price-history__grid" x1={PAD.padLeft} x2={WIDTH - PAD.padRight} y1={PAD.padTop} y2={PAD.padTop} />
        <line className="price-history__grid" x1={PAD.padLeft} x2={WIDTH - PAD.padRight} y1={HEIGHT - PAD.padBottom} y2={HEIGHT - PAD.padBottom} />
        <text className="price-history__axis" x={PAD.padLeft - 8} y={PAD.padTop + 4} textAnchor="end">{formatMXN(geometry.yMax)}</text>
        <text className="price-history__axis" x={PAD.padLeft - 8} y={HEIGHT - PAD.padBottom + 4} textAnchor="end">{formatMXN(geometry.yMin)}</text>
        <text className="price-history__axis" x={PAD.padLeft} y={HEIGHT - 10}>{shortDate(points[0].at)}</text>
        <text className="price-history__axis" x={WIDTH - PAD.padRight} y={HEIGHT - 10} textAnchor="end">{shortDate(summary.until)}</text>
        <path className="price-history__line" d={geometry.path} fill="none" />
        {geometry.dots.map((dot) => (
          <circle key={dot.at} className="price-history__dot" cx={dot.x} cy={dot.y} r="4">
            <title>{`${shortDate(dot.at)}: ${formatMXN(dot.price)}`}</title>
          </circle>
        ))}
      </svg>
    </section>
  );
}
