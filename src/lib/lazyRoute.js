import { lazy } from "react";

// 558: un `React.lazy` que se puede bajar antes de pintarlo (`Componente.preload()`). Si ya bajó cuando React lo pinta, se le
// entrega en el acto (un «then» que responde enseguida) y React no suspende: no muestra «cargando» ni espera los 300 ms que se
// toma siempre antes de quitarlo. Si todavía no baja, se comporta como un lazy normal.
export function lazyRoute(load) {
  let loaded = null;
  let pending = null;
  const preload = () => {
    pending ||= load().then(
      (module) => {
        loaded = module;
        return module;
      },
      (error) => {
        pending = null; // se reintenta la próxima vez
        throw error;
      },
    );
    return pending;
  };
  const Component = lazy(() => (loaded ? { then: (resolve) => resolve(loaded) } : preload()));
  Component.preload = preload;
  return Component;
}
