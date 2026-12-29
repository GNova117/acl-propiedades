import { useEffect, useMemo, useState } from "react";
import { getOrCreateVisitorId } from "../lib/visitorId";
import { Link, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import Seo from "../components/Seo";
import GuideBanner from "../components/GuideBanner";
import { db } from "../lib/dataStore";
import "./Blog.css";
import LoadingState from "../components/LoadingState";
import EmptyState from "../components/EmptyState";
import { articleJsonLd } from "../lib/structuredData";
import BlogBody from "../components/BlogBody";
import { metaDescriptionOf, metaTitleOf, postText, readMinutesOf, relatedPosts } from "../lib/blogPosts";
import { siteOrigin } from "../lib/site";
import ShareButton from "../components/ShareButton";

const formatDate = (iso, locale) => new Date(iso).toLocaleDateString(locale === "en" ? "en-US" : "es-MX", { dateStyle: "long" });

export default function BlogPost() {
  const { slug } = useParams();
  const { t, i18n } = useTranslation();
  const [post, setPost] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadFailed(false);
    db.getBlogPostBySlug(slug)
      .then((data) => active && setPost(data))
      .catch(() => active && setLoadFailed(true))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [slug, reloadKey]);

  useEffect(() => {
    if (post?.published) Promise.resolve(db.recordBlogView(slug, getOrCreateVisitorId())).catch(() => {});
  }, [post, slug]);

  // Otros artículos publicados (los más recientes): para seguir leyendo.
  const [related, setRelated] = useState([]);
  useEffect(() => {
    if (!post) return undefined;
    let active = true;
    db.getBlogPosts({ publishedOnly: true })
      .then((posts) => active && setRelated(relatedPosts(post, posts, 3)))
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [post]);

  const jsonLd = useMemo(() => {
    if (!post || typeof window === "undefined") return undefined;
    return articleJsonLd({ post: { ...post, ...postText(post, i18n.language) }, url: `${siteOrigin()}/blog/${slug}`, siteUrl: siteOrigin() });
  }, [post, slug, i18n.language]);

  if (loading) return <LoadingState tall />; // 521: un artículo es largo; así el pie no queda a la vista mientras carga
  if (loadFailed) {
    return (
      <>
        <Seo title={t("loadError.title")} noindex />
        <EmptyState illustration="document" title={t("loadError.title")} text={t("loadError.text")}>
          <button type="button" className="btn btn-primary" onClick={() => setReloadKey((n) => n + 1)}>{t("loadError.retry")}</button>
        </EmptyState>
      </>
    );
  }
  if (!post) {
    return (
      <>
        <Seo title={t("blog.notFound")} noindex />
        <EmptyState illustration="document" title={t("emptyState.postGoneTitle")} text={t("blog.notFound")}>
          <Link to="/blog" className="btn btn-primary">{t("blog.back")}</Link>
        </EmptyState>
      </>
    );
  }

  const text = postText(post, i18n.language);
  return (
    <>
      <Seo title={metaTitleOf(post, i18n.language)} description={metaDescriptionOf(post, i18n.language)} image={post.cover_image || undefined} jsonLd={jsonLd} />

      <section className="section">
        <div className="container blog-post">
          <Link to="/blog" className="blog-post__back">{t("blog.back")}</Link>
          {i18n.resolvedLanguage === "en" && !text.translated && <p className="form-hint" role="note">{t("blog.spanishOnly")}</p>}
          <p className="blog-post__date">
            {formatDate(post.published_at, i18n.language)} · {t("blog.readTime", { count: readMinutesOf(post, i18n.language) })} · {post.author_name ? t("blog.byAuthor", { name: post.author_name }) : t("blog.byline")}
          </p>
          <h1>{text.title}</h1>
          {(post.category || (post.tags || []).length > 0) && (
            <p className="blog-post__labels">
              {post.category && <Link to={`/blog?categoria=${encodeURIComponent(post.category)}`} className="blog-label blog-label--category">{post.category}</Link>}
              {(post.tags || []).map((tag) => (
                <span key={tag} className="blog-label">#{tag}</span>
              ))}
            </p>
          )}
          {post.cover_image && <img src={post.cover_image} alt="" className="blog-post__cover" decoding="async" />}
          <BlogBody body={text.body} lang={text.lang} />
          <div className="blog-post__share">
            <ShareButton title={text.title} url={`${siteOrigin()}/blog/${slug}`} openUpward />
          </div>
          <GuideBanner className="guide-banner--post" />
          {related.length > 0 && (
            <nav className="blog-post__related" aria-labelledby="blog-related-title">
              <h2 id="blog-related-title">{t("blog.related")}</h2>
              <ul>
                {related.map((item) => (
                  <li key={item.id}>
                    <Link to={`/blog/${item.slug}`}>{postText(item, i18n.language).title}</Link>
                  </li>
                ))}
              </ul>
            </nav>
          )}
        </div>
      </section>
    </>
  );
}
