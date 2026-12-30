import { useTranslation } from "react-i18next";
import { OFFICE_WHATSAPP } from "../lib/office";
import { linkHelpUrl } from "../lib/linkHelp";

// La misma pantalla para todos los enlaces privados que ya no sirven o no cargaron: qué pasó, reintentar (si fue la conexión) y a
// quién escribir para que manden otro.
export default function LinkNotice({ title, text, onRetry, className = "" }) {
  const { t } = useTranslation();
  return (
    <div className={`card public-report__notice link-notice ${className}`.trim()}>
      <h1>{title}</h1>
      <p>{text}</p>
      <div className="link-notice__actions">
        {onRetry && (
          <button type="button" className="btn btn-primary" onClick={onRetry}>
            {t("loadError.retry")}
          </button>
        )}
        <a className="btn btn-outline" href={linkHelpUrl(OFFICE_WHATSAPP, t("linkHelp.newLinkMessage", { lng: "es" }))} target="_blank" rel="noopener noreferrer">
          {t("linkHelp.askNew")}
        </a>
      </div>
    </div>
  );
}
