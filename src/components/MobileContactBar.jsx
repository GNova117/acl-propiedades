import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { OFFICE_WHATSAPP } from "../lib/office";
import "./MobileContactBar.css";
import WhatsAppIcon from "./icons/WhatsAppIcon";
import { propertyPath } from "../lib/propertyUrl.js";
import { siteOrigin } from "../lib/site";

export const OPEN_SCHEDULE_EVENT = "acl:open-schedule-visit";
export const SCHEDULE_TARGET_ID = "agendar-visita";
export const OPEN_CHAT_EVENT = "acl:open-chat";

// Barra fija al pie de la ficha de propiedad en pantallas angostas, donde
// "Agendar visita" queda hasta el final de la página. "Agendar visita" baja
// hasta la tarjeta y la abre; "WhatsApp" abre el chat de la oficina con la
// propiedad ya mencionada (los datos del asesor no se publican en la ficha).
// 709: la ficha de un desarrollo usa la misma barra, con su propio texto de WhatsApp y lo que hace «Agendar visita».
export default function MobileContactBar({ property, whatsappText, onSchedule }) {
  const { t } = useTranslation();

  // El botón flotante del chatbot ocupa la misma esquina: mientras la barra
  // está en pantalla se sube (ver MobileContactBar.css).
  useEffect(() => {
    document.body.classList.add("has-mobile-bar");
    return () => document.body.classList.remove("has-mobile-bar");
  }, []);

  const propertyText = () => {
    const label = property.code ? `${property.title.trim()} (${property.code})` : property.title.trim();
    return `${t("mobileBar.whatsappText", { property: label })}\n${siteOrigin()}${propertyPath(property)}`;
  };
  const text = whatsappText ?? propertyText();
  const whatsappUrl = `https://wa.me/${OFFICE_WHATSAPP}?text=${encodeURIComponent(text)}`;

  const handleSchedule = () => {
    if (onSchedule) return onSchedule();
    window.dispatchEvent(new Event(OPEN_SCHEDULE_EVENT));
    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    document.getElementById(SCHEDULE_TARGET_ID)?.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
  };

  return (
    <div className="mobile-contact-bar" role="region" aria-label={t("mobileBar.schedule")}>
      <button type="button" className="btn btn-primary mobile-contact-bar__schedule" onClick={handleSchedule}>
        {t("mobileBar.schedule")}
      </button>
      <a className="btn btn-outline mobile-contact-bar__whatsapp" href={whatsappUrl} target="_blank" rel="noopener noreferrer">
        <WhatsAppIcon size={18} />
        <span className="mobile-contact-bar__label">{t("mobileBar.whatsapp")}</span>
      </a>
      <button type="button" className="btn btn-outline mobile-contact-bar__chat" onClick={() => window.dispatchEvent(new Event(OPEN_CHAT_EVENT))}>
        {t("mobileBar.chat")}
      </button>
    </div>
  );
}
