import { useTranslation } from "react-i18next";
import { MAX_FAQS, MAX_FAQ_ANSWER, MAX_FAQ_QUESTION } from "../lib/propertyFaqs";

// 311: preguntas y respuestas propias de la propiedad (¿se acepta crédito?, ¿cuánto es el mantenimiento?). La ficha las suma a las que
// arma sola con los datos capturados. Las filas incompletas no se guardan.
export default function PropertyFaqsEditor({ faqs, onChange }) {
  const { t } = useTranslation();
  const update = (index, patch) => onChange(faqs.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  const remove = (index) => onChange(faqs.filter((_, i) => i !== index));
  const add = () => onChange([...faqs, { q: "", a: "" }]);

  return (
    <fieldset className="form-field property-faqs-editor" data-testid="property-faqs-editor">
      <legend>{t("propertyFaqs.title")}</legend>
      <p className="form-hint">{t("propertyFaqs.hint", { max: MAX_FAQS })}</p>
      {faqs.map((item, index) => (
        <div key={index} className="property-faqs-editor__row">
          <div className="form-field">
            <label htmlFor={`p-faq-q-${index}`}>{t("propertyFaqs.question", { n: index + 1 })}</label>
            <input id={`p-faq-q-${index}`} maxLength={MAX_FAQ_QUESTION} value={item.q} onChange={(e) => update(index, { q: e.target.value })} />
          </div>
          <div className="form-field">
            <label htmlFor={`p-faq-a-${index}`}>{t("propertyFaqs.answer", { n: index + 1 })}</label>
            <textarea id={`p-faq-a-${index}`} rows={2} maxLength={MAX_FAQ_ANSWER} value={item.a} onChange={(e) => update(index, { a: e.target.value })} />
          </div>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => remove(index)}>
            {t("propertyFaqs.remove", { n: index + 1 })}
          </button>
        </div>
      ))}
      {faqs.length < MAX_FAQS && (
        <button type="button" className="btn btn-outline btn-sm" onClick={add}>
          {t("propertyFaqs.add")}
        </button>
      )}
    </fieldset>
  );
}
