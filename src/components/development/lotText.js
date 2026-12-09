import { formatArea, formatMXN } from "../../lib/format";
import { isPrivada } from "../../lib/developments";

// Lo que se dice de un lote de una privada en los dos planos (cuadrícula por manzana y plano de lotificación), para que
// digan exactamente lo mismo:
// - `label`: nombre accesible. EMPIEZA con lo que se lee en el botón («12 Modelo Encino» en la cuadrícula, «12» en el
//   plano): si no, quien dicta «clic en 12» no lo puede activar (WCAG 2.5.3).
// - `tooltip`: la frase completa para el título al pasar el mouse.
// - `premium`: esquina o frente a área verde (lleva una marca en los dos planos).
export function lotText(t, unit, modelName) {
  const model = unit.model ? modelName.get(unit.model) || unit.model : t("developments.unit.landOnly");
  const status = t(`developments.legend.${unit.status}`);
  const price = formatMXN(unit.price);
  const where = [unit.block ? t("developments.unit.block", { block: unit.block }) : null, unit.section || null].filter(Boolean).join(", ") || null;
  const extras = [
    unit.land_m2 ? t("developments.unit.land", { area: formatArea(unit.land_m2) }) : null,
    unit.corner ? t("developments.unit.corner") : null,
    unit.green_area ? t("developments.unit.greenArea") : null,
  ];
  return {
    model,
    label: [`${unit.lot} ${model}`, where, ...extras, status, price].filter(Boolean).join(", "),
    tooltip: [t("developments.unit.lotTitle", { lot: unit.lot }), where, model, ...extras, status, price].filter(Boolean).join(", "),
    premium: Boolean(unit.corner || unit.green_area),
  };
}

export function modelNames(development) {
  return new Map((development.models || []).map((m) => [m.key, m.name]));
}

// Cómo se nombra una unidad fuera de la página del desarrollo (Mi día, apartados): «Depto. 801» o «Lote 12, Manzana 3».
export function unitName(t, development, unitNumber) {
  if (!isPrivada(development)) return t("developments.unit.title", { number: unitNumber });
  const unit = development?.units?.find((u) => u.number === unitNumber);
  return [t("developments.unit.lotTitle", { lot: unit?.lot ?? unitNumber }), unit?.block ? t("developments.unit.block", { block: unit.block }) : null].filter(Boolean).join(", ");
}
