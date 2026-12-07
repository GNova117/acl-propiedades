import { Fragment } from "react";
import { useTranslation } from "react-i18next";
import { groupBlocksBySection, groupUnitsByFloor, isPrivada } from "../../lib/developments";
import { formatMXN } from "../../lib/format";
import MapLegend from "./MapLegend";
import { lotText, modelNames } from "./lotText";
import "./development.css";

// Plano de disponibilidad: un cuadro por unidad, pintado según su estatus; tocar un cuadro abre su ficha.
// - Torre: la "fachada" — un renglón por piso (el más alto arriba) y un cuadro por departamento.
// - Privada: un renglón por manzana (1, 2, 3…) y un cuadro por lote; los lotes en esquina o frente a área verde llevan una
//   marca en la esquina del cuadro. Los renglones se acomodan solos al ancho, así una manzana de 14 lotes cabe en el teléfono.
//   Si los lotes traen etapa («Etapa 1», «Etapa 2»), las manzanas se agrupan bajo el título de su etapa.
//   (Si la privada trae su plano de lotificación, SitePlanMap muestra los mismos lotes sobre la imagen.)
export default function AvailabilityMap({ development, selected, onSelect }) {
  const { t } = useTranslation();
  const privada = isPrivada(development);
  const rows = privada
    ? groupBlocksBySection(development.units || []).flatMap(({ section, blocks }) =>
        blocks.map(({ block, units }, index) => ({
          key: `b-${section}-${block}`,
          label: block ? t("developments.blockLabel", { block }) : t("developments.blockLabelNone"),
          section: index === 0 ? section : "",
          units,
        })),
      )
    : groupUnitsByFloor(development.units || []).map(({ floor, units }) => ({
        key: `f-${floor}`,
        label: t("developments.floorLabel", { floor }),
        units,
      }));
  const columns = Math.max(1, ...rows.map((r) => r.units.length));
  const modelName = modelNames(development);
  const hasPremium = privada && (development.units || []).some((u) => u.corner || u.green_area);

  return (
    <div className={`dev-map ${privada ? "dev-map--privada" : ""}`.trim()}>
      <MapLegend label={t("developments.sections.availability", { context: privada ? "privada" : undefined })} premium={hasPremium ? "premium" : null} />

      <div className="dev-map__building" style={{ "--dev-map-columns": columns }}>
        {rows.map(({ key, label, section, units }) => (
          <Fragment key={key}>
            {section && <h3 className="dev-map__section">{section}</h3>}
            <div className="dev-map__row">
              <span className="dev-map__floor">{label}</span>
              <div className="dev-map__cells">
                {units.map((unit) => {
                  const span = privada ? 1 : Math.max(1, Math.floor(columns / units.length));
                  let model;
                  let name;
                  let tooltip;
                  let premium = false;
                  if (privada) {
                    ({ model, label: name, tooltip, premium } = lotText(t, unit, modelName));
                  } else {
                    model = modelName.get(unit.model) || unit.model;
                    const status = t(`developments.legend.${unit.status}`);
                    const price = formatMXN(unit.price);
                    // El nombre accesible empieza con lo que se lee en el botón («101 Modelo A»): WCAG 2.5.3.
                    name = `${unit.number} ${model}, ${t("developments.unit.floor", { floor: unit.floor })}, ${status}, ${price}`;
                    tooltip = `${t("developments.unit.title", { number: unit.number })}, ${t("developments.unit.floor", { floor: unit.floor })}, ${model}, ${status}, ${price}`;
                  }
                  return (
                    <button
                      key={unit.number}
                      type="button"
                      className={`dev-map__cell dev-map__cell--${unit.status} ${premium ? "dev-map__cell--premium" : ""} ${selected === unit.number ? "dev-map__cell--selected" : ""}`}
                      style={privada ? undefined : { gridColumn: `span ${span}` }}
                      onClick={() => onSelect(unit.number)}
                      aria-label={name}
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
          </Fragment>
        ))}
      </div>
    </div>
  );
}
