import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { db } from "../lib/dataStore";
import { formatOpenHouse, googleCalendarUrl, openHouseInProgress, upcomingOpenHouses } from "../lib/openHouses";
import "./OpenHouses.css";

// Casas abiertas de una propiedad (371): las fechas próximas, con enlace para agregarlas al calendario. Sin ninguna, no pinta nada.
// `compact` (687): solo el renglón junto al precio, cuando la casa abierta es en los próximos 7 días.
export default function PropertyOpenHouses({ property, compact = false }) {
  const { t, i18n } = useTranslation();
  const [rows, setRows] = useState([]);
  const propertyId = property?.id;
  const available = property?.status === "disponible";

  useEffect(() => {
    if (!propertyId || !available) return undefined;
    let alive = true;
    Promise.resolve(db.getOpenHouses({ propertyId }))
      .then((list) => alive && setRows(upcomingOpenHouses(list)))
      .catch(() => alive && setRows([])); // sin la tabla o sin red, simplemente no se muestra
    return () => { alive = false; };
  }, [propertyId, available]);

  if (!available || rows.length === 0) return null;
  const locale = i18n.language?.startsWith("en") ? "en-US" : "es-MX";

  if (compact) {
    const next = rows[0];
    const soon = new Date(next.starts_at).getTime() - Date.now() < 7 * 86400000;
    if (!soon) return null;
    return <p className="open-houses__soon">{t("openHouses.soon", { when: formatOpenHouse(next, locale) })}</p>;
  }

  return (
    <section className="open-houses card" data-testid="open-houses" aria-labelledby="open-houses-title">
      <h2 id="open-houses-title">{t("openHouses.title")}</h2>
      <ul className="open-houses__list">
        {rows.map((oh) => (
          <li key={oh.id}>
            <div>
              <strong>{formatOpenHouse(oh, locale)}</strong>
              {openHouseInProgress(oh) && <span className="badge badge-available open-houses__now">{t("openHouses.now")}</span>}
              {oh.notes && <p className="form-hint">{oh.notes}</p>}
            </div>
            <a className="btn btn-outline" href={googleCalendarUrl(oh, { title: t("openHouses.eventTitle", { title: property.title }), location: property.address || "" })} target="_blank" rel="noopener noreferrer">
              {t("openHouses.addToCalendar")}
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
