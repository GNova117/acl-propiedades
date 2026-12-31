import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useAuth } from "../../context/useAuth.js";
import { db } from "../../lib/dataStore";
import "./admin.css";
import LoadingState from "../../components/LoadingState";
import { confirmDialog, notify } from "../../lib/toast";
import { notifyLoadError } from "../../lib/loadError";
import { isScheduled } from "../../lib/blogPosts";
import { deletePrompt } from "../../lib/deletePrompt";

const formatDate = (iso, locale) => new Date(iso).toLocaleDateString(locale === "en" ? "en-US" : "es-MX", { dateStyle: "long" });

export default function AdminBlog() {
  const { readOnly } = useAuth();
  const { t, i18n } = useTranslation();
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [deletingId, setDeletingId] = useState(null);
  const [state, setState] = useState("");
  const [category, setCategory] = useState("");
  const stateOf = (post) => (isScheduled(post) ? "scheduled" : post.published ? "published" : "draft");
  const categories = [...new Set(posts.map((p) => p.category).filter(Boolean))].sort();
  const visible = posts.filter((p) => (!state || stateOf(p) === state) && (!category || p.category === category));

  const load = () => {
    setLoading(true);
    db.getBlogPosts().then((data) => {
      setPosts(data);
      setLoading(false);
    }).catch((err) => { notifyLoadError(err); setLoading(false); });
  };

  useEffect(load, []);
  // 1173: cuántas personas distintas leyeron cada artículo.
  const [readers, setReaders] = useState({});
  useEffect(() => {
    db.getBlogViewCounts()
      .then((rows) => setReaders(Object.fromEntries(rows.map((r) => [r.post_id, Number(r.readers)]))))
      .catch(() => {});
  }, []);

  const handleDelete = async (post) => {
    if (!await confirmDialog(deletePrompt(t, post.title))) return;
    setDeletingId(post.id);
    try {
      await db.deleteBlogPost(post.id);
      load();
    } catch (err) {
      notify(err.message || "Error al eliminar el artículo");
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div>
      <div className="admin-header">
        <h1>{t("blog.admin.title")}</h1>
        <div className="admin-header__actions">
          <Link to="/admin/blog/nuevo" className="btn btn-primary" data-write-only>
            {t("blog.admin.new")}
          </Link>
        </div>
      </div>
      <p className="form-hint mt-n3 mb-5">{t("blog.admin.subtitle")}</p>

      {posts.length > 0 && (
        <div className="agenda-filters">
          <div className="form-field">
            <label htmlFor="blog-state">{t("common.status")}</label>
            <select id="blog-state" value={state} onChange={(e) => setState(e.target.value)}>
              <option value="">{t("blog.admin.all")}</option>
              <option value="published">{t("blog.admin.published")}</option>
              <option value="draft">{t("blog.admin.draft")}</option>
              <option value="scheduled">{t("blog.admin.scheduled")}</option>
            </select>
          </div>
          {categories.length > 0 && (
            <div className="form-field">
              <label htmlFor="blog-category">{t("blog.admin.category")}</label>
              <select id="blog-category" value={category} onChange={(e) => setCategory(e.target.value)}>
                <option value="">{t("blog.admin.all")}</option>
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      )}

      {loading ? (
        <LoadingState variant="lines" />
      ) : posts.length === 0 ? (
        <p className="form-hint">{t("blog.admin.empty")}</p>
      ) : (
        <div className="admin-zones-grid">
          {visible.map((post) => (
            <div key={post.id} className="card admin-zone-card">
              {post.cover_image && <img src={post.cover_image} alt="" className="admin-zone-card__thumb" />}
              <h2>{post.title}</h2>
              <span className={`badge ${post.published ? "badge-available" : "badge-sold"}`}>
                {isScheduled(post) ? t("blog.admin.scheduled") : post.published ? t("blog.admin.published") : t("blog.admin.draft")}
              </span>
              {post.category && <span className="badge blog-admin-category">{post.category}</span>}
              <p className="form-hint mt-2">
                {isScheduled(post)
                  ? t("blog.admin.scheduledFor", { date: formatDate(post.published_at, i18n.language) })
                  : post.published_at
                  ? t("blog.admin.publishedOn", { date: formatDate(post.published_at, i18n.language) })
                  : t("blog.admin.notPublishedYet")}
                {readers[post.id] ? ` · ${t("blog.admin.readers", { count: readers[post.id] })}` : ""}
              </p>
              <div className="admin-zone-card__row">
                <Link to={`/admin/blog/${post.id}`} className="btn btn-outline btn-sm">
                  {readOnly ? t("readOnly.view") : t("common.edit")}
                </Link>
                {stateOf(post) === "published" && (
                  <a href={`/blog/${post.slug}`} target="_blank" rel="noreferrer" className="btn btn-outline btn-sm">
                    {t("blog.admin.viewOnSite")}
                  </a>
                )}
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  onClick={() => handleDelete(post)}
                  disabled={deletingId === post.id}
                >
                  {t("common.delete")}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
