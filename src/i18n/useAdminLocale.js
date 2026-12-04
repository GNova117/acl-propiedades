import { useEffect, useState } from "react";
import { ensureAdminLocale } from "./index";

// `true` cuando ya están los textos del panel (español + idioma activo). Las pantallas de /admin no se pintan antes: así nunca
// aparece una llave cruda («admin.propertyForm.title») mientras se bajan.
export function useAdminLocale() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let active = true;
    ensureAdminLocale().then(() => active && setReady(true));
    return () => {
      active = false;
    };
  }, []);
  return ready;
}
