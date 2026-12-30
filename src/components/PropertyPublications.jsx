import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { db } from "../lib/dataStore";
import { dateLocale } from "../lib/dateLocale";
import { todayISO } from "../lib/absences";
import { tryAction } from "../lib/loadError";

const PUBLICATION_CHANNELS = ["portal", "facebook", "lona", "otro"];

// 967: dónde está publicada la propiedad (portales, Facebook, lona) y desde cuándo.
export default function PropertyPublications({ propertyId }) {
  const { t } = useTranslation();
  const [rows, setRows] = useState([]);
  const [form, setForm] = useState(() => ({ channel: "portal", url: "", since: todayISO() }));
  const load = () => Promise.resolve(db.getPropertyPublications(propertyId)).then(setRows).catch(() => {});
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [propertyId]);

  const set = (field) => (e) => setForm((prev) => ({ ...prev, [field]: e.target.value }));
  const add = async () => {
    const url = form.url.trim();
    if (await tryAction(() => db.addPropertyPublication({ property_id: propertyId, channel: form.channel, url: url || null, since: form.since || todayISO() }), t("common.saveError"))) {
      setForm((prev) => ({ ...prev, url: "" }));
      load();
    }
  };
  const remove = async (id) => {
    if (await tryAction(() => db.deletePropertyPublication(id), t("common.saveError"))) load();
  };

  return (
    <details className="card admin-form__notice" data-testid="property-publications">
      <summary>{t("publications.title", { count: rows.length })}</summary>
      <ul>
        {rows.map((row) => (
          <li key={row.id}>
            <strong>{t(`publications.channels.${row.channel}`, { defaultValue: row.channel })}</strong>{" "}
            {new Date(`${row.since}T12:00:00`).toLocaleDateString(dateLocale(), { day: "numeric", month: "short", year: "numeric" })}{" "}
            {row.url && (/^https?:\/\//.test(row.url) ? <a href={row.url} target="_blank" rel="noreferrer">{t("publications.open")}</a> : row.url)}{" "}
            <button type="button" className="btn btn-outline btn-sm" onClick={() => remove(row.id)}>{t("common.delete")}</button>
          </li>
        ))}
      </ul>
      <div className="form-row">
        <div className="form-field">
          <label htmlFor="pub-channel">{t("publications.channel")}</label>
          <select id="pub-channel" value={form.channel} onChange={set("channel")}>
            {PUBLICATION_CHANNELS.map((c) => <option key={c} value={c}>{t(`publications.channels.${c}`)}</option>)}
          </select>
        </div>
        <div className="form-field">
          <label htmlFor="pub-url">{t("publications.url")}</label>
          <input id="pub-url" value={form.url} onChange={set("url")} />
        </div>
        <div className="form-field">
          <label htmlFor="pub-since">{t("publications.since")}</label>
          <input id="pub-since" type="date" value={form.since} onChange={set("since")} />
        </div>
      </div>
      <button type="button" className="btn btn-outline btn-sm" onClick={add}>{t("publications.add")}</button>
    </details>
  );
}
