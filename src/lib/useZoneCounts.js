import { useEffect, useState } from "react";
import { db } from "./dataStore";

// 401: los conteos por zona para el filtro. Un solo pedido compartido por el buscador del inicio y el filtro del listado (se guarda un
// minuto); si falla o no hay datos, el selector de zona simplemente no muestra números.
const TTL_MS = 60_000;
let cached = null; // { at, promise }

export function loadZoneCounts() {
  if (!cached || Date.now() - cached.at > TTL_MS) {
    const promise = Promise.resolve()
      .then(() => db.getZoneCounts?.())
      .then((counts) => counts || null)
      .catch(() => null);
    cached = { at: Date.now(), promise };
  }
  return cached.promise;
}

export function useZoneCounts() {
  const [counts, setCounts] = useState(null);
  useEffect(() => {
    let active = true;
    loadZoneCounts().then((value) => active && setCounts(value));
    return () => {
      active = false;
    };
  }, []);
  return counts;
}
