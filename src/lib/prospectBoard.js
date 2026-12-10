// Vista dividida del tablero de Prospectos en computadora (lista a la izquierda, ficha a la derecha). Funciones puras;
// AdminProspects solo conecta los eventos. (Arrastrar entre columnas ya vive en AdminProspects.)

import { PROSPECT_STAGES } from "./prospects";

// Orden de la lista compacta de la vista dividida: por etapa, como el tablero de izquierda a derecha, y dentro de cada una por
// nombre. No muta la lista recibida.
export function splitOrder(prospects) {
  return [...prospects].sort(
    (a, b) => PROSPECT_STAGES.indexOf(a.stage) - PROSPECT_STAGES.indexOf(b.stage) || String(a.name || "").localeCompare(String(b.name || ""), "es")
  );
}

// El prospecto que muestra la ficha: el elegido si sigue en la lista (un filtro puede esconderlo); si no, el primero; sin lista, null.
export function resolveSelected(ordered, selectedId) {
  if (ordered.length === 0) return null;
  return ordered.find((p) => p.id === selectedId) || ordered[0];
}
