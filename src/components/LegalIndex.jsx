import { useTranslation } from "react-i18next";

export const legalAnchor = (index) => `seccion-${index + 1}`;

// El índice de las páginas legales: son largas y así se llega directo a «derechos ARCO» o a «chat».
export default function LegalIndex({ sections }) {
  const { t } = useTranslation();
  return (
    <nav className="card privacy-page__index" aria-label={t("legal.index")}>
      <strong>{t("legal.index")}</strong>
      <ul>
        {sections.map((section, i) => (
          <li key={section.title}>
            <a href={`#${legalAnchor(i)}`}>{section.title}</a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
