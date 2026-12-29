import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { db } from "../lib/dataStore";
import { COLONY_TEXTS_KEY, COLONY_TEXT_MAX, withColonyText } from "../lib/colonyTexts";
import { splitColonyZone } from "../lib/zoneLandingPages";

// 884: un párrafo propio por colonia (escuelas, vialidades, cómo se vive ahí), que sale en su página.
export default function ColonyTexts() {
  const { t } = useTranslation();
  const [zones, setZones] = useState([]);
  const [texts, setTexts] = useState(null);
  const [zone, setZone] = useState("");
  const [draft, setDraft] = useState("");
  const [status, setStatus] = useState("");

  useEffect(() => {
    let active = true;
    Promise.all([db.getZoneNames(), db.getSiteSetting(COLONY_TEXTS_KEY, { strict: true })])
      .then(([list, saved]) => {
        if (!active) return;
        setZones(list.map((z) => z.name).filter((name) => splitColonyZone(name)).sort((a, b) => a.localeCompare(b, "es")));
        setTexts(saved || {});
      })
      .catch(() => active && setStatus("loadError"));
    return () => {
      active = false;
    };
  }, []);

  const choose = (name) => {
    setZone(name);
    setDraft(texts?.[name] || "");
    setStatus("");
  };

  const save = async (e) => {
    e.preventDefault();
    setStatus("saving");
    const next = withColonyText(texts, zone, draft);
    try {
      await db.saveSiteSetting(COLONY_TEXTS_KEY, next);
      setTexts(next);
      setStatus("saved");
    } catch {
      setStatus("saveError");
    }
  };

  return (
    <form className="card admin-form site-settings" onSubmit={save} data-testid="colony-texts">
      <fieldset className="site-settings__group">
        <legend>{t("admin.colonyTexts.title")}</legend>
        <p className="form-hint">{t("admin.colonyTexts.hint")}</p>
        <div className="form-field">
          <label htmlFor="colony-zone">{t("admin.colonyTexts.colony")}</label>
          <select id="colony-zone" value={zone} disabled={!texts} onChange={(e) => choose(e.target.value)}>
            <option value="">{t("admin.colonyTexts.choose")}</option>
            {zones.map((name) => (
              <option key={name} value={name}>{texts?.[name] ? `${name} ✓` : name}</option>
            ))}
          </select>
        </div>
        {zone && (
          <div className="form-field">
            <label htmlFor="colony-text">{t("admin.colonyTexts.text")}</label>
            <textarea id="colony-text" rows={5} maxLength={COLONY_TEXT_MAX} value={draft} onChange={(e) => setDraft(e.target.value)} />
          </div>
        )}
      </fieldset>
      {zone && (
        <button type="submit" className="btn btn-primary" disabled={status === "saving"}>
          {t(status === "saving" ? "admin.colonyTexts.saving" : "admin.colonyTexts.save")}
        </button>
      )}
      {status === "saved" && <p role="status" className="form-hint">{t("admin.colonyTexts.saved")}</p>}
      {(status === "saveError" || status === "loadError") && <p role="alert" className="form-error">{t(`admin.colonyTexts.${status}`)}</p>}
    </form>
  );
}
