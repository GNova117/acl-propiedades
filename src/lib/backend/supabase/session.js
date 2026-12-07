// Backend con Supabase: lo de la sesión que tiene que responder al instante (sin esperar a bajar nada). Se junta en
// supabaseBackend.js. Lo demás de la cuenta y del panel está en admin.js, que se baja solo al usarse (519).
import { supabase } from "../../supabaseClient";

export const sessionMethods = {
  mode: "supabase",

  // El callback recibe (sesión, evento): el evento distingue, p. ej., INITIAL_SESSION de SIGNED_OUT.
  onAuthStateChange(callback) {
    const { data } = supabase.auth.onAuthStateChange((event, session) => callback(session, event));
    return () => data.subscription.unsubscribe();
  },
};
