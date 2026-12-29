import { useContext, useEffect } from "react";
import { UNSAFE_NavigationContext } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { guardNavigation } from "./navigationGuard";
import { confirmDialog } from "./toast";
import { hasOwnFormGuard } from "./useUnsavedChanges";

// 886: red para todos los formularios del panel que no vigilan lo suyo (desarrollo, ajustes, gastos, visita, bitácora…). Si se
// escribió en un formulario con botón de guardar y sigue en pantalla sin enviarse, se pregunta antes de salir o cerrar.
// Un formulario que no es de captura se excluye con data-guard="off".
const RECHECK_MS = 1500;

export const isGuardable = (form) =>
  Boolean(form) && form.dataset.guard !== "off" && form.getAttribute("role") !== "search" && Boolean(form.querySelector('button:not([type]), [type="submit"]'));

export function useFormGuard() {
  const { navigator } = useContext(UNSAFE_NavigationContext);
  const { t } = useTranslation();

  useEffect(() => {
    let dirty = null;
    let release = null;
    let timer;
    const check = () => Boolean(dirty?.isConnected) && !hasOwnFormGuard();
    const drop = () => {
      dirty = null;
      release?.();
      release = null;
    };
    const mark = (form) => {
      if (dirty === form && release) return;
      drop();
      dirty = form;
      release = guardNavigation({
        navigator,
        isDirty: check,
        ask: () => confirmDialog(t("unsaved.confirm"), { confirmLabel: t("unsaved.leave"), cancelLabel: t("unsaved.stay") }),
      });
    };
    const onEdit = (event) => {
      const form = event.target.closest?.("form");
      if (event.isTrusted && isGuardable(form) && !hasOwnFormGuard()) mark(form);
    };
    const onSubmit = (event) => {
      const form = event.target;
      if (form !== dirty) return;
      drop();
      // Si el guardado falló y el formulario sigue con su aviso de error, lo escrito sigue sin guardar.
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (form.isConnected && form.querySelector('[role="alert"], .form-error')) mark(form);
      }, RECHECK_MS);
    };
    const onBeforeUnload = (event) => {
      if (!check()) return;
      event.preventDefault();
      event.returnValue = "";
    };
    document.addEventListener("input", onEdit, true);
    document.addEventListener("submit", onSubmit, true);
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("input", onEdit, true);
      document.removeEventListener("submit", onSubmit, true);
      window.removeEventListener("beforeunload", onBeforeUnload);
      drop();
    };
  }, [navigator, t]);
}
