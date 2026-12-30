import { useEffect, useRef } from "react";

let nextId = 0;

// Mientras `open`, el «Atrás» del celular cierra la ventana (visor de fotos) en vez de salir de la página: al abrirla se anota
// una entrada en el historial con la misma dirección y el mismo estado del router. Si se cierra con la × o con Escape, esa
// entrada se quita.
export function useBackToClose(open, onClose) {
  const close = useRef(onClose);
  close.current = onClose;
  const id = useRef(null);
  const pendingBack = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    clearTimeout(pendingBack.current); // StrictMode monta, desmonta y vuelve a montar: la entrada se reutiliza
    if (id.current === null || window.history.state?.aclOverlay !== id.current) {
      nextId += 1;
      id.current = `overlay-${Date.now()}-${nextId}`;
      window.history.pushState({ ...window.history.state, aclOverlay: id.current }, "");
    }
    const onPop = () => {
      if (window.history.state?.aclOverlay === id.current) return;
      id.current = null;
      close.current();
    };
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener("popstate", onPop);
      pendingBack.current = setTimeout(() => {
        if (id.current !== null && window.history.state?.aclOverlay === id.current) {
          id.current = null;
          window.history.back();
        }
      }, 0);
    };
  }, [open]);
}
