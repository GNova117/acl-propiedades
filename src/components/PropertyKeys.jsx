import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { db } from "../lib/dataStore";
import { dateLocale } from "../lib/dateLocale";

// 968: las llaves de esta casa que siguen prestadas, según la bitácora de secretaría.
export default function PropertyKeys({ propertyId }) {
  const { t } = useTranslation();
  const [keys, setKeys] = useState([]);
  useEffect(() => {
    let cancelled = false;
    Promise.resolve(db.getSecretariaLog("keys"))
      .then((rows) => !cancelled && setKeys(rows.filter((k) => String(k.property_id) === String(propertyId) && !k.returned_at)))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [propertyId]);
  if (!keys.length) return null;
  return (
    <p className="form-hint" data-testid="property-keys">
      <Link to="/admin/secretaria">{t("secretaria.keysOfProperty")}</Link>{" "}
      {keys.map((k) => `${k.key_label} (${k.receiver_name}, ${new Date(k.logged_at).toLocaleDateString(dateLocale(), { day: "numeric", month: "short" })})`).join(" · ")}
    </p>
  );
}
