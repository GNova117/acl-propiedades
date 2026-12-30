import { useState } from "react";
import { useTranslation } from "react-i18next";
import { OFFICE_WHATSAPP } from "../lib/office";

const REASONS = ["price", "photos", "sold", "other"];

// 689: reportar un dato mal sin salir de la ficha: se elige qué pasa y se manda por WhatsApp a la oficina (no se guarda nada).
export default function ReportListingError({ code, url }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <span className="report-error">
      <button type="button" className="property-detail__report" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        {t("detail.reportError")}
      </button>
      {open && (
        <span className="report-error__options" role="group" aria-label={t("detail.reportError")}>
          {REASONS.map((reason) => (
            <a
              key={reason}
              className="btn btn-outline btn-sm"
              href={`https://wa.me/${OFFICE_WHATSAPP}?text=${encodeURIComponent(t("detail.reportReasonMessage", { reason: t(`detail.reportReason.${reason}`), code, url }))}`}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setOpen(false)}
            >
              {t(`detail.reportReason.${reason}`)}
            </a>
          ))}
        </span>
      )}
    </span>
  );
}
