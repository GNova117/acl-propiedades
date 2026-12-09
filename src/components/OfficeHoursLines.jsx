import { useSyncExternalStore } from "react";
import { useTranslation } from "react-i18next";
import { getOfficeVersion, subscribeOffice } from "../lib/office";
import { officeHoursSummary } from "../lib/officeHours";

// El horario de la oficina en un renglón («Lunes a viernes: 8:00 AM – 2:00 PM y 4:00 PM – 6:00 PM», 555). El horario se cambia
// desde el panel (/admin/sitio → Datos del negocio, auditoría 456): esto lo lee vigente y se vuelve a pintar si cambia.
export default function OfficeHoursLines({ className }) {
  const { t, i18n } = useTranslation();
  useSyncExternalStore(subscribeOffice, getOfficeVersion, getOfficeVersion);
  const locale = i18n.language?.slice(0, 2) === "en" ? "en" : "es";
  return <p className={className}>{t("about.hoursLine", officeHoursSummary(locale, (from, to) => t("about.daysRange", { from, to })))}</p>;
}
