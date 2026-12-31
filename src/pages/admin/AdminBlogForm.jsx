import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { db } from "../../lib/dataStore";
import "./admin.css";
import LoadingState from "../../components/LoadingState";
import { notify } from "../../lib/toast";
import { notifyLoadError, notifyMissing } from "../../lib/loadError";
import { useUnsavedChanges } from "../../lib/useUnsavedChanges";
import BlogBody from "../../components/BlogBody";
import { META_DESCRIPTION_MAX, META_TITLE_MAX, blogSlug, categoriesOf, isScheduled, readMinutesOf, toDatetimeLocal } from "../../lib/blogPosts";
import { useDraftedForm } from "../../lib/useDraftedForm";
import { useRecordName } from "../../lib/recordName";
import FileDrop from "../../components/FileDrop";

const EMPTY = {
  title: "", excerpt: "", body: "", published: false, publishAt: "", slug: "", category: "", tags: "", author_name: "",
  meta_title: "", meta_description: "", title_en: "", excerpt_en: "", body_en: "", cover_alt: "", cover_caption: "",
};

export default function AdminBlogForm() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const { t } = useTranslation();
  const navigate = useNavigate();

  const [form, setForm] = useState(EMPTY);
  const [slugTouched, setSlugTouched] = useState(isEdit); // la dirección sigue al título hasta que alguien la edita
  const [categories, setCategories] = useState([]);
  const [showPreview, setShowPreview] = useState(false);
  const [existing, setExisting] = useState(null);
  const [existingCover, setExistingCover] = useState("");
  const [removeCover, setRemoveCover] = useState(false);
  const [coverFile, setCoverFile] = useState(null);
  const [preview, setPreview] = useState("");
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(isEdit);
  // Cerrar la pestaña con cambios sin guardar pide confirmar.
  const markSaved = useUnsavedChanges(form, { ready: !loading, enabled: !saving });
  useRecordName(isEdit ? form.title : "");
  const draft = useDraftedForm({ name: "articulo", id, form, setForm, ready: !loading });

  useEffect(() => {
    if (!isEdit) return;
    db.getBlogPosts().then((posts) => {
      setCategories(categoriesOf(posts));
      const post = posts.find((p) => p.id === id);
      if (!post) {
        notifyMissing();
        navigate("/admin/blog", { replace: true });
        return;
      }
      setExisting(post);
      setForm({
        title: post.title, excerpt: post.excerpt || "", body: post.body, published: post.published,
        publishAt: post.published ? toDatetimeLocal(post.published_at) : "",
        slug: post.slug || "", category: post.category || "", tags: (post.tags || []).join(", "), author_name: post.author_name || "",
        meta_title: post.meta_title || "", meta_description: post.meta_description || "",
        title_en: post.title_en || "", excerpt_en: post.excerpt_en || "", body_en: post.body_en || "",
        cover_alt: post.cover_alt || "", cover_caption: post.cover_caption || "",
      });
      setExistingCover(post.cover_image || "");
      setLoading(false);
    }).catch((err) => { notifyLoadError(err); setLoading(false); });
  }, [id, isEdit, navigate]);

  useEffect(() => {
    if (coverFile) {
      const url = URL.createObjectURL(coverFile);
      setPreview(url);
      return () => URL.revokeObjectURL(url);
    }
    setPreview(removeCover ? "" : existingCover);
    return undefined;
  }, [coverFile, existingCover, removeCover]);

  // En un artículo nuevo, la lista de categorías ya usadas se pide aparte (para sugerirlas).
  useEffect(() => {
    if (isEdit) return;
    db.getBlogPosts().then((posts) => setCategories(categoriesOf(posts))).catch(() => {});
  }, [isEdit]);

  // Envuelve lo seleccionado en el artículo con los símbolos de formato.
  const wrapBody = (open, close) => {
    const area = document.getElementById("blog-body");
    if (!area) return;
    const { selectionStart: start, selectionEnd: end } = area;
    setForm((prev) => ({ ...prev, body: prev.body.slice(0, start) + open + prev.body.slice(start, end) + close + prev.body.slice(end) }));
    requestAnimationFrame(() => {
      area.focus();
      area.setSelectionRange(start + open.length, end + open.length);
    });
  };

  const handleChange = (field) => (e) => {
    const value = e.target.type === "checkbox" ? e.target.checked : e.target.value;
    setForm((prev) => {
      const next = { ...prev, [field]: value };
      // Mientras la dirección no se edite a mano, se arma sola con el título.
      if (field === "title" && !slugTouched) next.slug = blogSlug("", value);
      return next;
    });
  };

  const validate = () => {
    const next = {};
    if (!form.title.trim()) next.title = t("contact.required");
    if (!form.body.trim()) next.body = t("contact.required");
    if (!blogSlug(form.slug, form.title)) next.slug = t("contact.required");
    if (form.published && form.publishAt && !Number.isFinite(Date.parse(form.publishAt))) next.publishAt = t("blog.admin.fields.publishAtInvalid");
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;
    setSaving(true);
    try {
      const payload = { ...form, coverFile, removeCover };
      if (isEdit) {
        await db.updateBlogPost(id, payload, existing);
      } else {
        await db.addBlogPost(payload);
      }
      markSaved();
      draft.clear();
      navigate("/admin/blog");
    } catch (err) {
      notify(err.message === "blog:slug_taken" ? t("blog.admin.slugTaken") : err.message || t("common.saveError"));
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingState />;

  return (
    <div>
      {draft.banner}
      <div className="admin-header">
        <h1>{isEdit ? t("blog.admin.edit") : t("blog.admin.new")}</h1>
      </div>

      <form className="card admin-form" onSubmit={handleSubmit} noValidate style={{ maxWidth: 720 }}>
        <div className="form-field">
          <label htmlFor="blog-title">{t("blog.admin.fields.title")}</label>
          <input id="blog-title" value={form.title} onChange={handleChange("title")} />
          {errors.title && <span className="form-error">{errors.title}</span>}
        </div>

        <div className="form-field">
          <label htmlFor="blog-excerpt">{t("blog.admin.fields.excerpt")}</label>
          <textarea id="blog-excerpt" rows={2} value={form.excerpt} onChange={handleChange("excerpt")} />
          <p className="form-hint">{t("blog.admin.fields.excerptHint")}</p>
        </div>


        <div className="form-row">
          <div className="form-field">
            <label htmlFor="blog-category">{t("blog.admin.fields.category")}</label>
            <input id="blog-category" list="blog-category-list" value={form.category} onChange={handleChange("category")} />
            <datalist id="blog-category-list">
              {categories.map((name) => (
                <option key={name} value={name} />
              ))}
            </datalist>
          </div>
          <div className="form-field">
            <label htmlFor="blog-author">{t("blog.admin.fields.author")}</label>
            <input id="blog-author" value={form.author_name} onChange={handleChange("author_name")} />
          </div>
        </div>

        <div className="form-field">
          <label htmlFor="blog-tags">{t("blog.admin.fields.tags")}</label>
          <input id="blog-tags" value={form.tags} onChange={handleChange("tags")} />
          <p className="form-hint">{t("blog.admin.fields.tagsHint")}</p>
        </div>

        <div className="form-field">
          <label htmlFor="blog-slug">{t("blog.admin.fields.slug")}</label>
          <input
            id="blog-slug"
            value={form.slug}
            onChange={(e) => {
              setSlugTouched(true);
              setForm((prev) => ({ ...prev, slug: e.target.value }));
            }}
            onBlur={() => setForm((prev) => ({ ...prev, slug: blogSlug(prev.slug, prev.title) }))}
          />
          <p className="form-hint">{t("blog.admin.fields.slugHint", { slug: blogSlug(form.slug, form.title) || "…" })}</p>
          {isEdit && existing?.published && existing.slug !== blogSlug(form.slug, form.title) && <p className="form-hint" role="note">{t("blog.admin.fields.slugChangeWarning")}</p>}
          {errors.slug && <span className="form-error">{errors.slug}</span>}
        </div>

        <fieldset className="form-field blog-seo">
          <legend>{t("blog.admin.fields.seoTitle")}</legend>
          <p className="form-hint">{t("blog.admin.fields.seoHint")}</p>
          <label htmlFor="blog-meta-title">{t("blog.admin.fields.metaTitle")}</label>
          <input id="blog-meta-title" value={form.meta_title} onChange={handleChange("meta_title")} placeholder={form.title} />
          <p className={`form-hint${form.meta_title.length > META_TITLE_MAX ? " form-hint--warn" : ""}`}>{t("blog.admin.fields.counter", { count: form.meta_title.length || form.title.length, max: META_TITLE_MAX })}</p>
          <label htmlFor="blog-meta-description">{t("blog.admin.fields.metaDescription")}</label>
          <textarea id="blog-meta-description" rows={2} value={form.meta_description} onChange={handleChange("meta_description")} placeholder={form.excerpt} />
          <p className={`form-hint${form.meta_description.length > META_DESCRIPTION_MAX ? " form-hint--warn" : ""}`}>{t("blog.admin.fields.counter", { count: form.meta_description.length || form.excerpt.length, max: META_DESCRIPTION_MAX })}</p>
        </fieldset>

        <div className="form-field">
          <label htmlFor="blog-body">{t("blog.admin.fields.body")}</label>
          <div className="admin-errors__filters" role="group" aria-label={t("blog.admin.toolbar")}>
            {[
              ["bold", "**", "**"],
              ["heading", "\n## ", ""],
              ["list", "\n- ", ""],
              ["link", "[", "](https://)"],
            ].map(([key, open, close]) => (
              <button key={key} type="button" className="btn btn-outline btn-sm" onClick={() => wrapBody(open, close)}>
                {t(`blog.admin.format_${key}`)}
              </button>
            ))}
          </div>
          <textarea id="blog-body" rows={14} value={form.body} onChange={handleChange("body")} />
          {errors.body && <span className="form-error">{errors.body}</span>}
        </div>


        <details className="form-field blog-english" open={Boolean(form.title_en || form.body_en)}>
          <summary>{t("blog.admin.fields.englishVersion")}</summary>
          <p className="form-hint">{t("blog.admin.fields.englishHint")}</p>
          <div className="form-field">
            <label htmlFor="blog-title-en">{t("blog.admin.fields.titleEn")}</label>
            <input id="blog-title-en" value={form.title_en} onChange={handleChange("title_en")} />
          </div>
          <div className="form-field">
            <label htmlFor="blog-excerpt-en">{t("blog.admin.fields.excerptEn")}</label>
            <textarea id="blog-excerpt-en" rows={2} value={form.excerpt_en} onChange={handleChange("excerpt_en")} />
          </div>
          <div className="form-field">
            <label htmlFor="blog-body-en">{t("blog.admin.fields.bodyEn")}</label>
            <textarea id="blog-body-en" rows={10} value={form.body_en} onChange={handleChange("body_en")} />
          </div>
        </details>

        <div className="form-field">
          <button type="button" className="btn btn-outline btn-sm" aria-expanded={showPreview} onClick={() => setShowPreview((v) => !v)} data-testid="blog-preview-toggle">
            {showPreview ? t("blog.admin.hidePreview") : t("blog.admin.preview")}
          </button>
          {showPreview && (
            <article className="blog-preview card" data-testid="blog-preview" aria-label={t("blog.admin.preview")}>
              <p className="blog-post__date">{t("blog.readTime", { count: readMinutesOf(form, "es") })}{form.author_name ? ` · ${t("blog.byAuthor", { name: form.author_name })}` : ""}</p>
              <h2>{form.title || "…"}</h2>
              <BlogBody body={form.body} lang="es" />
            </article>
          )}
        </div>

        <div className="form-field">
          <label>{t("blog.admin.fields.cover")}</label>
          {preview && (
            <div className="mb-3">
              <img src={preview} alt="" style={{ width: "100%", maxWidth: 360, borderRadius: 8, objectFit: "cover" }} />
              <button
                type="button"
                className="btn btn-outline btn-sm mt-2"
                onClick={() => {
                  setCoverFile(null);
                  setRemoveCover(true);
                }}
              >
                {t("blog.admin.fields.removeCover")}
              </button>
            </div>
          )}
          <FileDrop><input
            type="file"
            accept="image/*"
            onChange={(e) => {
              setCoverFile(e.target.files?.[0] || null);
              setRemoveCover(false);
            }}
          /></FileDrop>
        </div>

        {preview && (
          <>
            <div className="form-field">
              <label htmlFor="blog-cover-alt">{t("blog.coverAlt")}</label>
              <input id="blog-cover-alt" value={form.cover_alt} onChange={handleChange("cover_alt")} maxLength={200} />
            </div>
            <div className="form-field">
              <label htmlFor="blog-cover-caption">{t("blog.coverCaption")}</label>
              <input id="blog-cover-caption" value={form.cover_caption} onChange={handleChange("cover_caption")} maxLength={200} />
            </div>
          </>
        )}

        <div className="form-field">
          <label>
            <input type="checkbox" checked={form.published} onChange={handleChange("published")} className="mr-2" />
            {t("blog.admin.fields.published")}
          </label>
          <p className="form-hint">{t("blog.admin.fields.publishedHint")}</p>
        </div>

          {form.published && (
            <div className="form-field">
              <label htmlFor="blog-publish-at">{t("blog.admin.fields.publishAt")}</label>
              <input id="blog-publish-at" type="datetime-local" value={form.publishAt} onChange={handleChange("publishAt")} />
              <p className="form-hint">{t("blog.admin.fields.publishAtHint")}</p>
              {errors.publishAt && <span className="form-error">{errors.publishAt}</span>}
              {isScheduled({ published: form.published, published_at: form.publishAt ? new Date(form.publishAt).toISOString() : null }) && (
                <p className="form-hint blog-scheduled" role="status" data-testid="blog-scheduled">{t("blog.admin.fields.scheduledNote")}</p>
              )}
            </div>
          )}


        <div className="admin-form__actions">
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? <span className="spinner" /> : null}
            {t("common.save")}
          </button>
          <button type="button" className="btn btn-outline" onClick={() => navigate("/admin/blog")}>
            {t("common.cancel")}
          </button>
        </div>
      </form>
    </div>
  );
}
