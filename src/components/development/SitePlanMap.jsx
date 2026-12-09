import { useTranslation } from "react-i18next";
import { planPosition } from "../../lib/developments";
import MapLegend from "./MapLegend";
import { lotText, modelNames } from "./lotText";
import "./development.css";

// Plano de lotificación de una privada: la imagen que da la constructora, con cada lote ubicado en ella como un punto de
// su color (disponible, apartado, vendido) y su número; tocarlo abre su ficha, igual que en la cuadrícula por manzana.
// Las posiciones están en % de la imagen, así que los puntos quedan en su lugar a cualquier ancho. En el teléfono el plano
// conserva un ancho mínimo y se desliza de lado, para que cada punto siga siendo fácil de tocar.
// Con `highlight` (el número de un lote) el plano es solo de consulta: sin botones, con ese lote resaltado (ficha del lote).
export default function SitePlanMap({ development, selected, onSelect, highlight = null }) {
  const { t } = useTranslation();
  const units = development.units || [];
  const placed = units.map((unit) => ({ unit, position: planPosition(unit) })).filter((p) => p.position);
  const modelName = modelNames(development);
  const alt = t("developments.plan.imageAlt", { name: development.name });

  if (highlight != null) {
    const target = placed.find((p) => p.unit.number === highlight);
    if (!target) return null;
    const { lot, block } = target.unit;
    const whereAlt = t("developments.plan.whereAlt", { lot, block, name: development.name, context: block ? "block" : undefined });
    return (
      <div className="dev-plan dev-plan--mini">
        <div className="dev-plan__canvas">
          <img src={development.site_plan} alt={whereAlt} className="dev-plan__image" draggable={false} />
          {placed.map(({ unit, position }) => (
            <span
              key={unit.number}
              aria-hidden="true"
              className={`dev-plan__lot dev-plan__lot--dot dev-plan__lot--${unit.status} ${unit.number === highlight ? "dev-plan__lot--here" : ""}`}
              style={{ left: `${position.plan_x}%`, top: `${position.plan_y}%` }}
            />
          ))}
        </div>
      </div>
    );
  }

  const missing = units.length - placed.length;
  const hasPremium = placed.some(({ unit }) => unit.corner || unit.green_area);

  return (
    <div className="dev-plan">
      <MapLegend label={t("developments.sections.availability", { context: "plano" })} premium={hasPremium ? "premium-dot" : null} variant="plan" />
      <div className="dev-plan__scroll">
        <div className="dev-plan__canvas">
          <img src={development.site_plan} alt={alt} className="dev-plan__image" draggable={false} decoding="async" />
          {placed.map(({ unit, position }) => {
            const { label, tooltip, premium } = lotText(t, unit, modelName);
            return (
              <button
                key={unit.number}
                type="button"
                className={`dev-plan__lot dev-plan__lot--${unit.status} ${premium ? "dev-plan__lot--premium" : ""} ${selected === unit.number ? "dev-plan__lot--selected" : ""}`}
                style={{ left: `${position.plan_x}%`, top: `${position.plan_y}%` }}
                onClick={() => onSelect(unit.number)}
                aria-label={label}
                title={tooltip}
              >
                {unit.lot}
              </button>
            );
          })}
        </div>
      </div>
      <p className="dev-plan__hint">{t("developments.plan.scrollHint")}</p>
      {missing > 0 && <p className="dev-plan__missing">{t("developments.plan.missing", { count: missing })}</p>}
    </div>
  );
}
