import { useTranslation } from "react-i18next";
import { BUYER_GUIDE } from "../lib/buyerGuide";
import "./GuidePreview.css";

// 755: la portada y dos páginas de muestra, con el texto real de la guía.
export default function GuidePreview() {
  const { t } = useTranslation();
  return (
    <div className="guide-preview" role="group" aria-label={t("buyerGuide.previewTitle")}>
      <div className="guide-preview__page guide-preview__page--cover" lang="es">
        <strong>{BUYER_GUIDE.title}</strong>
        <span>{BUYER_GUIDE.subtitle}</span>
        <span className="guide-preview__brand">ACL Propiedades</span>
      </div>
      {BUYER_GUIDE.sections.slice(0, 2).map((section) => (
        <div key={section.title} className="guide-preview__page" lang="es">
          <strong>{section.title}</strong>
          {(section.paragraphs || []).map((text) => (
            <p key={text}>{text}</p>
          ))}
          <ul>
            {(section.bullets || []).map((text) => (
              <li key={text}>{text}</li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
