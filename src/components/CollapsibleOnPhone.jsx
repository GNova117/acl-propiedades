import { useMediaQuery } from "../lib/useMediaQuery";
import "./CollapsibleOnPhone.css";

// 708: en el teléfono una sección larga se muestra plegada (se abre al tocar su título); en computadora, tal cual.
export default function CollapsibleOnPhone({ title, children }) {
  const phone = useMediaQuery("(max-width: 640px)");
  if (!phone) return children;
  return (
    <details className="phone-collapse">
      <summary>{title}</summary>
      {children}
    </details>
  );
}
