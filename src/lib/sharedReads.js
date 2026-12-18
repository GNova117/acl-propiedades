// 566: lecturas iguales que salen al mismo tiempo comparten UNA sola consulta.
//
// Una pantalla del panel se arma con varias piezas que piden sus datos por su cuenta: en el Panel principal, el tablero, las
// gráficas, «Pendientes de hoy» y la campana pedían cada una la lista de prospectos (4 consultas iguales a la vez), las
// propiedades (3), los mensajes (3), la agenda (3)… En el sitio público, el encabezado, el buscador y la página pedían los tipos
// de propiedad 2–4 veces. Con Supabase cada una es una ida y vuelta a la base.
//
// Aquí, si una lectura (`get…`) con los mismos argumentos ya va en camino, la segunda espera a esa misma en vez de salir otra
// vez. Solo mientras va en camino: en cuanto responde se olvida, y la siguiente lectura sale nueva (no es una caché: nunca se
// entrega algo que se pidió antes de que la persona hiciera algo). Además:
//   - cualquier escritura (`add…`, `update…`, `delete…`, … ver readOnlyMode.isWriteMethod) olvida lo que iba en camino, al
//     empezar y al terminar: lo que se lea después ya incluye el cambio;
//   - `forget()` hace lo mismo (lo llama el canal de cambios en tiempo real al llegar un aviso);
//   - cada quien recibe su propia copia de la lista (y de cada renglón): si una pieza ordena o cambia lo que recibió, a la otra
//     no le cambia nada, igual que antes, cuando cada una tenía su propia respuesta.
// Las lecturas con argumentos que no son datos simples (un archivo, una función) no se comparten.

const READ_NAME = /^get[A-Z]/;
// Lo de la sesión y los permisos se lee siempre directo: cambia al entrar o salir y lo consultan los guardias de las rutas.
// La contraseña del portal tampoco: depende del permiso de quien la pide y cada consulta queda registrada.
const NEVER_SHARED = new Set(["getCurrentSession", "getMfaStatus", "getMyAccess", "getAccess", "getClientPortalPassword"]);

const isPlainObject = (value) => value !== null && typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype;

function isPlainData(value, depth = 0) {
  if (value === null || value === undefined) return true;
  const type = typeof value;
  if (type === "string" || type === "number" || type === "boolean") return true;
  if (depth > 4) return false;
  if (Array.isArray(value)) return value.every((item) => isPlainData(item, depth + 1));
  if (isPlainObject(value)) return Object.values(value).every((item) => isPlainData(item, depth + 1));
  return false;
}

// Copia para quien la recibe: la lista y cada renglón (un nivel). Lo demás (números, texto, objetos de otra clase) tal cual.
export function copyResult(value) {
  if (Array.isArray(value)) return value.map((item) => (isPlainObject(item) ? { ...item } : Array.isArray(item) ? item.slice() : item));
  if (isPlainObject(value)) return { ...value };
  return value;
}

export function isSharedRead(name) {
  return typeof name === "string" && READ_NAME.test(name) && !NEVER_SHARED.has(name);
}

// backend → { backend: el mismo con las lecturas compartidas, forget, pendingCount }.
export function shareReads(backend, { isWrite }) {
  const inflight = new Map(); // "getX[args…]" → promesa en camino
  const wrappers = new Map();
  const forget = () => inflight.clear();

  const read = (name, method, receiver) => (...args) => {
    if (!isPlainData(args)) return method.apply(receiver, args);
    const key = `${name}${JSON.stringify(args)}`;
    let promise = inflight.get(key);
    if (!promise) {
      promise = Promise.resolve().then(() => method.apply(receiver, args));
      inflight.set(key, promise);
      const done = () => {
        if (inflight.get(key) === promise) inflight.delete(key);
      };
      promise.then(done, done);
    }
    return promise.then(copyResult);
  };

  const write = (method, receiver) => (...args) => {
    forget();
    const result = method.apply(receiver, args);
    if (result && typeof result.then === "function") result.then(forget, forget);
    return result;
  };

  const proxy = new Proxy(backend, {
    get(target, prop, receiver) {
      const value = Reflect.get(target, prop, receiver);
      if (typeof value !== "function" || typeof prop !== "string") return value;
      const kind = isSharedRead(prop) ? "read" : isWrite(prop) ? "write" : null;
      if (!kind) return value;
      // Se cachea por método: el mismo `db.getX` siempre es la misma función (las dependencias de los efectos no cambian).
      const cached = wrappers.get(prop);
      if (cached && cached.method === value) return cached.wrapper;
      const wrapper = kind === "read" ? read(prop, value, receiver) : write(value, receiver);
      wrappers.set(prop, { method: value, wrapper });
      return wrapper;
    },
  });

  return { backend: proxy, forget, pendingCount: () => inflight.size };
}
