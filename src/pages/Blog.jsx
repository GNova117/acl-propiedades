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
import { BLOG_SEARCH_MIN, blogListPath, categoriesOf, filterPosts, paginate, postText } from "../lib/blogPosts";
import BlogCard from "../components/BlogCard";
import LoadFailed from "../components/LoadFailed";
import { itemListJsonLd } from "../lib/structuredData";
import { siteOrigin } from "../lib/site";

export default function Blog() {
  const { t, i18n } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [query, setQuery] = useState("");
  const category = searchParams.get("categoria") || "";
  const tag = searchParams.get("etiqueta") || "";

  useEffect(() => {
    let active = true;
    setLoading(true);
    setFailed(false);
    db.getBlogPosts({ publishedOnly: true })
      .then((data) => active && setPosts(data))
      .catch(() => active && setFailed(true))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [reloadKey]);

  const categories = useMemo(() => categoriesOf(posts), [posts]);
  const filtered = useMemo(() => filterPosts(posts, { category, tag, query, language: i18n.language }), [posts, category, tag, query, i18n.language]);
  const view = paginate(filtered, searchParams.get("pagina"));
  const search = (value) => {
    setQuery(value);
    if (searchParams.get("pagina")) setSearchParams(blogListPath({ category, tag }).replace("/blog", ""), { replace: true });
  };
  // 874: cada categoría y cada página del blog con su propio título.
  const seoTitle = category ? t("blog.seoCategoryTitle", { category }) : tag ? `#${tag}: ${t("blog.title")}` : t("blog.seoTitle");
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
      <Seo
        title={view.page > 1 ? t("blog.seoPage", { title: seoTitle, page: view.page }) : seoTitle}
        description={category ? t("blog.seoCategoryDescription", { category }) : view.page > 1 ? t("blog.seoPage", { title: t("blog.seoDescription"), page: view.page }) : t("blog.seoDescription")}
        jsonLd={jsonLd}
      />

      <section className="section">
        <div className="container">
          <Reveal className="section-heading">
            <span className="section-heading__eyebrow">{t("blog.eyebrow")}</span>
            <h1>{t("blog.title")}</h1>
            <p>{t("blog.subtitle")}</p>
          </Reveal>

          {spanishOnlyShown && <p className="form-hint blog-spanish-only" role="note">{t("blog.spanishOnly")}</p>}

          <GuideBanner className="guide-banner--blog" />

          {posts.length > BLOG_SEARCH_MIN && (
            <div className="form-field blog-search">
              <label htmlFor="blog-search">{t("blog.search")}</label>
              <input id="blog-search" type="search" value={query} onChange={(e) => search(e.target.value)} />
            </div>
          )}

          {categories.length > 0 && (
            <nav className="blog-categories" aria-label={t("blog.categories")}>
              <Link className={`blog-label${category || tag ? "" : " is-active"}`} aria-current={!category && !tag ? "page" : undefined} to="/blog">
                {t("blog.allCategories")}
              </Link>
              {categories.map((name) => (
                <Link key={name} className={`blog-label${category === name ? " is-active" : ""}`} aria-current={category === name ? "page" : undefined} to={blogListPath({ category: name })}>
                  {name}
                </Link>
              ))}
              {tag && <span className="blog-label is-active">#{tag}</span>}
            </nav>
          )}
          {tag && categories.length === 0 && (
            <p className="blog-categories">
              <span className="blog-label is-active">#{tag}</span>
              <Link className="blog-label" to="/blog">{t("blog.allCategories")}</Link>
            </p>
          )}

          {loading ? (
            <LoadingState variant="lines" />
          ) : failed ? (
            <LoadFailed onRetry={() => setReloadKey((n) => n + 1)} />
          ) : filtered.length === 0 ? (
            <EmptyState illustration="document" title={t("emptyState.blogTitle")} text={t(posts.length ? "blog.noMatches" : "blog.empty")} />
          ) : (
            <>
              <div className="blog-grid">
                {view.items.map((post, index) => (
                  <Reveal key={post.id} delay={(index % 6) * 70}>
                    <BlogCard post={post} />
                  </Reveal>
                ))}
              </div>
              {view.pages > 1 && (
                <nav className="blog-pagination" aria-label={t("blog.pagination")}>
                  {view.page > 1 && <Link className="btn btn-outline btn-sm" rel="prev" to={blogListPath({ category, tag, page: view.page - 1 })}>{t("blog.prevPage")}</Link>}
                  <span aria-current="page">{t("blog.pageOf", { page: view.page, pages: view.pages })}</span>
                  {view.page < view.pages && <Link className="btn btn-outline btn-sm" rel="next" to={blogListPath({ category, tag, page: view.page + 1 })}>{t("blog.nextPage")}</Link>}
                </nav>
              )}
              <p className="blog-rss">
                <a href="/blog.xml">{t("blog.rss")}</a>
              </p>
            </>
          )}
        </div>
      </section>
    </>
  );
}
