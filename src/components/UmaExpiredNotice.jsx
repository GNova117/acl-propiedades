import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { db } from "../lib/dataStore";
import { UMA_KEY, isUmaExpired, normalizeUma } from "../lib/uma";

// 742: aviso en el inicio del panel cuando la UMA del simulador ya venció. Si la de fábrica sigue vigente no hace falta preguntar.
export default function UmaExpiredNotice() {
  const { t } = useTranslation();
  const [expired, setExpired] = useState(false);

  useEffect(() => {
    if (!isUmaExpired(normalizeUma(null))) return undefined;
    let active = true;
    Promise.resolve(db.getSiteSetting(UMA_KEY, { strict: true }))
      .then((saved) => active && setExpired(isUmaExpired(normalizeUma(saved))))
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  if (!expired) return null;
  return (
    <p className="card" role="alert">
      {t("umaSettings.dashboard")} <Link to="/admin/sitio">{t("umaSettings.dashboardLink")}</Link>
    </p>
  );
}
