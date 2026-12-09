import { useEffect } from "react";
import { useMap } from "react-leaflet";
import { useTranslation } from "react-i18next";

// 249: el contenedor de un mapa Leaflet recibe el foco del teclado (flechas = mover, +/− = acercar) pero no trae rol ni nombre,
// así que un lector de pantalla solo dice «grupo». Se le pone `role="region"` y una etiqueta que además explica cómo manejarlo.
// 540: los botones de acercar/alejar y el de capas de Leaflet traen su título en inglés («Zoom in», «Zoom out», «Layers»): se
// traducen aquí.
// Va como hijo de <MapContainer>.
export default function MapA11y({ label }) {
  const map = useMap();
  const { t } = useTranslation();
  const zoomIn = t("propertyMap.zoomIn");
  const zoomOut = t("propertyMap.zoomOut");
  const layers = t("propertyMap.layers");
  useEffect(() => {
    const el = map.getContainer();
    el.setAttribute("role", "region");
    el.setAttribute("aria-label", label);
    return () => {
      el.removeAttribute("aria-label");
      el.removeAttribute("role");
    };
  }, [map, label]);
  useEffect(() => {
    const el = map.getContainer();
    const apply = () => {
      for (const [selector, text] of [
        [".leaflet-control-zoom-in", zoomIn],
        [".leaflet-control-zoom-out", zoomOut],
        [".leaflet-control-layers-toggle", layers],
      ]) {
        const button = el.querySelector(selector);
        if (!button || button.getAttribute("title") === text) continue;
        button.setAttribute("title", text);
        button.setAttribute("aria-label", text);
      }
    };
    apply();
    // El control de capas puede agregarse después (va después de este componente, o se vuelve a crear al cambiar de idioma).
    const corner = el.querySelector(".leaflet-control-container");
    if (!corner || typeof MutationObserver === "undefined") return undefined;
    const observer = new MutationObserver(apply);
    observer.observe(corner, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [map, zoomIn, zoomOut, layers]);
  return null;
}
