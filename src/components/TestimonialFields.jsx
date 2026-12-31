import FilterSelect from "./FilterSelect";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { TESTIMONIAL_SOURCES, videoLink } from "../lib/testimonialMedia";
import FileDrop from "./FileDrop";

// Los campos de un testimonio (los comparten «Nuevo testimonio» y «Editar»). `form` y `setForm` los maneja quien lo usa;
// `idPrefix` evita ids repetidos cuando hay varios en la pantalla. `properties`: las propiedades que se pueden ligar.
export default function TestimonialFields({ form, setForm, idPrefix, properties = [] }) {
  const { t } = useTranslation();
  const set = (field) => (e) => setForm((prev) => ({ ...prev, [field]: e.target.value }));
  const [preview, setPreview] = useState("");
  useEffect(() => {
    if (form.photoFile) {
      const url = URL.createObjectURL(form.photoFile);
      setPreview(url);
      return () => URL.revokeObjectURL(url);
    }
    setPreview(form.removePhoto ? "" : form.photo_url || "");
    return undefined;
  }, [form.photoFile, form.removePhoto, form.photo_url]);
  const videoProblem = form.video_url.trim() && !videoLink(form.video_url);

  return (
    <>
      <div className="form-row">
        <div className="form-field">
          <label htmlFor={`${idPrefix}-name`}>{t("testimonials.name")}</label>
          <input id={`${idPrefix}-name`} value={form.name} onChange={set("name")} placeholder="Laura Martínez" />
        </div>
        <div className="form-field">
          <label htmlFor={`${idPrefix}-role`}>{t("testimonials.role")}</label>
          <input id={`${idPrefix}-role`} value={form.role} onChange={set("role")} placeholder="Compradora en Torreón" />
        </div>
      </div>
      <div className="form-row">
        <div className="form-field">
          <label htmlFor={`${idPrefix}-rating`}>{t("testimonials.rating")}</label>
          <select id={`${idPrefix}-rating`} value={form.rating} onChange={(e) => setForm((prev) => ({ ...prev, rating: Number(e.target.value) }))}>
            {[5, 4, 3, 2, 1].map((n) => (
              <option key={n} value={n}>{n} / 5</option>
            ))}
          </select>
        </div>
        <div className="form-field">
          <label htmlFor={`${idPrefix}-source`}>{t("testimonials.source")}</label>
          <select id={`${idPrefix}-source`} value={form.source} onChange={set("source")}>
            {TESTIMONIAL_SOURCES.map((source) => (
              <option key={source} value={source}>{t(`testimonials.sources.${source}`)}</option>
            ))}
          </select>
        </div>
        <div className="form-field">
          <label htmlFor={`${idPrefix}-date`}>{t("testimonials.date")}</label>
          <input id={`${idPrefix}-date`} type="date" value={form.testimonial_date} onChange={set("testimonial_date")} />
        </div>
      </div>
      <div className="form-field">
        <label htmlFor={`${idPrefix}-quote`}>{t("testimonials.quote")}</label>
        <textarea id={`${idPrefix}-quote`} rows={3} value={form.quote} onChange={set("quote")} />
      </div>
      <div className="form-field">
        <label htmlFor={`${idPrefix}-property`}>{t("testimonials.property")}</label>
        <FilterSelect id={`${idPrefix}-property`} value={form.property_id} onChange={set("property_id")}>
          <option value="">{t("testimonials.noProperty")}</option>
          {properties.map((property) => (
            <option key={property.id} value={property.id}>{property.code ? `${property.code} · ` : ""}{property.title}</option>
          ))}
        </FilterSelect>
        <span className="form-hint">{t("testimonials.propertyHint")}</span>
      </div>
      <div className="form-row">
        <div className="form-field">
          <label htmlFor={`${idPrefix}-consent`}>{t("testimonials.consent")}</label>
          <input id={`${idPrefix}-consent`} type="date" value={form.consent_on} onChange={set("consent_on")} />
          <span className="form-hint">{t("testimonials.consentHint")}</span>
        </div>
        <div className="form-field">
          <label htmlFor={`${idPrefix}-order`}>{t("testimonials.order")}</label>
          <input id={`${idPrefix}-order`} type="number" min="0" value={form.sort_order} onChange={set("sort_order")} />
          <label className="access-control__checkbox">
            <input type="checkbox" checked={form.featured} onChange={(e) => setForm((prev) => ({ ...prev, featured: e.target.checked }))} />
            {t("testimonials.featured")}
          </label>
        </div>
      </div>
      <div className="form-field">
        <label htmlFor={`${idPrefix}-video`}>{t("testimonials.video")}</label>
        <input id={`${idPrefix}-video`} type="url" inputMode="url" value={form.video_url} onChange={set("video_url")} placeholder="https://" aria-invalid={Boolean(videoProblem)} />
        <span className="form-hint">{t("testimonials.videoHint")}</span>
        {videoProblem && <span className="form-error" role="alert">{t("testimonials.videoInvalid")}</span>}
      </div>
      <div className="form-field">
        <label htmlFor={`${idPrefix}-photo`}>{t("testimonials.photo")}</label>
        {preview && (
          <div className="mb-2">
            <img src={preview} alt="" style={{ width: 72, height: 72, borderRadius: "50%", objectFit: "cover" }} />
            <button type="button" className="btn btn-outline btn-sm" style={{ marginLeft: "0.75rem" }} onClick={() => setForm((prev) => ({ ...prev, photoFile: null, removePhoto: true }))}>
              {t("testimonials.removePhoto")}
            </button>
          </div>
        )}
        <FileDrop><input id={`${idPrefix}-photo`} type="file" accept="image/*" onChange={(e) => setForm((prev) => ({ ...prev, photoFile: e.target.files?.[0] || null, removePhoto: false }))} /></FileDrop>
      </div>
    </>
  );
}
