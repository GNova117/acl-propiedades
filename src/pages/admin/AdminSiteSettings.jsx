import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { db } from "../../lib/dataStore";
import { SEASONS, getActiveSeason } from "../../lib/seasons";
import { SEASON_SETTING_KEY, cacheSeasonMode, normalizeSeasonMode } from "../../lib/siteSettings";
import { resetSeasonModeCache } from "../../lib/useSeasonMode";
import { applySavedCities } from "../../lib/useLandingCities";
import { CITIES_SETTING_KEY, DEFAULT_LANDING_CITIES, MAX_LANDING_CITIES, normalizeLandingCities, slugify } from "../../lib/zoneLandingPages";
import LoadingState from "../../components/LoadingState";
import LoadFailed from "../../components/LoadFailed";
import SiteNoticeForm from "../../components/SiteNoticeForm";
import OfficeSettingsForm from "../../components/OfficeSettingsForm";
import UmaSettingsForm from "../../components/UmaSettingsForm";
import AboutPhotoForm from "../../components/AboutPhotoForm";
import SiteTextsForm from "../../components/SiteTextsForm";
import { notify } from "../../lib/toast";
import ColonyTexts from "../../components/ColonyTexts";
import "./admin.css";

// 453 (migración 0145): ajustes del sitio público. Hoy, las decoraciones de temporada: por la fecha (como siempre), apagadas o una
// dejada puesta. Antes solo se apagaban con ?temporada=ninguna en la dirección y cada visitante lo tenía que hacer solo.
export default function AdminSiteSettings() {
  const { t } = useTranslation();
  const [loading, setLoading] = useState(true);
  const [saved, setSaved] = useState("auto"); // lo guardado: "auto" | "off" | id
  const [choice, setChoice] = useState("auto"); // "auto" | "off" | "pin"
  const [pinned, setPinned] = useState(SEASONS[0].id);
  const [saving, setSaving] = useState(false);
  // 506: ciudades con página propia, pie del sitio y grupos de zonas.
  const [savedCities, setSavedCities] = useState(DEFAULT_LANDING_CITIES);
  const [cities, setCities] = useState(DEFAULT_LANDING_CITIES);
  const [newCity, setNewCity] = useState("");
  const [cityError, setCityError] = useState("");
  const [zoneNames, setZoneNames] = useState([]);
  const [savingCities, setSavingCities] = useState(false);
  // 1149: hasta saber qué hay guardado no se enseña el formulario; si falla la lectura se avisa en vez de poner lo de fábrica.
  const [citiesState, setCitiesState] = useState("loading"); // "loading" | "ready" | "failed"
  const [citiesAttempt, setCitiesAttempt] = useState(0);
  const [seasonFailed, setSeasonFailed] = useState(false);
  const [seasonAttempt, setSeasonAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    Promise.resolve(db.getSiteSetting(CITIES_SETTING_KEY, { strict: true }))
      .then((value) => {
        if (!active) return;
        const list = normalizeLandingCities(value);
        setSavedCities(list);
        setCities(list);
        setCitiesState("ready");
      })
      .catch(() => active && setCitiesState("failed"));
    return () => {
      active = false;
    };
  }, [citiesAttempt]);

  useEffect(() => {
    let active = true;
    Promise.resolve(db.getZones())
      .then((zones) => active && setZoneNames(zones.map((z) => z.name)))
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    Promise.resolve(db.getSiteSetting(SEASON_SETTING_KEY, { strict: true }))
      .then((value) => {
        if (!active) return;
        const mode = normalizeSeasonMode(value);
        setSaved(mode);
        setChoice(mode === "auto" || mode === "off" ? mode : "pin");
        if (mode !== "auto" && mode !== "off") setPinned(mode);
      })
      .catch(() => active && setSeasonFailed(true))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [seasonAttempt]);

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

  const citiesDirty = cities.length !== savedCities.length || cities.some((c, i) => c !== savedCities[i]);
  // Cuántas zonas del catálogo (/admin/zonas) cuelgan de cada ciudad, con la lista que se está editando.
  const zonesOf = (city) => zoneNames.filter((name) => name === city || name.startsWith(`${city} - `)).length;

  const addCity = () => {
    const name = newCity.replace(/\s+/g, " ").trim();
    if (!name) return;
    if (name.length > 40 || name.includes(" - ") || cities.some((c) => slugify(c) === slugify(name))) {
      setCityError(t("siteSettings.cities.rejected"));
      return;
    }
    if (cities.length >= MAX_LANDING_CITIES) {
      setCityError(t("siteSettings.cities.tooMany", { max: MAX_LANDING_CITIES }));
      return;
    }
    setCities([...cities, name]);
    setNewCity("");
    setCityError("");
  };
  const removeCity = (city) => {
    if (cities.length <= 1) {
      setCityError(t("siteSettings.cities.minOne"));
      return;
    }
    setCities(cities.filter((c) => c !== city));
    setCityError("");
  };
  const moveCityDown = (index) => {
    if (index >= cities.length - 1) return;
    const next = cities.slice();
    [next[index], next[index + 1]] = [next[index + 1], next[index]];
    setCities(next);
  };

  const moveCityUp = (index) => {
    if (index === 0) return;
    const next = cities.slice();
    [next[index - 1], next[index]] = [next[index], next[index - 1]];
    setCities(next);
  };

  const saveCities = async (e) => {
    e.preventDefault();
    setSavingCities(true);
    try {
      await db.saveSiteSetting(CITIES_SETTING_KEY, { list: cities });
      applySavedCities(cities);
      setSavedCities(cities);
      notify(t("siteSettings.cities.saved"));
    } catch (err) {
      notify(err.message || t("common.saveError"));
    } finally {
      setSavingCities(false);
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

      <nav className="admin-errors__filters" aria-label={t("siteSettings.index")}>
        {["season", "office", "uma", "texts", "about", "cities"].map((key) => (
          <button key={key} type="button" className="btn btn-outline btn-sm" onClick={() => document.getElementById(`ajuste-${key}`)?.scrollIntoView({ behavior: "smooth" })}>
            {t(`siteSettings.sec_${key}`)}
          </button>
        ))}
      </nav>

      <div id="ajuste-season" />
      {seasonFailed ? (
        <div className="card admin-form site-settings" data-testid="season-settings">
          <LoadFailed
            onRetry={() => {
              setSeasonFailed(false);
              setLoading(true);
              setSeasonAttempt((n) => n + 1);
            }}
          />
        </div>
      ) : (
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
              <select className="field-control site-settings__pick" aria-label={t("siteSettings.season.pinWhich")} value={pinned} onChange={(e) => { setPinned(e.target.value); setChoice("pin"); }}>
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
      )}
      <SiteNoticeForm />
      <div id="ajuste-office" />
      <OfficeSettingsForm />
      <div id="ajuste-uma" />
      <UmaSettingsForm />
      <div id="ajuste-texts" />
      <SiteTextsForm />
      <div id="ajuste-about" />
      <AboutPhotoForm />
      <div id="ajuste-cities" />
      {citiesState !== "ready" ? (
        <div className="card admin-form site-settings" data-testid="cities-settings">
          {citiesState === "loading" ? (
            <LoadingState />
          ) : (
            <LoadFailed
              onRetry={() => {
                setCitiesState("loading");
                setCitiesAttempt((n) => n + 1);
              }}
            />
          )}
        </div>
      ) : (
      <form className="card admin-form site-settings" onSubmit={saveCities} data-testid="cities-settings">
        <fieldset className="site-settings__group">
          <legend>{t("siteSettings.cities.title")}</legend>
          <p className="form-hint">{t("siteSettings.cities.hint")}</p>
          <ul className="site-settings__cities">
            {cities.map((city, index) => (
              <li key={city} data-testid="city-row">
                <strong>{city}</strong>
                <span className="form-hint">
                  {zonesOf(city) > 0 ? t("siteSettings.cities.zones", { count: zonesOf(city) }) : t("siteSettings.cities.noZones", { city })}
                </span>
                <span className="site-settings__city-actions">
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => moveCityUp(index)} disabled={index === 0} aria-label={t("siteSettings.cities.up", { city })}>↑</button>
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => moveCityDown(index)} disabled={index === cities.length - 1} aria-label={t("siteSettings.cities.down", { city })}>↓</button>
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => removeCity(city)} aria-label={t("siteSettings.cities.remove", { city })}>✕</button>
                </span>
              </li>
            ))}
          </ul>
          <div className="form-field">
            <label htmlFor="new-city">{t("siteSettings.cities.addLabel")}</label>
            <div className="site-settings__add">
              <input
                id="new-city"
                value={newCity}
                maxLength={40}
                placeholder={t("siteSettings.cities.placeholder")}
                onChange={(e) => { setNewCity(e.target.value); setCityError(""); }}
                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addCity(); } }}
              />
              <button type="button" className="btn btn-outline" onClick={addCity} disabled={!newCity.trim()}>{t("siteSettings.cities.add")}</button>
            </div>
            {cityError && <span className="form-error" role="alert">{cityError}</span>}
          </div>
        </fieldset>
        <p className="form-hint">{t("siteSettings.cities.zonesHint")}</p>
        <div className="admin-form__actions">
          <button type="submit" className="btn btn-primary" disabled={savingCities || !citiesDirty}>
            {savingCities ? <span className="spinner" /> : null}
            {t("common.save")}
          </button>
        </div>
      </form>
      )}
      <ColonyTexts />
    </div>
  );
}
