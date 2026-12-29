import { useTranslation } from "react-i18next";
import EmptyState from "./EmptyState";

// No se pudo leer algo: se dice y se ofrece reintentar, en vez de mostrar «no hay nada» o los valores de fábrica
// (que al guardar pisarían los reales).
export default function LoadFailed({ onRetry, className = "" }) {
  const { t } = useTranslation();
  return (
    <div role="alert" className={className}>
      <EmptyState illustration="document" title={t("loadError.title")} text={t("loadError.text")}>
        <button type="button" className="btn btn-primary" onClick={onRetry}>
          {t("loadError.retry")}
        </button>
      </EmptyState>
    </div>
  );
}
