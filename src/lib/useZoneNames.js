import { useCallback, useRef, useState } from "react";
import { db } from "./dataStore";

// Nombres de las zonas para el buscador del inicio y los filtros del listado. Son más de 1600 y la mayoría de las visitas no
// toca ese campo: se piden la primera vez que alguien lo usa (`load`, al enfocarlo), no al abrir la página. Si falla (sin red),
// el siguiente intento vuelve a pedirlas; mientras tanto se puede escribir la zona a mano.
export function useZoneNames() {
  const [zones, setZones] = useState([]);
  const requested = useRef(false);
  const load = useCallback(() => {
    if (requested.current) return;
    requested.current = true;
    db.getZoneNames()
      .then(setZones)
      .catch(() => {
        requested.current = false;
      });
  }, []);
  return [zones, load];
}
