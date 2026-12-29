import { useEffect, useState } from "react";
import { db } from "./dataStore";

// Qué apartados de un solo tipo (terrenos, locales, naves) tiene sentido enlazar: se ocultan si el tipo está desactivado en
// /admin/zonas o si no hay ninguna publicada. Mientras no llegan los datos (o si fallan) no se oculta nada. La misma regla para el
// menú y el pie de página (610).
export function useSectionVisibility() {
  const [types, setTypes] = useState([]);
  const [counts, setCounts] = useState(null);
  useEffect(() => {
    db.getPropertyTypes().then(setTypes).catch(() => setTypes([]));
    db.getTypeCounts().then(setCounts).catch(() => setCounts(null));
  }, []);
  return (key) => {
    const type = types.find((pt) => pt.key === key);
    return (!type || type.active !== false) && (!counts || (counts[key] || 0) > 0);
  };
}
