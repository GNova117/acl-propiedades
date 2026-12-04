import { useEffect, useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { notify } from "../lib/toast";

// 172: el nombre en inglés de una amenidad (solo se ve en el sitio en inglés). Vacío = se usa la traducción de fábrica o el nombre en español.
export default function EnglishLabelField({ value, onSave }) {
  const { t } = useTranslation();
  const id = useId();
  const [draft, setDraft] = useState(value || "");
  const [saving, setSaving] = useState(false);
  useEffect(() => setDraft(value || ""), [value]);
  const changed = draft.trim() !== (value || "").trim();

  const submit = async (event) => {
    event.preventDefault();
    if (!changed) return;
    setSaving(true);
    try {
      await onSave(draft.trim());
    } catch (error) {
      notify(error.message || t("common.saveError"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className="form-field english-label-field" onSubmit={submit}>
      <label htmlFor={id}>{t("englishLabel.label")}</label>
      <div className="english-label-field__row">
        <input id={id} value={draft} maxLength={80} onChange={(e) => setDraft(e.target.value)} placeholder={t("englishLabel.placeholder")} />
        <button type="submit" className="btn btn-outline btn-sm" disabled={!changed || saving}>
          {saving ? <span className="spinner" /> : t("common.save")}
        </button>
      </div>
    </form>
  );
}
