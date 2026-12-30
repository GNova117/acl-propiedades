import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { db } from "../../lib/dataStore";
import { queries } from "../../lib/queries";
import { useQuery } from "../../lib/useQuery";
import { revalidate } from "../../lib/dataCache";
import { TEMPLATE_KEYS, TEMPLATE_VARS, defaultTemplateText, fillTemplate, overridesMap, unknownVars } from "../../lib/messageTemplates";
import { formatMXN } from "../../lib/format";
import { confirmDialog, notify } from "../../lib/toast";
import "./admin.css";

const MAX_LENGTH = 1500;
const SAMPLE = { name: "Ana", property: "Casa en Lerdo", price: formatMXN(1850000) };

// 473: las plantillas de respuesta rápida de Mensajes, editables. Lo que no se edita sigue con el texto de siempre; «Restablecer»
// borra el texto propio y regresa al original. Lo escrito aquí sirve para cualquier idioma del mensaje (es un solo texto por plantilla).
export default function AdminMessageTemplates() {
  const { t } = useTranslation();
  const rows = useQuery(queries.messageTemplates).data;
  const saved = useMemo(() => overridesMap(rows), [rows]);
  const [drafts, setDrafts] = useState({});
  const [busyKey, setBusyKey] = useState(null);

  // Cada borrador parte de lo guardado o, si no hay, del texto original.
  useEffect(() => {
    setDrafts((prev) => Object.fromEntries(TEMPLATE_KEYS.map((key) => [key, prev[key] ?? saved[key] ?? defaultTemplateText(t, key)])));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [saved]);

  const refresh = () => revalidate(queries.messageTemplates.key, queries.messageTemplates.fetch, { force: true });

  const handleSave = async (key) => {
    const body = String(drafts[key] ?? "").trim();
    if (!body) return notify(t("messages.templatesPage.empty"));
    const unknown = unknownVars(body);
    if (unknown.length && !await confirmDialog(t("messages.templatesPage.confirmUnknown", { vars: unknown.map((v) => `{{${v}}}`).join(", ") }))) return;
    setBusyKey(key);
    try {
      // Igual al original = no hay nada que guardar: se borra el texto propio.
      if (body === defaultTemplateText(t, key)) await db.deleteMessageTemplate(key);
      else await db.saveMessageTemplate(key, body);
      await refresh();
      notify(t("messages.templatesPage.saved"));
    } catch (err) {
      notify(err.message || t("messages.templatesPage.error"));
    } finally {
      setBusyKey(null);
    }
  };

  const handleReset = async (key) => {
    if (!await confirmDialog(t("messages.templatesPage.confirmReset"))) return;
    setBusyKey(key);
    try {
      await db.deleteMessageTemplate(key);
      setDrafts((prev) => ({ ...prev, [key]: defaultTemplateText(t, key) }));
      await refresh();
      notify(t("messages.templatesPage.resetDone"));
    } catch (err) {
      notify(err.message || t("messages.templatesPage.error"));
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div>
      <div className="admin-header">
        <h1>{t("messages.templatesPage.title")}</h1>
        <div className="admin-header__actions">
          <Link to="/admin/mensajes" className="btn btn-outline">{t("messages.templatesPage.back")}</Link>
        </div>
      </div>
      <p className="form-hint mt-n3 mb-5">{t("messages.templatesPage.subtitle", { vars: TEMPLATE_VARS.map((v) => `{{${v}}}`).join(", ") })}</p>

      <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
        {TEMPLATE_KEYS.map((key) => {
          const draft = drafts[key] ?? "";
          const custom = Boolean(saved[key]);
          const dirty = draft !== (saved[key] ?? defaultTemplateText(t, key));
          return (
            <section key={key} className="card admin-card-pad" data-testid={`template-${key}`}>
              <div className="admin-header mb-2">
                <h2 className="admin-subheading m-0">
                  {t(`messages.templates.${key}Label`)}
                  <span className="form-hint" style={{ marginLeft: "0.5rem" }}>{custom ? t("messages.templatesPage.custom") : t("messages.templatesPage.original")}</span>
                </h2>
              </div>
              <div className="form-field">
                <label htmlFor={`tpl-${key}`}>{t("messages.templatesPage.text")}</label>
                <textarea id={`tpl-${key}`} rows={4} maxLength={MAX_LENGTH} value={draft} onChange={(e) => setDrafts((prev) => ({ ...prev, [key]: e.target.value }))} />
                <span className="form-hint">{t("messages.templatesPage.preview")}: {fillTemplate(draft, SAMPLE)}</span>
                {key === "price" && <span className="form-hint d-block">{t("messages.templatesPage.priceNote")}</span>}
              </div>
              <div className="admin-header__actions">
                <button type="button" className="btn btn-primary btn-sm" onClick={() => handleSave(key)} disabled={busyKey === key || !dirty}>
                  {t("common.save")}
                </button>
                {custom && (
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => handleReset(key)} disabled={busyKey === key}>
                    {t("messages.templatesPage.reset")}
                  </button>
                )}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
