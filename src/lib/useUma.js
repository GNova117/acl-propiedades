import { useEffect, useState } from "react";
import { db } from "./dataStore";
import { UMA_KEY, normalizeUma } from "./uma";

// La UMA vigente en el sitio público: la de fábrica mientras llega (o si no se puede leer) la que capturó la oficina.
export function useUma() {
  const [uma, setUma] = useState(() => normalizeUma(null));
  useEffect(() => {
    let active = true;
    Promise.resolve(db.getSiteSetting(UMA_KEY))
      .then((saved) => active && setUma(normalizeUma(saved)))
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  return uma;
}
