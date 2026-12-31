import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useAuth } from "../context/useAuth.js";

// La cuenta entra al panel pero no está ligada a ningún asesor: se explica y, si puede dar accesos, se le lleva a ligarla.
export default function NotLinked() {
  const { t } = useTranslation();
  const { hasSection } = useAuth();
  return (
    <div className="empty-state">
      <p>{t("accessControl.notLinked")}</p>
      {hasSection("roles") ? (
        <Link to="/admin/roles" className="btn btn-outline">
          {t("accessControl.linkAccount")}
        </Link>
      ) : (
        <p className="form-hint">{t("accessControl.askToLink")}</p>
      )}
    </div>
  );
}
