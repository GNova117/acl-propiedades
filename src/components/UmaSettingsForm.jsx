import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import LoadingState from "./LoadingState";
import LoadFailed from "./LoadFailed";
import { db } from "../lib/dataStore";
import { UMA_KEY, isUmaExpired, isValidUma, normalizeUma, umaExpiresOn } from "../lib/uma";
import { notify } from "../lib/toast";

const longDate = (iso, lang) => new Date(`${iso}T00:00:00`).toLocaleDateString(lang?.startsWith("en") ? "en-US" : "es-MX", { day: "numeric", month: "long", year: "numeric" });

// 742: la UMA del simulador de crédito, para cambiarla cada febrero sin tocar código.
export default function UmaSettingsForm() {
  const { t, i18n } = useTranslation();
  const [uma, setUma] = useState(null);
  const [form, setForm] = useState(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.resolve(db.getSiteSetting(UMA_KEY, { strict: true }))
      .then((saved) => {
        if (!active) return;
        const current = normalizeUma(saved);
        setUma(current);
        setForm({ mensual: String(current.mensual), vigenciaDesde: current.vigenciaDesde });
      })
      .catch(() => active && setFailed(true));
    return () => {
      active = false;
    };
  }, [attempt]);

  if (failed || !form) {
    return (
      <div className="card admin-form site-settings">
        {failed ? (
          <LoadFailed
            onRetry={() => {
              setFailed(false);
              setAttempt((n) => n + 1);
            }}
          />
        ) : (
          <LoadingState />
        )}
      </div>
    );
  }

  const set = (field) => (e) => setForm((prev) => ({ ...prev, [field]: e.target.value }));
  const dirty = Number(form.mensual) !== uma.mensual || form.vigenciaDesde !== uma.vigenciaDesde;

  const submit = async (e) => {
    e.preventDefault();
    const value = { mensual: Number(form.mensual), vigenciaDesde: form.vigenciaDesde };
    if (!isValidUma(value) || normalizeUma(value).mensual !== value.mensual) {
      notify(t("umaSettings.invalid"));
      return;
    }
    setSaving(true);
    try {
      await db.saveSiteSetting(UMA_KEY, value);
      setUma(value);
      notify(t("umaSettings.saved"));
    } catch (err) {
      notify(err.message || t("common.saveError"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className="card admin-form site-settings" onSubmit={submit} noValidate data-testid="uma-settings">
      <fieldset className="site-settings__group">
        <legend>{t("umaSettings.title")}</legend>
        <p className="form-hint">{t("umaSettings.hint")}</p>
        {isUmaExpired(uma) && (
          <p className="form-error" role="alert">
            {t("umaSettings.expired", { date: longDate(umaExpiresOn(uma), i18n.language) })}
          </p>
        )}
        <div className="form-field">
          <label htmlFor="uma-monthly">{t("umaSettings.monthly")}</label>
          <input id="uma-monthly" type="number" inputMode="decimal" min="0" step="0.01" value={form.mensual} onChange={set("mensual")} />
        </div>
        <div className="form-field">
          <label htmlFor="uma-since">{t("umaSettings.since")}</label>
          <input id="uma-since" type="date" value={form.vigenciaDesde} onChange={set("vigenciaDesde")} />
        </div>
      </fieldset>
      <div className="admin-form__actions">
        <button type="submit" className="btn btn-primary" disabled={saving || !dirty}>
          {saving ? <span className="spinner" /> : null}
          {t("common.save")}
        </button>
      </div>
    </form>
  );
}
