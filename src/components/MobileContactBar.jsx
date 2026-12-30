import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { OFFICE_WHATSAPP } from "../lib/office";
import "./MobileContactBar.css";
import WhatsAppIcon from "./icons/WhatsAppIcon";
import { propertyPath } from "../lib/propertyUrl.js";
import { siteOrigin } from "../lib/site";

export const OPEN_SCHEDULE_EVENT = "acl:open-schedule-visit";
export const SCHEDULE_TARGET_ID = "agendar-visita";
export const OPEN_CHAT_EVENT = "acl:open-chat";
const BAR_HEIGHT = 80; // alto de la barra con su margen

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

  // 672: en la primera pantalla la barra tapaba el precio. Se quita solo mientras caería encima de él.
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    const check = () => {
      const price = document.querySelector(".property-detail__price");
      if (!price) return setHidden(false);
      const { top, bottom } = price.getBoundingClientRect();
      return setHidden(top < window.innerHeight && bottom > window.innerHeight - BAR_HEIGHT);
    };
    check();
    window.addEventListener("scroll", check, { passive: true });
    window.addEventListener("resize", check);
    // La ficha cambia de alto al llegar fotos y datos sin que nadie se desplace.
    const resize = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(check);
    resize?.observe(document.body);
    return () => {
      window.removeEventListener("scroll", check);
      window.removeEventListener("resize", check);
      resize?.disconnect();
    };
  }, [property?.id]);

  const propertyText = () => {
    const label = property.code ? `${property.title.trim()} (${property.code})` : property.title.trim();
    return `${t("mobileBar.whatsappText", { property: label })}\n${siteOrigin()}${propertyPath(property)}`;
  };
  // Sin propiedad ni texto propio, el WhatsApp de la oficina se abre sin mensaje escrito.
  const text = whatsappText ?? (property ? propertyText() : "");
  const whatsappUrl = `https://wa.me/${OFFICE_WHATSAPP}${text ? `?text=${encodeURIComponent(text)}` : ""}`;

  const handleSchedule = () => {
    if (onSchedule) return onSchedule();
    window.dispatchEvent(new Event(OPEN_SCHEDULE_EVENT));
    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    document.getElementById(SCHEDULE_TARGET_ID)?.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
  };

  return (
    <div className={`mobile-contact-bar${hidden ? " is-hidden" : ""}`} role="region" aria-label={t("mobileBar.schedule")}>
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
