import { useTranslation } from "react-i18next";
import Seo from "../components/Seo";
import "./Privacy.css";

export default function Rights() {
  const { t } = useTranslation();
  const items = t("rights.items", { returnObjects: true });

  return (
    <>
      {/* 531: la introducción completa (326 caracteres) se cortaba en Google; la descripción va resumida. */}
      <Seo title={t("rights.title")} description={t("rights.seoDescription")} />

      <div className="container privacy-page">
        <div className="section-heading" style={{ margin: "2.5rem auto 0.5rem" }}>
          <h1>{t("rights.title")}</h1>
          <p>{t("rights.intro")}</p>
        </div>
        <p className="privacy-page__updated">{t("rights.footnote")}</p>

        <ol className="card privacy-page__block privacy-page__rights-list">
          {items.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ol>
      </div>
    </>
  );
}
