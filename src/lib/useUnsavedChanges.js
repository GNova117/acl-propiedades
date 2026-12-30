import { useCallback, useContext, useEffect, useRef } from "react";
import { UNSAFE_NavigationContext } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { guardNavigation } from "./navigationGuard";
import { confirmDialog } from "./toast";

// Con un formulario a medias, pregunta antes de perderlo: al cerrar la pestaña o recargar, y al cambiar de pantalla (885).
// `value`: lo que el formulario tiene hoy; `ready`: ya cargó (en una edición, ya llegó el registro); `enabled`: apágalo mientras guarda.
// La referencia es lo que había la primera vez que estuvo listo; si `value` cambia respecto a eso, hay cambios sin guardar.
// Devuelve `markSaved()`: se llama al guardar, para que irse después no pregunte nada.
export function isDirty(baseline, value) {
  return baseline !== undefined && JSON.stringify(value) !== baseline;
}

// Cuántas pantallas vigilan ya su propio formulario: la red general del panel (useFormGuard) no pregunta encima de ellas.
let ownGuards = 0;
export const hasOwnFormGuard = () => ownGuards > 0;

export function useUnsavedChanges(value, { ready = true, enabled = true } = {}) {
  const baseline = useRef(undefined);
  if (ready && baseline.current === undefined) baseline.current = JSON.stringify(value);
  const latest = useRef(value);
  const active = useRef(false);
  latest.current = value;
  active.current = enabled && ready;
  const dirty = active.current && isDirty(baseline.current, value);

  const { navigator } = useContext(UNSAFE_NavigationContext);
  const { t } = useTranslation();

  useEffect(() => {
    ownGuards += 1;
    return () => {
      ownGuards -= 1;
    };
  }, []);

  useEffect(() => {
    if (!dirty) return undefined;
    const check = () => active.current && isDirty(baseline.current, latest.current);
    const onBeforeUnload = (event) => {
      if (!check()) return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    const release = guardNavigation({
      navigator,
      isDirty: check,
      ask: () => confirmDialog(t("unsaved.confirm"), { confirmLabel: t("unsaved.leave"), cancelLabel: t("unsaved.stay") }),
    });
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      release();
    };
  }, [dirty, navigator, t]);

  return useCallback(() => {
    baseline.current = JSON.stringify(latest.current);
  }, []);
}
