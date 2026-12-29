import { useTranslation } from "react-i18next";
import Seo from "../components/Seo";
import { officeLegalVars } from "../lib/office";
import LegalIndex from "../components/LegalIndex";
import { legalAnchor } from "../lib/legalAnchor";
import "./Privacy.css";

export default function Privacy() {
  const { t } = useTranslation();
  // 516: domicilio, correo y teléfono salen de los datos de la oficina (editables en el panel), no de una copia en el texto.
  const sections = t("privacy.sections", { returnObjects: true, ...officeLegalVars() });

  return (
    <>
      <Seo title={t("privacy.title")} description={t("privacy.seoDescription")} />

      <div className="container privacy-page">
        <div className="section-heading" style={{ margin: "2.5rem auto 0.5rem" }}>
          <h1>{t("privacy.title")}</h1>
          <p>{t("privacy.intro")}</p>
        </div>
        <p className="privacy-page__updated">{t("privacy.updated")}</p>

        <LegalIndex sections={sections} />

        <div className="privacy-page__sections">
          {sections.map((section, i) => (
            <div className="card privacy-page__block" id={legalAnchor(i)} key={section.title}>
              <h2>{section.title}</h2>
              <p>{section.body}</p>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
