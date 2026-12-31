import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { db } from "../lib/dataStore";
import { officeDay } from "../lib/officeHours";
import { NOTICE_SETTING_KEY, noticeFor } from "../lib/siteNotice";

// 1157: barra con el aviso temporal, entre sus fechas.
export default function SiteNotice() {
  const { t, i18n } = useTranslation();
  const [stored, setStored] = useState(null);

  useEffect(() => {
    let active = true;
    Promise.resolve(db.getSiteSetting(NOTICE_SETTING_KEY))
      .then((value) => active && setStored(value))
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const text = noticeFor(stored, officeDay(), i18n.language);
  if (!text) return null;
  return (
    <p role="region" aria-label={t("siteNotice.label")} data-testid="site-notice" style={{ margin: 0, padding: "0.5rem 1rem", textAlign: "center", background: "var(--color-primary)", color: "#fff" }}>
      {text}
    </p>
  );
}
