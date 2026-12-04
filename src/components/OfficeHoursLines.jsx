import { useSyncExternalStore } from "react";
import { useTranslation } from "react-i18next";
import { getOfficeVersion, subscribeOffice } from "../lib/office";
import { officeHoursLines } from "../lib/officeHours";

// Un renglón por turno del horario de la oficina («Lunes a viernes: 8:00 AM - 2:00 PM»). El horario se cambia desde el panel
// (/admin/sitio → Datos del negocio, auditoría 456): esto lo lee vigente y se vuelve a pintar si cambia.
export default function OfficeHoursLines({ className }) {
  const { t, i18n } = useTranslation();
  useSyncExternalStore(subscribeOffice, getOfficeVersion, getOfficeVersion);
  const locale = i18n.language?.slice(0, 2) === "en" ? "en" : "es";
  return officeHoursLines(locale, (from, to) => t("about.daysRange", { from, to })).map((line) => (
    <p key={`${line.from}-${line.to}`} className={className}>
      {t("about.hoursLine", line)}
    </p>
  ));
}
