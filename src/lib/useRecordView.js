import { useCallback, useEffect } from "react";
import { useSearchParams } from "react-router-dom";

// 1107: cada solicitud tiene su dirección (?vista=nueva | editar | <id>), así «Atrás» del navegador regresa a la lista
// y «Adelante» vuelve a lo que se estaba escribiendo, en vez de sacar del apartado.
export function useRecordView(current, open) {
  const [params, setParams] = useSearchParams();
  const view = params.get("vista") || "";
  const setView = useCallback((next, options) => setParams(next ? { vista: next } : {}, options), [setParams]);

  const isRecord = view !== "" && view !== "nueva" && view !== "editar";
  const missing = isRecord && current?.id !== view;
  useEffect(() => {
    if (missing) open(view);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [missing, view]);

  let mode = "list";
  if (view === "nueva" || (view === "editar" && current)) mode = "form";
  else if (isRecord && !missing) mode = "read";
  return [mode, setView];
}
