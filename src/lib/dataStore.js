import { isSupabaseConfigured } from "./supabaseClient";
import { supabaseBackend } from "./supabaseBackend";
import { guardBackend, isWriteMethod } from "./readOnlyMode";
import { shareReads } from "./sharedReads";

export { TYPE_FACTORS } from "./typeFactors";

// Con Supabase configurado (el sitio real) el backend de demostración (localStorage) y sus datos semilla con fotos NO se descargan: se
// importa solo cuando no hay base. Antes entraba siempre al paquete público (~200 kB).
//
// 566: sin `await` en el nivel del módulo. Antes este archivo esperaba aquí mismo a que bajara el backend de demostración; eso
// obligaba a repartir el código inicial en ~45 archivos chiquitos (si quedaba en uno solo, el backend de demostración y el
// código que lo esperaba se esperaban entre sí y la página no arrancaba). Ahora `dbReady` avisa cuándo está listo y main.jsx lo
// espera antes de pintar, igual que espera las traducciones. Con Supabase ya está listo desde el principio.
let localBackend = null;
export const dbReady = isSupabaseConfigured
  ? Promise.resolve()
  : import("./localBackend").then((module) => {
      localBackend = module.localBackend;
    });

// En modo demostración, `db` reenvía al backend local en cuanto llega (antes de eso nadie lo usa: la app aún no se pinta).
const demoBackend = new Proxy(
  {},
  {
    get: (_target, prop) => localBackend?.[prop],
    has: (_target, prop) => Boolean(localBackend) && prop in localBackend,
  },
);

const shared = shareReads(guardBackend(isSupabaseConfigured ? supabaseBackend : demoBackend), { isWrite: isWriteMethod });

export const db = shared.backend;

// Olvida las lecturas en camino (las siguientes salen nuevas): al llegar un cambio en tiempo real (lib/liveUpdates.js).
export const forgetSharedReads = shared.forget;
