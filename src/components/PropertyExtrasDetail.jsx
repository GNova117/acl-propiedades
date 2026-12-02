import { useTranslation } from "react-i18next";
import { creditsOf } from "../lib/propertyExtras";
import { extraDetailRows } from "../lib/propertyExtrasRows";

export default function PropertyExtrasDetail({ property }) {
  const { t, i18n } = useTranslation();
  const rows = extraDetailRows(property, t, i18n.language);
  const credits = property.operation_type === "renta" ? [] : creditsOf(property);
  if (rows.length === 0 && credits.length === 0) return null;
  return (
    <section data-testid="property-extras-detail">
      <h2>{t("propertyExtras.detailTitle")}</h2>
      {rows.length > 0 && (
        <ul className="property-detail__specs">
          {rows.map(([label, value]) => (
            <li key={label}><strong>{label}:</strong> {value}</li>
          ))}
        </ul>
      )}
      {credits.length > 0 && (
        <p className="property-detail__credits">
          <strong>{t("propertyExtras.creditsAccepted")}:</strong>{" "}
          {credits.map((credit) => (
            <span key={credit} className="badge badge-success property-detail__credit">{t(`propertyExtras.credit.${credit}`)}</span>
          ))}
        </p>
      )}
    </section>
  );
}
