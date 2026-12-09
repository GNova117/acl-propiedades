import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import Seo from "../components/Seo";
import Reveal from "../components/Reveal";
import GuideBanner from "../components/GuideBanner";
import { db } from "../lib/dataStore";
import "./Blog.css";
import LoadingState from "../components/LoadingState";
import EmptyState from "../components/EmptyState";
import { categoriesOf, paginate, postText, readMinutesOf } from "../lib/blogPosts";
import { itemListJsonLd } from "../lib/structuredData";
import { siteOrigin } from "../lib/site";

const formatDate = (iso, locale) => new Date(iso).toLocaleDateString(locale === "en" ? "en-US" : "es-MX", { dateStyle: "long" });

export default function Blog() {
  const { t, i18n } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const category = searchParams.get("categoria") || "";

  useEffect(() => {
    let active = true;
    db.getBlogPosts({ publishedOnly: true })
      .then((data) => active && setPosts(data))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, []);

  const categories = useMemo(() => categoriesOf(posts), [posts]);
  const filtered = useMemo(() => (category ? posts.filter((p) => p.category === category) : posts), [posts, category]);
  const view = paginate(filtered, searchParams.get("pagina"));
  const goTo = (changes) => {
    const next = new URLSearchParams(searchParams);
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    setSearchParams(next);
  };
  // En inglés, los artículos sin versión en inglés salen en español: se avisa solo si hay alguno así a la vista.
  const spanishOnlyShown = i18n.resolvedLanguage === "en" && view.items.some((p) => !postText(p, i18n.language).translated);

  // 544: los artículos de la página que se ve, como lista para Google (igual que /propiedades y /desarrollos).
  const pageParam = searchParams.get("pagina");
  const jsonLd = useMemo(() => {
    const origin = siteOrigin();
    const items = paginate(filtered, pageParam).items;
    return itemListJsonLd(items.map((p) => ({ url: `${origin}/blog/${p.slug}`, name: postText(p, i18n.language).title }))) ?? undefined;
  }, [filtered, pageParam, i18n.language]);

  return (
    <>
      <Seo title={t("blog.title")} description={t("blog.seoDescription")} jsonLd={jsonLd} />

      <section className="section">
        <div className="container">
          <Reveal className="section-heading">
            <span className="section-heading__eyebrow">{t("blog.eyebrow")}</span>
            <h1>{t("blog.title")}</h1>
            <p>{t("blog.subtitle")}</p>
          </Reveal>

          {spanishOnlyShown && <p className="form-hint blog-spanish-only" role="note">{t("blog.spanishOnly")}</p>}

          <GuideBanner className="guide-banner--blog" />

          {categories.length > 0 && (
            <nav className="blog-categories" aria-label={t("blog.categories")}>
              <button type="button" className={`blog-label${category ? "" : " is-active"}`} aria-pressed={!category} onClick={() => goTo({ categoria: "", pagina: "" })}>
                {t("blog.allCategories")}
              </button>
              {categories.map((name) => (
                <button key={name} type="button" className={`blog-label${category === name ? " is-active" : ""}`} aria-pressed={category === name} onClick={() => goTo({ categoria: name, pagina: "" })}>
                  {name}
                </button>
              ))}
            </nav>
          )}

          {loading ? (
            <LoadingState variant="lines" />
          ) : filtered.length === 0 ? (
            <EmptyState illustration="document" title={t("emptyState.blogTitle")} text={t("blog.empty")} />
          ) : (
            <>
              <div className="blog-grid">
                {view.items.map((post, index) => {
                  const text = postText(post, i18n.language);
                  return (
                    <Reveal key={post.id} delay={(index % 6) * 70}>
                      <Link to={`/blog/${post.slug}`} className="card blog-card">
                        {post.cover_image ? (
                          <img src={post.cover_image} alt="" className="blog-card__image" loading="lazy" decoding="async" />
                        ) : (
                          <div className="blog-card__image blog-card__image--placeholder" />
                        )}
                        <div className="blog-card__body">
                          <p className="blog-card__date">
                            {formatDate(post.published_at, i18n.language)} · {t("blog.readTime", { count: readMinutesOf(post, i18n.language) })}
                            {post.category ? ` · ${post.category}` : ""}
                          </p>
                          <h2 className="blog-card__title">{text.title}</h2>
                          {text.excerpt && <p className="blog-card__excerpt">{text.excerpt}</p>}
                          {post.author_name && <p className="blog-card__date">{t("blog.byAuthor", { name: post.author_name })}</p>}
                        </div>
                      </Link>
                    </Reveal>
                  );
                })}
              </div>
              {view.pages > 1 && (
                <nav className="blog-pagination" aria-label={t("blog.pagination")}>
                  <button type="button" className="btn btn-outline btn-sm" disabled={view.page <= 1} onClick={() => goTo({ pagina: view.page - 1 > 1 ? String(view.page - 1) : "" })}>
                    {t("blog.prevPage")}
                  </button>
                  <span aria-current="page">{t("blog.pageOf", { page: view.page, pages: view.pages })}</span>
                  <button type="button" className="btn btn-outline btn-sm" disabled={view.page >= view.pages} onClick={() => goTo({ pagina: String(view.page + 1) })}>
                    {t("blog.nextPage")}
                  </button>
                </nav>
              )}
            </>
          )}
        </div>
      </section>
    </>
  );
}
