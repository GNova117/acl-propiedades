import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import Logo from "./Logo";
import "./LoadingScreen.css";

// `continued`: ya se veía la pantalla de arranque del HTML (538) con el mismo logo; el logo no vuelve a aparecer desde cero.
// `duration`: cuánto le queda en pantalla (ms), contando los `fadeMs` finales en que se desvanece (ver main.jsx).
export default function LoadingScreen({ continued = false, duration = 1500, fadeMs = 400 }) {
  const { t } = useTranslation();
  const [visible, setVisible] = useState(true);
  const [fadeOut, setFadeOut] = useState(false);

  useEffect(() => {
    const fadeTimer = setTimeout(() => setFadeOut(true), Math.max(0, duration - fadeMs));
    const removeTimer = setTimeout(() => setVisible(false), duration);
    return () => {
      clearTimeout(fadeTimer);
      clearTimeout(removeTimer);
    };
  }, [duration, fadeMs]);

  if (!visible) return null;

  return (
    <div className={`loading-screen ${continued ? "loading-screen--continued" : ""} ${fadeOut ? "loading-screen--out" : ""}`} role="status" aria-live="polite">
      <div className="loading-screen__content">
        <Logo size="lg" />
        <span className="visually-hidden">{t("a11y.loadingSite")}</span>
      </div>
    </div>
  );
}
