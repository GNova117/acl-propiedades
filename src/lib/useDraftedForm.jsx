import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { clearDraft, draftKey, isMeaningful, loadDraft, saveDraft } from "./formDraft";

// 887: el mismo borrador que ya tienen propiedad y cliente, para otros formularios. Lo capturado se guarda en este navegador y,
// si se cierra la pestaña, se ofrece recuperarlo; nada se aplica solo. `ready`: ya cargó el registro que se edita.
// Los archivos no se guardan (no se pueden escribir en el almacenamiento).
export function useDraftedForm({ name, id, form, setForm, ready = true }) {
  const { t, i18n } = useTranslation();
  const key = draftKey(name, id || "nuevo");
  const baseline = useRef(undefined);
  if (ready && baseline.current === undefined) baseline.current = form;
  const [draft, setDraft] = useState(null);
  const done = useRef(false);

  useEffect(() => {
    if (!ready) return;
    const saved = loadDraft(key);
    if (saved && isMeaningful({ ...baseline.current, ...saved.data }, baseline.current)) setDraft(saved);
  }, [key, ready]);

  useEffect(() => {
    if (!ready || draft || done.current || !isMeaningful(form, baseline.current)) return undefined;
    const timer = setTimeout(() => !done.current && saveDraft(key, form), 800);
    return () => clearTimeout(timer);
  }, [form, key, ready, draft]);

  // Se llama al guardar de verdad.
  const clear = useCallback(() => {
    done.current = true;
    clearDraft(key);
  }, [key]);

  const banner = draft ? (
    <div className="card admin-form__notice admin-form__draft" role="status">
      <span>{t("propertyForm.draftFound", { when: new Date(draft.savedAt).toLocaleString(i18n.language) })}</span>
      <span className="admin-form__draft-actions">
        <button type="button" className="btn btn-primary btn-sm" onClick={() => { setForm({ ...baseline.current, ...draft.data }); setDraft(null); }}>
          {t("propertyForm.draftRestore")}
        </button>
        <button type="button" className="btn btn-outline btn-sm" onClick={() => { clearDraft(key); setDraft(null); }}>
          {t("propertyForm.draftDiscard")}
        </button>
      </span>
    </div>
  ) : null;

  return { banner, clear };
}
