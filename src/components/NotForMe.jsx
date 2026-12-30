import { useTranslation } from "react-i18next";
import { OFFICE_WHATSAPP } from "../lib/office";
import { linkHelpUrl } from "../lib/linkHelp";

// Para quien recibe por error un enlace con datos de otra persona. El mensaje no lleva el enlace.
export default function NotForMe() {
  const { t } = useTranslation();
  return (
    <p className="form-hint not-for-me">
      <a href={linkHelpUrl(OFFICE_WHATSAPP, t("linkHelp.notForMeMessage", { lng: "es" }))} target="_blank" rel="noopener noreferrer">
        {t("linkHelp.notForMe")}
      </a>
    </p>
  );
}
