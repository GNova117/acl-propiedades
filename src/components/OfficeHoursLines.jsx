import { useSyncExternalStore } from "react";
import { useTranslation } from "react-i18next";
import { getOfficeVersion, subscribeOffice } from "../lib/office";
import { OFFICE_CLOSED, OFFICE_DAYS, OFFICE_DAY_SHIFTS, officeDay, officeHoursSummary, weekdayName } from "../lib/officeHours";

// El horario de la oficina en un renglón («Lunes a viernes: 8:00 AM – 2:00 PM y 4:00 PM – 6:00 PM», 555). El horario se cambia
// desde el panel (/admin/sitio → Datos del negocio, auditoría 456): esto lo lee vigente y se vuelve a pintar si cambia.
export default function OfficeHoursLines({ className }) {
  const { t, i18n } = useTranslation();
  useSyncExternalStore(subscribeOffice, getOfficeVersion, getOfficeVersion);
  const locale = i18n.language?.slice(0, 2) === "en" ? "en" : "es";
  const range = (from, to) => t("about.daysRange", { from, to });
  // 1153: los días con horario propio van en su renglón y salen del general; 1154: se avisa de los cierres que vienen.
  const own = OFFICE_DAYS.filter((day) => OFFICE_DAY_SHIFTS[day]);
  const general = OFFICE_DAYS.filter((day) => !OFFICE_DAY_SHIFTS[day]);
  const now = officeDay();
  const limit = new Date(Date.now() + 45 * 86400000).toISOString().slice(0, 10);
  const closed = OFFICE_CLOSED.filter((day) => day >= now && day <= limit);
  const long = (day) => new Date(`${day}T12:00:00`).toLocaleDateString(locale === "en" ? "en-US" : "es-MX", { day: "numeric", month: "long" });
  return (
    <p className={className}>
      {general.length > 0 && t("about.hoursLine", officeHoursSummary(locale, range, general))}
      {own.map((day) => (
        <span key={day} style={{ display: "block" }}>
          {t("about.hoursLine", { ...officeHoursSummary(locale, range, [day], OFFICE_DAY_SHIFTS[day]), days: weekdayName(day, locale) })}
        </span>
      ))}
      {closed.length > 0 && <span style={{ display: "block" }}>{t("about.closedDates", { dates: new Intl.ListFormat(locale).format(closed.map(long)) })}</span>}
    </p>
  );
}
