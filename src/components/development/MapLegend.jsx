import { useTranslation } from "react-i18next";
import { UNIT_STATUSES } from "../../lib/developments";

// Leyenda de colores de los planos de disponibilidad. `premium` agrega la marca de «esquina o frente a área verde» con la
// forma que use ese plano (triángulo en la cuadrícula, punto en el plano de lotificación).
export default function MapLegend({ label, premium = null, variant = "grid" }) {
  const { t } = useTranslation();
  return (
    <ul className={`dev-map__legend dev-map__legend--${variant}`} aria-label={label}>
      {UNIT_STATUSES.map((status) => (
        <li key={status}>
          <span className={`dev-map__swatch dev-map__swatch--${status}`} aria-hidden="true" />
          {t(`developments.legend.${status}`)}
        </li>
      ))}
      {premium && (
        <li>
          <span className={`dev-map__swatch dev-map__swatch--${premium}`} aria-hidden="true" />
          {t("developments.legend.premium")}
        </li>
      )}
    </ul>
  );
}
