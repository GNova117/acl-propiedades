// Pregunta antes de cambiar de pantalla dentro del sitio (menú, enlaces, «Cancelar», «Atrás») cuando hay algo sin guardar.
// El sitio usa <BrowserRouter>, que no trae bloqueo de navegación: se envuelven `push` y `replace` del historial del router y
// se atiende «Atrás»/«Adelante» antes que él. `isDirty()` se consulta en el momento de salir; `ask()` devuelve una promesa
// con lo que contestó la persona. Devuelve la función que quita todo.
const ALWAYS_ALLOWED = ["/admin/login"]; // sin sesión ya no hay formulario al que volver

// «Atrás»: el oyente se registra una sola vez al arrancar (main.jsx), antes que el del router. En `window` los oyentes corren
// en el orden en que se registraron, aunque sean de captura: uno puesto después llega cuando el router ya cambió de pantalla.
let backHandler = null;
export function watchBack(win = window) {
  win.addEventListener("popstate", (event) => backHandler?.(event));
}

export function guardNavigation({ navigator, isDirty, ask, win = window }) {
  const here = () => win.location.pathname;
  const formPath = here();
  const targetPath = (to) => (typeof to === "string" ? to.split(/[?#]/)[0] : to?.pathname);
  const stays = (to) => {
    const path = targetPath(to);
    return !path || path === formPath || ALWAYS_ALLOWED.includes(path);
  };

  let index = win.history.state?.idx; // posición del formulario en el historial (la anota el router)
  let asking = false;
  const { push, replace } = navigator;
  const wrap = (original) => (to, ...rest) => {
    const go = () => {
      original.call(navigator, to, ...rest);
      index = win.history.state?.idx;
    };
    if (!isDirty() || stays(to)) return go();
    if (asking) return undefined;
    asking = true;
    ask().then((leave) => {
      asking = false;
      if (leave) go();
    });
    return undefined;
  };
  navigator.push = wrap(push);
  navigator.replace = wrap(replace);

  // «Atrás»: el navegador ya cambió de dirección; se regresa, se pregunta y, si la persona quiere salir, se vuelve a ir.
  let restoring = false;
  let leaving = false;
  const onPop = (event) => {
    if (restoring) {
      restoring = false;
      event.stopImmediatePropagation();
      return;
    }
    if (leaving) {
      leaving = false;
      return;
    }
    if (!isDirty() || here() === formPath || ALWAYS_ALLOWED.includes(here())) return;
    const delta = (win.history.state?.idx ?? NaN) - (index ?? NaN);
    if (!delta) return; // sin posición conocida no se puede regresar: se deja pasar
    event.stopImmediatePropagation();
    restoring = true;
    win.history.go(-delta);
    if (asking) return;
    asking = true;
    ask().then((leave) => {
      asking = false;
      if (!leave) return;
      leaving = true;
      win.history.go(delta);
    });
  };
  backHandler = onPop;

  return () => {
    navigator.push = push;
    navigator.replace = replace;
    if (backHandler === onPop) backHandler = null;
  };
}
