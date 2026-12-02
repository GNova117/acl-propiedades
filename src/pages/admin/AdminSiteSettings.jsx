import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { db } from "../../lib/dataStore";
import { SEASONS, getActiveSeason } from "../../lib/seasons";
import { SEASON_SETTING_KEY, cacheSeasonMode, normalizeSeasonMode } from "../../lib/siteSettings";
import { resetSeasonModeCache } from "../../lib/useSeasonMode";
import LoadingState from "../../components/LoadingState";
import { notify } from "../../lib/toast";
import "./admin.css";

// 453 (migración 0143): ajustes del sitio público. Hoy, las decoraciones de temporada: por la fecha (como siempre), apagadas o una
// dejada puesta. Antes solo se apagaban con ?temporada=ninguna en la dirección y cada visitante lo tenía que hacer solo.
export default function AdminSiteSettings() {
  const { t } = useTranslation();
  const [loading, setLoading] = useState(true);
  const [saved, setSaved] = useState("auto"); // lo guardado: "auto" | "off" | id
  const [choice, setChoice] = useState("auto"); // "auto" | "off" | "pin"
  const [pinned, setPinned] = useState(SEASONS[0].id);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.resolve(db.getSiteSetting(SEASON_SETTING_KEY))
      .then((value) => {
        if (!active) return;
        const mode = normalizeSeasonMode(value);
        setSaved(mode);
        setChoice(mode === "auto" || mode === "off" ? mode : "pin");
        if (mode !== "auto" && mode !== "off") setPinned(mode);
      })
      .catch(() => {})
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, []);

  const mode = choice === "pin" ? pinned : choice;
  const today = getActiveSeason(new Date(), "auto");
  const dirty = mode !== saved;

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await db.saveSiteSetting(SEASON_SETTING_KEY, { mode });
      cacheSeasonMode(mode);
      resetSeasonModeCache();
      setSaved(mode);
      notify(t("siteSettings.season.saved"));
    } catch (err) {
      notify(err.message || t("common.saveError"));
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingState />;

  return (
    <div>
      <div className="admin-header">
        <div>
          <h1>{t("siteSettings.title")}</h1>
          <p className="form-hint">{t("siteSettings.subtitle")}</p>
        </div>
      </div>

      <form className="card admin-form site-settings" onSubmit={save} data-testid="season-settings">
        <fieldset className="site-settings__group">
          <legend>{t("siteSettings.season.title")}</legend>
          <p className="form-hint">{t("siteSettings.season.hint")}</p>

          <label className="site-settings__option">
            <input type="radio" name="season" value="auto" checked={choice === "auto"} onChange={() => setChoice("auto")} />
            <span>
              <strong>{t("siteSettings.season.auto")}</strong>
              <span className="form-hint d-block">
                {today ? t("siteSettings.season.autoNow", { name: t(`siteSettings.seasonNames.${today.id}`) }) : t("siteSettings.season.autoNone")}
              </span>
            </span>
          </label>

          <label className="site-settings__option">
            <input type="radio" name="season" value="off" checked={choice === "off"} onChange={() => setChoice("off")} />
            <span>
              <strong>{t("siteSettings.season.off")}</strong>
              <span className="form-hint d-block">{t("siteSettings.season.offHint")}</span>
            </span>
          </label>

          <label className="site-settings__option">
            <input type="radio" name="season" value="pin" checked={choice === "pin"} onChange={() => setChoice("pin")} />
            <span>
              <strong>{t("siteSettings.season.pin")}</strong>
              <select aria-label={t("siteSettings.season.pinWhich")} value={pinned} onChange={(e) => { setPinned(e.target.value); setChoice("pin"); }}>
                {SEASONS.map((s) => (
                  <option key={s.id} value={s.id}>{t(`siteSettings.seasonNames.${s.id}`)}</option>
                ))}
              </select>
            </span>
          </label>
        </fieldset>

        <p className="form-hint">{t("siteSettings.season.previewHint")}</p>
        <div className="admin-form__actions">
          <button type="submit" className="btn btn-primary" disabled={saving || !dirty}>
            {saving ? <span className="spinner" /> : null}
            {t("common.save")}
          </button>
        </div>
      </form>
    </div>
  );
}
