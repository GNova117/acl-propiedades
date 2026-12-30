import { useMemo } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import Seo from "../components/Seo";
import { faqJsonLd } from "../lib/structuredData";

// 883: las dudas que más se repiten, juntas. Las respuestas salen de lo que ya dicen la guía del comprador y el resto del sitio.
const ITEMS = [
  ["gastos", "/comparar-creditos", "nav.compareCredits"],
  ["documentos", "/guia-del-comprador", "nav.buyerGuide"],
  ["tiempos"],
  ["creditos", "/comparar-creditos", "nav.compareCredits"],
  ["revisar", "/guia-del-comprador", "nav.buyerGuide"],
  ["visita", "/propiedades", "nav.properties"],
  ["vender", "/vende-tu-casa", "nav.sellHome"],
];

export default function Faq() {
  const { t } = useTranslation();
  const jsonLd = useMemo(() => faqJsonLd(ITEMS.map(([key]) => [t(`faqPage.items.${key}.q`), t(`faqPage.items.${key}.a`)])), [t]);
  return (
    <>
      <Seo title={t("faqPage.title")} description={t("faqPage.seoDescription")} jsonLd={jsonLd} />
      <section className="section">
        <div className="container legal-page">
          <div className="section-heading">
            <h1>{t("faqPage.title")}</h1>
            <p>{t("faqPage.subtitle")}</p>
          </div>
          {ITEMS.map(([key, to, label]) => (
            <details key={key} className="card faq-item">
              <summary>{t(`faqPage.items.${key}.q`)}</summary>
              <p>{t(`faqPage.items.${key}.a`)}</p>
              {to && (
                <p>
                  <Link to={to}>{t(label)}</Link>
                </p>
              )}
            </details>
          ))}
          <p>
            <Link className="btn btn-primary" to="/contacto">{t("faqPage.more")}</Link>
          </p>
        </div>
      </section>
    </>
  );
}
