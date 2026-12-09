import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { clampPlanPercent, groupUnitsByBlock, planPosition } from "../../lib/developments";

const STEP = 0.5;
const BIG_STEP = 2;
const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
const isPlaced = (unit) => Boolean(planPosition(unit));

// Ubicar los lotes sobre el plano de lotificación: se elige un lote (de inicio, el primero sin ubicar) y se hace clic en
// su lugar del plano; luego se elige solo el siguiente sin ubicar. Para mover uno, clic en su punto y clic en el lugar
// correcto. Con teclado: «Poner en el centro» y luego las flechas (Mayús = pasos grandes); Suprimir lo quita del plano.
// Las posiciones se guardan en % de la imagen (plan_x, plan_y), así valen a cualquier tamaño.
export default function SitePlanEditor({ image, units, onPlace }) {
  const { t } = useTranslation();
  const canvas = useRef(null);
  const picker = useRef(null);
  const markers = useRef(new Map());
  const [focusLot, setFocusLot] = useState(null);
  const ordered = useMemo(() => groupUnitsByBlock(units).flatMap((group) => group.units), [units]);
  const [current, setCurrent] = useState(() => (ordered.find((u) => !isPlaced(u)) || ordered[0])?.number || "");
  const selected = ordered.find((u) => u.number === current) || null;
  const placedCount = ordered.filter(isPlaced).length;

  // Si la lista de lotes cambia (se pegó otra) y el elegido ya no existe, se elige el primero sin ubicar.
  useEffect(() => {
    if (ordered.some((u) => u.number === current)) return;
    setCurrent((ordered.find((u) => !isPlaced(u)) || ordered[0])?.number || "");
  }, [ordered, current]);

  // Después de poner un lote en el centro (o moverlo con flechas) el foco queda en su punto, para seguir con las flechas.
  useEffect(() => {
    if (!focusLot) return;
    markers.current.get(focusLot)?.focus();
    setFocusLot(null);
  }, [focusLot, units]);

  const describe = (unit) =>
    [t("developments.unit.lotTitle", { lot: unit.lot ?? unit.number }), unit.block ? t("developments.unit.block", { block: unit.block }) : null].filter(Boolean).join(", ");

  const nextUnplaced = (after) => {
    const start = ordered.findIndex((u) => u.number === after);
    const rest = [...ordered.slice(start + 1), ...ordered.slice(0, Math.max(0, start))];
    return rest.find((u) => !isPlaced(u))?.number;
  };

  const placeAt = (event) => {
    if (!selected || !canvas.current) return;
    const rect = canvas.current.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const position = {
      plan_x: clampPlanPercent(((event.clientX - rect.left) / rect.width) * 100),
      plan_y: clampPlanPercent(((event.clientY - rect.top) / rect.height) * 100),
    };
    const wasPlaced = isPlaced(selected);
    onPlace(selected.number, position);
    // Un lote nuevo en el plano pasa solo al siguiente sin ubicar; si solo se movió uno ya ubicado, se queda elegido.
    if (!wasPlaced) setCurrent(nextUnplaced(selected.number) || selected.number);
  };

  const onMarkerKey = (unit) => (event) => {
    const move = ARROWS[event.key];
    const position = planPosition(unit);
    if (move && position) {
      event.preventDefault();
      const step = event.shiftKey ? BIG_STEP : STEP;
      onPlace(unit.number, { plan_x: clampPlanPercent(position.plan_x + move[0] * step), plan_y: clampPlanPercent(position.plan_y + move[1] * step) });
      setFocusLot(unit.number);
    } else if (event.key === "Delete" || event.key === "Backspace") {
      event.preventDefault();
      onPlace(unit.number, null);
      setCurrent(unit.number);
      picker.current?.focus();
    }
  };

  const center = () => {
    if (!selected) return;
    onPlace(selected.number, { plan_x: 50, plan_y: 50 });
    setFocusLot(selected.number);
  };

  return (
    <div className="dev-plan-editor">
      <div className="dev-plan-editor__bar">
        <div className="form-field">
          <label htmlFor="dev-plan-lot">{t("developments.admin.plan.lot")}</label>
          <select id="dev-plan-lot" ref={picker} value={current} onChange={(e) => setCurrent(e.target.value)}>
            {ordered.map((unit) => (
              <option key={unit.number} value={unit.number}>
                {describe(unit)}
                {isPlaced(unit) ? ` · ${t("developments.admin.plan.placedSuffix")}` : ""}
              </option>
            ))}
          </select>
        </div>
        <button type="button" className="btn btn-outline btn-sm" onClick={center} disabled={!selected}>
          {t("developments.admin.plan.center")}
        </button>
        <button type="button" className="btn btn-outline btn-sm" onClick={() => selected && onPlace(selected.number, null)} disabled={!selected || !isPlaced(selected)}>
          {t("developments.admin.plan.remove")}
        </button>
        <span className="dev-plan-editor__count" role="status">
          {t("developments.admin.plan.count", { placed: placedCount, total: ordered.length })}
        </span>
      </div>

      <div className="dev-plan-editor__scroll">
        <div ref={canvas} className={`dev-plan-editor__canvas ${selected ? "dev-plan-editor__canvas--placing" : ""}`} onClick={placeAt}>
          <img src={image} alt={t("developments.admin.plan.imageAlt")} className="dev-plan-editor__image" draggable={false} />
          {ordered.map((unit) => {
            const position = planPosition(unit);
            if (!position) return null;
            const active = unit.number === current;
            return (
              <button
                key={unit.number}
                ref={(node) => (node ? markers.current.set(unit.number, node) : markers.current.delete(unit.number))}
                type="button"
                className={`dev-plan-editor__lot dev-plan-editor__lot--${unit.status} ${active ? "dev-plan-editor__lot--active" : ""}`}
                style={{ left: `${position.plan_x}%`, top: `${position.plan_y}%` }}
                onClick={(event) => {
                  // Elegir un punto ya puesto no lo mueve: el siguiente clic en el plano es el que lo cambia de lugar.
                  event.stopPropagation();
                  setCurrent(unit.number);
                }}
                onKeyDown={onMarkerKey(unit)}
                aria-label={`${unit.number}: ${describe(unit)}${active ? `, ${t("developments.admin.plan.selected")}` : ""}`}
                aria-pressed={active}
                title={describe(unit)}
              >
                {unit.number}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
