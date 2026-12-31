import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { db } from "../lib/dataStore";
import { NOTICE_MAX, NOTICE_SETTING_KEY, normalizeNotice } from "../lib/siteNotice";
import { notify } from "../lib/toast";

const EMPTY = { text: "", textEn: "", from: "", to: "" };

export default function SiteNoticeForm() {
  const { t } = useTranslation();
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    Promise.resolve(db.getSiteSetting(NOTICE_SETTING_KEY))
      .then((value) => setForm({ ...EMPTY, ...(normalizeNotice(value) || {}) }))
      .catch(() => {});
  }, []);

  const persist = async (value) => {
    setSaving(true);
    try {
      await db.saveSiteSetting(NOTICE_SETTING_KEY, value);
      notify(t("siteNotice.saved"));
    } catch (err) {
      notify(err.message || t("common.saveError"));
    } finally {
      setSaving(false);
    }
  };

  const submit = (e) => {
    e.preventDefault();
    const value = normalizeNotice(form);
    if (!value) return notify(t("siteNotice.invalid"));
    return persist(value);
  };

  const field = (key, type = "text") => (
    <div className="form-field">
      <label htmlFor={`notice-${key}`}>{t(`siteNotice.${key}`)}</label>
      <input id={`notice-${key}`} type={type} maxLength={type === "text" ? NOTICE_MAX : undefined} value={form[key]} onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))} />
    </div>
  );

  return (
    <form className="card admin-form site-settings" onSubmit={submit} noValidate data-testid="site-notice-form">
      <fieldset className="site-settings__group">
        <legend>{t("siteNotice.title")}</legend>
        <p className="form-hint">{t("siteNotice.hint")}</p>
        {field("text")}
        {field("textEn")}
        {field("from", "date")}
        {field("to", "date")}
      </fieldset>
      <div className="admin-form__actions">
        <button type="submit" className="btn btn-primary" disabled={saving}>
          {t("common.save")}
        </button>
        <button type="button" className="btn btn-outline" disabled={saving || !form.text} onClick={() => persist({}).then(() => setForm(EMPTY))}>
          {t("siteNotice.remove")}
        </button>
      </div>
    </form>
  );
}
