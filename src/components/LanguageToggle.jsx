import { useTranslation } from "react-i18next";
import { useLocation, useNavigate } from "react-router-dom";
import { withLanguage } from "../lib/publicNav";
import { ensureLanguage } from "../i18n";

export default function LanguageToggle() {
  const { t, i18n } = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();
  const isEnglish = i18n.language?.startsWith("en");

  // Se baja el idioma antes de cambiarlo (el inglés no viene en el paquete inicial): así no hay un instante en español.
  const toggle = async () => {
    const next = isEnglish ? "es" : "en";
    await ensureLanguage(next);
    i18n.changeLanguage(next);
    // 604: la dirección acompaña al idioma (al compartirla, la otra persona la recibe igual).
    const { pathname, search, hash, state } = location;
    if (!pathname.startsWith("/admin")) navigate(withLanguage(`${pathname}${search}${hash}`, next), { replace: true, state, preventScrollReset: true });
  };

  return (
    <button type="button" className="icon-toggle lang-toggle" onClick={toggle} aria-label={t(isEnglish ? "a11y.switchToSpanish" : "a11y.switchToEnglish")} title={t(isEnglish ? "a11y.switchToSpanish" : "a11y.switchToEnglish")}>
      {isEnglish ? "ES" : "EN"}
    </button>
  );
}
