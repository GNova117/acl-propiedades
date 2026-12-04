// Modo solo lectura (rol «Visita», ver supabase/migrations/0118): la base de datos es la barrera real —no deja escribir a
// esa cuenta ni llamando a la API directo—; esto solo hace que, si alguna pantalla intenta guardar algo, la persona vea un
// aviso claro en vez de un error técnico de permisos. Lo prende AuthContext al conocer el rol.
let active = false;

export const setReadOnlyMode = (value) => {
  active = Boolean(value);
};
export const isReadOnlyMode = () => active;

export class ReadOnlyError extends Error {
  constructor() {
    super("Tu cuenta es de solo lectura: puedes consultar el panel, pero no modificar nada.");
    this.name = "ReadOnlyError";
    this.code = "read_only";
  }
}

// Métodos de `db` que escriben, crean, borran o gastan servicios externos (correo, IA, comparables).
const WRITE_NAME = /^(add|create|update|delete|save|set|remove|rename|toggle|merge|link|unlink|claim|confirm|review|revoke|regenerate|log|mark|apply|upload|book|cancel|reschedule|react|register|submit|send|request(AdCopy|MarketComps|SketchToPlan))/;

// Lo propio de la cuenta (contraseña, verificación en dos pasos, dispositivos, reportes de error) no es «modificar el panel».
const OWN_ACCOUNT = new Set(["updatePassword", "removeMfa", "enrollMfa", "verifyMfa", "touchDevice", "signOutOtherDevices", "reportClientError", "reportUserProblem"]);

export const isWriteMethod = (name) => typeof name === "string" && WRITE_NAME.test(name) && !OWN_ACCOUNT.has(name);

// Envuelve el backend: con el modo prendido, los métodos de escritura rechazan con ReadOnlyError sin tocar nada.
export function guardBackend(backend) {
  const wrappers = new Map();
  return new Proxy(backend, {
    get(target, prop, receiver) {
      const value = Reflect.get(target, prop, receiver);
      if (typeof value !== "function" || !isWriteMethod(prop)) return value;
      if (!wrappers.has(prop)) {
        wrappers.set(prop, (...args) => (active ? Promise.reject(new ReadOnlyError()) : value.apply(receiver, args)));
      }
      return wrappers.get(prop);
    },
  });
}
