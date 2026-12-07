import { useEffect, useState } from "react";
import { db } from "./dataStore";
import { resolveSession } from "./authStartup";

// ¿Hay una sesión de personal abierta en este navegador? Se pregunta SOLO cuando hace falta (`enabled`), por ejemplo al abrir
// una propiedad desactivada: el sitio público ya no arranca el proveedor de sesión (AuthProvider vive solo en el panel), así que
// cada visitante se ahorra inicializar Supabase Auth sin necesitarlo. → { has, checking }
export function useHasSession(enabled) {
  const [state, setState] = useState({ has: false, checking: Boolean(enabled) });
  useEffect(() => {
    if (!enabled) {
      setState({ has: false, checking: false });
      return undefined;
    }
    let cancelled = false;
    setState((prev) => ({ ...prev, checking: true }));
    resolveSession(db)
      .then(({ session }) => !cancelled && setState({ has: Boolean(session), checking: false }))
      .catch(() => !cancelled && setState({ has: false, checking: false }));
    return () => {
      cancelled = true;
    };
  }, [enabled]);
  return state;
}

// ¿Quedó guardada en este navegador una sesión del panel? Solo mira el almacenamiento (no arranca Supabase Auth): sirve para
// decidir si vale la pena preguntar con `useHasSession`. Supabase guarda la sesión como `sb-<proyecto>-auth-token`; el modo
// demostración, como `acl_local_session`. Para mostrar u ocultar herramientas del asesor, no para dar permisos.
export function hasStoredPanelSession(storage = typeof window !== "undefined" ? window.localStorage : null) {
  try {
    if (!storage) return false;
    if (storage.getItem("acl_local_session")) return true;
    for (let i = 0; i < storage.length; i += 1) {
      const key = storage.key(i);
      if (key && key.startsWith("sb-") && key.endsWith("-auth-token")) return true;
    }
  } catch {
    /* almacenamiento bloqueado: se trata como visitante */
  }
  return false;
}
