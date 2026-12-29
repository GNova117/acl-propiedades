import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useInstallPrompt } from "../lib/useInstallPrompt";

// Botón «INSTALAR CRM» del panel. Si el navegador puede instalarla en este momento, abre su ventana; si no (iPhone, Safari, Firefox
// o porque ya se ofreció), lleva a /admin/descargar, donde están los pasos de cada dispositivo. No sale dentro de la app instalada.
export default function InstallAppButton() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { canPrompt, installed, install } = useInstallPrompt();
  if (installed) return null;
  return (
    <button type="button" className="btn btn-primary btn-sm install-crm" onClick={() => (canPrompt ? install() : navigate("/admin/descargar"))}>
      {t("installApp.button")}
    </button>
  );
}
