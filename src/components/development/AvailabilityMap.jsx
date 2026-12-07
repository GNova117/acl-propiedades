import { useTranslation } from "react-i18next";
import { groupUnitsByBlock, groupUnitsByFloor, isPrivada, UNIT_STATUSES } from "../../lib/developments";
import { formatArea, formatMXN } from "../../lib/format";
import "./development.css";

// Plano de disponibilidad: un cuadro por unidad, pintado según su estatus; tocar un cuadro abre su ficha.
// - Torre: la "fachada" — un renglón por piso (el más alto arriba) y un cuadro por departamento.
// - Privada: un renglón por manzana (1, 2, 3…) y un cuadro por lote; los lotes en esquina o frente a área verde llevan una
//   marca en la esquina del cuadro. Los renglones se acomodan solos al ancho, así una manzana de 14 lotes cabe en el teléfono.
export default function AvailabilityMap({ development, selected, onSelect }) {
  const { t } = useTranslation();
  const privada = isPrivada(development);
  const rows = privada
    ? groupUnitsByBlock(development.units || []).map(({ block, units }) => ({
        key: `b-${block}`,
        label: block ? t("developments.blockLabel", { block }) : t("developments.blockLabelNone"),
        units,
      }))
    : groupUnitsByFloor(development.units || []).map(({ floor, units }) => ({
        key: `f-${floor}`,
        label: t("developments.floorLabel", { floor }),
        units,
      }));
  const columns = Math.max(1, ...rows.map((r) => r.units.length));
  const modelName = new Map((development.models || []).map((m) => [m.key, m.name]));
  const hasPremium = privada && (development.units || []).some((u) => u.corner || u.green_area);

  return (
    <div className={`dev-map ${privada ? "dev-map--privada" : ""}`.trim()}>
      <ul className="dev-map__legend" aria-label={t("developments.sections.availability", { context: privada ? "privada" : undefined })}>
        {UNIT_STATUSES.map((status) => (
          <li key={status}>
            <span className={`dev-map__swatch dev-map__swatch--${status}`} aria-hidden="true" />
            {t(`developments.legend.${status}`)}
          </li>
        ))}
        {hasPremium && (
          <li>
            <span className="dev-map__swatch dev-map__swatch--premium" aria-hidden="true" />
            {t("developments.legend.premium")}
          </li>
        )}
      </ul>

      <div className="dev-map__building" style={{ "--dev-map-columns": columns }}>
        {rows.map(({ key, label, units }) => (
          <div key={key} className="dev-map__row">
            <span className="dev-map__floor">{label}</span>
            <div className="dev-map__cells">
              {units.map((unit) => {
                const span = privada ? 1 : Math.max(1, Math.floor(columns / units.length));
                const model = unit.model ? modelName.get(unit.model) || unit.model : t("developments.unit.landOnly");
                const status = t(`developments.legend.${unit.status}`);
                const price = formatMXN(unit.price);
                let label;
                let tooltip;
                if (privada) {
                  const where = unit.block ? t("developments.unit.block", { block: unit.block }) : null;
                  const extras = [
                    unit.land_m2 ? t("developments.unit.land", { area: formatArea(unit.land_m2) }) : null,
                    unit.corner ? t("developments.unit.corner") : null,
                    unit.green_area ? t("developments.unit.greenArea") : null,
                  ];
                  // El nombre accesible EMPIEZA con el texto que se ve en el botón («12 Modelo Encino»): si no, quien dicta
                  // «clic en 12» no lo puede activar (WCAG 2.5.3). El título largo (tooltip) conserva la frase completa.
                  label = [`${unit.lot} ${model}`, where, ...extras, status, price].filter(Boolean).join(", ");
                  tooltip = [t("developments.unit.lotTitle", { lot: unit.lot }), where, model, ...extras, status, price].filter(Boolean).join(", ");
                } else {
                  label = `${unit.number} ${model}, ${t("developments.unit.floor", { floor: unit.floor })}, ${status}, ${price}`;
                  tooltip = `${t("developments.unit.title", { number: unit.number })}, ${t("developments.unit.floor", { floor: unit.floor })}, ${model}, ${status}, ${price}`;
                }
                const premium = privada && (unit.corner || unit.green_area);
                return (
                  <button
                    key={unit.number}
                    type="button"
                    className={`dev-map__cell dev-map__cell--${unit.status} ${premium ? "dev-map__cell--premium" : ""} ${selected === unit.number ? "dev-map__cell--selected" : ""}`}
                    style={privada ? undefined : { gridColumn: `span ${span}` }}
                    onClick={() => onSelect(unit.number)}
                    aria-label={label}
                    title={tooltip}
                  >
                    <span className="dev-map__number">{privada ? unit.lot : unit.number}</span>
                    {/* Un espacio entre los dos textos: el nombre accesible empieza con «101 Modelo A», tal como se lee en el botón. */}
                    {" "}
                    <span className="dev-map__model">{model}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
