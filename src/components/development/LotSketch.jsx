import { useTranslation } from "react-i18next";

// 717: croquis del lote con sus medidas (frente abajo, sobre la calle), a escala entre sí.
export default function LotSketch({ front, depth }) {
  const { t } = useTranslation();
  const f = Number(front);
  const d = Number(depth);
  if (!(f > 0) || !(d > 0)) return null;
  const scale = 120 / Math.max(f, d);
  const w = Math.max(30, f * scale);
  const h = Math.max(30, d * scale);
  return (
    <svg className="dev-lot-sketch" viewBox={`0 0 ${w + 60} ${h + 44}`} width={(w + 60) * 1.2} role="img" aria-label={t("developments.unit.sketchAlt", { front: f, depth: d })}>
      <rect x="4" y="4" width={w} height={h} />
      <text x={4 + w / 2} y={h + 18} textAnchor="middle">
        {f} m
      </text>
      <text x={w + 12} y={4 + h / 2} dominantBaseline="middle">
        {d} m
      </text>
      <text x={4 + w / 2} y={h + 36} textAnchor="middle" className="dev-lot-sketch__street">
        {t("developments.unit.sketchStreet")}
      </text>
    </svg>
  );
}
