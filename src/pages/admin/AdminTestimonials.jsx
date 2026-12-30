import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { db } from "../../lib/dataStore";
import Stars from "../../components/Stars";
import "./admin.css";
import LoadingState from "../../components/LoadingState";
import { confirmDialog, notify } from "../../lib/toast";
import { notifyLoadError } from "../../lib/loadError";
import TestimonialFields from "../../components/TestimonialFields";
import { queries } from "../../lib/queries";
import { useQuery } from "../../lib/useQuery";
import { monthYear, videoLink } from "../../lib/testimonialMedia";
import { deletePrompt } from "../../lib/deletePrompt";

const EMPTY_FORM = { name: "", role: "", quote: "", rating: 5, source: "directo", testimonial_date: "", property_id: "", video_url: "", photo_url: "", photoFile: null, removePhoto: false, consent_on: "", featured: false, sort_order: 0 };
const NONE = [];

export default function AdminTestimonials() {
  const { t, i18n } = useTranslation();
  const [testimonials, setTestimonials] = useState([]);
  const properties = useQuery(queries.properties).data ?? NONE;
  const [loading, setLoading] = useState(true);
  const [newForm, setNewForm] = useState(EMPTY_FORM);
  const [adding, setAdding] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [editForm, setEditForm] = useState(EMPTY_FORM);
  const [savingId, setSavingId] = useState(null);
  const [togglingId, setTogglingId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  const load = () => {
    setLoading(true);
    db.getTestimonials().then((data) => {
      setTestimonials(data);
      setLoading(false);
    }).catch((err) => { notifyLoadError(err); setLoading(false); });
  };

  useEffect(load, []);

  const handleAdd = async (e) => {
    e.preventDefault();
    if (!newForm.name.trim() || !newForm.quote.trim()) return;
    if (newForm.video_url.trim() && !videoLink(newForm.video_url)) return notify(t("testimonials.videoInvalid"));
    setAdding(true);
    try {
      await db.addTestimonial(newForm);
      setNewForm(EMPTY_FORM);
      setShowNew(false);
      load();
    } catch (err) {
      notify(err.message || "Error al agregar el testimonio");
    } finally {
      setAdding(false);
    }
  };

  const startEdit = (testimonial) => {
    setEditingId(testimonial.id);
    setEditForm({
      name: testimonial.name, role: testimonial.role || "", quote: testimonial.quote, rating: testimonial.rating,
      source: testimonial.source || "directo", testimonial_date: testimonial.testimonial_date || "", property_id: testimonial.property_id || "",
      video_url: testimonial.video_url || "", photo_url: testimonial.photo_url || "", photoFile: null, removePhoto: false,
      consent_on: testimonial.consent_on || "", featured: Boolean(testimonial.featured), sort_order: testimonial.sort_order || 0,
    });
  };

  const handleSaveEdit = async (id) => {
    if (!editForm.name.trim() || !editForm.quote.trim()) return;
    if (editForm.video_url.trim() && !videoLink(editForm.video_url)) return notify(t("testimonials.videoInvalid"));
    setSavingId(id);
    try {
      await db.updateTestimonial(id, editForm);
      setEditingId(null);
      load();
    } catch (err) {
      notify(err.message || "Error al guardar el testimonio");
    } finally {
      setSavingId(null);
    }
  };

  const handleToggleActive = async (testimonial) => {
    setTogglingId(testimonial.id);
    try {
      await db.toggleTestimonialActive(testimonial.id, !testimonial.active);
      load();
    } catch (err) {
      notify(err.message || "Error al cambiar el estado del testimonio");
    } finally {
      setTogglingId(null);
    }
  };

  const handleDelete = async (id) => {
    if (!await confirmDialog(deletePrompt(t, testimonials.find((row) => row.id === id)?.name))) return;
    setDeletingId(id);
    try {
      await db.deleteTestimonial(id);
      load();
    } catch (err) {
      notify(err.message || "Error al eliminar el testimonio");
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div>
      <div className="admin-header">
        <h1>{t("testimonials.title")}</h1>
        {!showNew && (
          <div className="admin-header__actions">
            <button type="button" className="btn btn-primary" data-write-only onClick={() => setShowNew(true)}>{t("testimonials.new")}</button>
          </div>
        )}
      </div>
      <p className="form-hint mt-n3 mb-5">{t("testimonials.subtitle")}</p>

      {showNew && <form data-write-only className="card admin-form" onSubmit={handleAdd} style={{ maxWidth: 640, marginBottom: "1.5rem" }}>
        <h2 className="profiling-section-title">{t("testimonials.new")}</h2>
        <TestimonialFields form={newForm} setForm={setNewForm} idPrefix="testimonial-new" properties={properties} />
        <div className="admin-form__actions">
          <button type="submit" className="btn btn-primary" disabled={adding || !newForm.name.trim() || !newForm.quote.trim()}>
            {adding ? <span className="spinner" /> : null}
            {t("testimonials.save")}
          </button>
          <button type="button" className="btn btn-outline" onClick={() => { setShowNew(false); setNewForm(EMPTY_FORM); }}>
            {t("common.cancel")}
          </button>
        </div>
      </form>}

      {loading ? (
        <LoadingState variant="lines" />
      ) : testimonials.length === 0 ? (
        <p className="form-hint">{t("testimonials.noResults")}</p>
      ) : (
        <div className="admin-zones-grid">
          {testimonials.map((testimonial) => {
            const isEditing = editingId === testimonial.id;
            return (
              <div key={testimonial.id} className="card admin-zone-card">
                {isEditing ? (
                  <>
                    <TestimonialFields form={editForm} setForm={setEditForm} idPrefix={`testimonial-${testimonial.id}`} properties={properties} />
                    <div className="admin-zone-card__row">
                      <button type="button" className="btn btn-primary btn-sm" onClick={() => handleSaveEdit(testimonial.id)} disabled={savingId === testimonial.id}>
                        {t("common.save")}
                      </button>
                      <button type="button" className="btn btn-outline btn-sm" onClick={() => setEditingId(null)}>
                        {t("common.cancel")}
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    {testimonial.photo_url && <img src={testimonial.photo_url} alt="" style={{ width: 48, height: 48, borderRadius: "50%", objectFit: "cover" }} />}
                    <h3>{testimonial.name}</h3>
                    {testimonial.role && <p className="form-hint mt-n2">{testimonial.role}</p>}
                    <p className="form-hint" data-testid="testimonial-meta">
                      {[
                        t(`testimonials.sources.${testimonial.source || "directo"}`),
                        monthYear(testimonial.testimonial_date, i18n.language === "en" ? "en-US" : "es-MX"),
                        videoLink(testimonial.video_url) ? t("testimonials.hasVideo") : "",
                        properties.find((p) => p.id === testimonial.property_id)?.title || "",
                      ].filter(Boolean).join(" · ")}
                    </p>
                    <Stars rating={testimonial.rating} />
                    <p style={{ margin: "0.75rem 0" }}>&ldquo;{testimonial.quote}&rdquo;</p>
                    <div className="admin-zone-card__row">
                      <button
                        type="button"
                        className={`badge ${testimonial.active ? "badge-available" : "badge-sold"}`}
                        onClick={() => handleToggleActive(testimonial)}
                        disabled={togglingId === testimonial.id}
                      >
                        {testimonial.active ? t("common.active") : t("common.inactive")}
                      </button>
                      <button type="button" className="btn btn-outline btn-sm" onClick={() => startEdit(testimonial)}>
                        {t("common.edit")}
                      </button>
                      <button
                        type="button"
                        className="btn btn-danger btn-sm"
                        onClick={() => handleDelete(testimonial.id)}
                        disabled={deletingId === testimonial.id}
                      >
                        {t("common.delete")}
                      </button>
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
