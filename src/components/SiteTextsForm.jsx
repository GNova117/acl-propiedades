import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import LoadingState from "./LoadingState";
import LoadFailed from "./LoadFailed";
import { db } from "../lib/dataStore";
import { SITE_TEXTS_KEY, SITE_TEXT_FIELDS, SITE_TEXT_LANGS, defaultSiteText, hasSiteTexts, normalizeSiteTexts, validateSiteTexts } from "../lib/siteTexts";
import { applySavedSiteTexts } from "../lib/useSiteTexts";
import { confirmDialog, notify } from "../lib/toast";

const GROUPS = ["home", "about"];
const slug = (key) => key.replace(/\./g, "_");
const sameForm = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// 457: textos del inicio y de «Nosotros» editables, en español e inglés. Lista cerrada (los demás textos siguen en los archivos de
// traducción). Lo que se deja vacío usa el texto de fábrica, que se ve como sugerencia dentro del cuadro.
export default function SiteTextsForm() {
  const { t } = useTranslation();
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false); // 1149: sin leer lo guardado, guardar borraría los textos escritos
  const [attempt, setAttempt] = useState(0);
  const [saved, setSaved] = useState(null);
  const [form, setForm] = useState(null);
  const [factoryEn, setFactoryEn] = useState({});
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([
      db.getSiteSetting(SITE_TEXTS_KEY, { strict: true }),
      import("../i18n/locales/generated/en.core.json").then((m) => m.default).catch(() => ({})),
    ]).then(([value, en]) => {
      if (!active) return;
      const values = normalizeSiteTexts(value);
      setSaved(values);
      setForm(values);
      setFactoryEn(Object.fromEntries(SITE_TEXT_FIELDS.map((f) => [f.key, f.key.split(".").reduce((node, part) => node?.[part], en) || ""])));
      setReady(true);
    }).catch(() => active && setFailed(true));
    return () => {
      active = false;
    };
  }, [attempt]);

  // 566: mientras llegan los datos, una silueta del tamaño del formulario; antes no se pintaba nada y al llegar empujaba hacia
  // abajo lo que seguía (desplazamiento de 0.24 en Ajustes del sitio).
  if (failed) {
    return (
      <div className="card admin-form site-settings">
        <LoadFailed
          onRetry={() => {
            setFailed(false);
            setAttempt((n) => n + 1);
          }}
        />
      </div>
    );
  }

  if (!ready) {
    return (
      <div className="card admin-form site-settings site-settings--loading">
        <LoadingState />
      </div>
    );
  }

  const setText = (lang, key, text) => {
    setForm((f) => ({ ...f, [lang]: { ...f[lang], [key]: text } }));
    setErrors({});
  };
  // Hay cambio pendiente aunque lo escrito aún no sea válido (así se puede pulsar Guardar y ver el aviso).
  const checked = validateSiteTexts(form);
  const dirty = !checked.ok || !sameForm(checked.value, saved);

  const persist = async (value) => {
    setSaving(true);
    try {
      await db.saveSiteSetting(SITE_TEXTS_KEY, value);
      await applySavedSiteTexts(value);
      const values = normalizeSiteTexts(value);
      setSaved(values);
      setForm(values);
      setErrors({});
      return true;
    } catch (err) {
      notify(err.message || t("common.saveError"));
      return false;
    } finally {
      setSaving(false);
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    const result = validateSiteTexts(form);
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    if (await persist(result.value)) notify(t("siteTexts.saved"));
  };

  const restore = async () => {
    if (!(await confirmDialog(t("siteTexts.restoreConfirm")))) return;
    if (await persist({})) notify(t("siteTexts.restored"));
  };

  const usingDefaults = !hasSiteTexts(saved);

  return (
    <form className="card admin-form site-settings" onSubmit={submit} noValidate data-testid="site-texts">
      <fieldset className="site-settings__group">
        <legend>{t("siteTexts.title")}</legend>
        <p className="form-hint">{t("siteTexts.hint")}</p>
        {GROUPS.map((group) => (
          <div key={group} className="site-texts__group">
            <h2>{t(`siteTexts.groups.${group}`)}</h2>
            {SITE_TEXT_FIELDS.filter((f) => f.group === group).map((field) => (
              <div key={field.key} className="form-field site-texts__field">
                <span className="site-texts__label">{t(`siteTexts.fields.${slug(field.key)}`)}</span>
                <div className="site-texts__langs">
                  {SITE_TEXT_LANGS.map((lang) => {
                    const id = `st-${lang}-${slug(field.key)}`;
                    const value = form[lang][field.key] ?? "";
                    const error = errors[`${lang}|${field.key}`];
                    const Control = field.multiline ? "textarea" : "input";
                    return (
                      <div key={lang} className="site-texts__lang">
                        <label htmlFor={id}>{t(`siteTexts.lang.${lang}`)}</label>
                        <Control
                          id={id}
                          {...(field.multiline ? { rows: 3 } : { type: "text" })}
                          value={value}
                          maxLength={field.max + 50}
                          placeholder={lang === "es" ? defaultSiteText(field.key) : factoryEn[field.key]}
                          aria-invalid={Boolean(error)}
                          onChange={(e) => setText(lang, field.key, e.target.value)}
                        />
                        <span className={`form-hint ${value.length > field.max ? "form-error" : ""}`}>{value.length} / {field.max}</span>
                        {error && <span className="form-error" role="alert">{t(`siteTexts.errors.${error}`)}</span>}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        ))}
      </fieldset>
      <div className="admin-form__actions">
        <button type="submit" className="btn btn-primary" disabled={saving || !dirty}>
          {saving ? <span className="spinner" /> : null}
          {t("common.save")}
        </button>
        <button type="button" className="btn btn-outline" onClick={restore} disabled={saving || usingDefaults}>{t("siteTexts.restore")}</button>
      </div>
    </form>
  );
}
