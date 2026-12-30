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
import BlogCard from "../components/BlogCard";
import { headingsOf } from "../lib/blogMarkdown";
import { urlSlug } from "../lib/slug";
import { blogListPath, formatPostDate, metaDescriptionOf, metaTitleOf, postText, readMinutesOf, relatedPosts, updatedLaterThanPublished } from "../lib/blogPosts";
import { siteOrigin } from "../lib/site";
import ShareButton from "../components/ShareButton";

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

  // 775: si quien firma es alguien del equipo, se presenta con su foto y su página.
  const [author, setAuthor] = useState(null);
  useEffect(() => {
    setAuthor(null);
    if (!post?.author_name) return undefined;
    let active = true;
    db.getAdvisors()
      .then((list) => active && setAuthor(list.find((a) => a.active !== false && a.show_in_team !== false && urlSlug(a.name) === urlSlug(post.author_name)) || null))
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [post]);

  const jsonLd = useMemo(() => {
    if (!post || typeof window === "undefined") return undefined;
    const authorUrl = author?.slug ? `${siteOrigin()}/asesor/${author.slug}` : undefined;
    return articleJsonLd({ post: { ...post, ...postText(post, i18n.language) }, url: `${siteOrigin()}/blog/${slug}`, siteUrl: siteOrigin(), authorUrl });
  }, [post, slug, i18n.language, author]);
  const article = useMemo(
    () => (post ? { publishedTime: post.published_at, modifiedTime: post.updated_at || post.published_at, author: post.author_name || "" } : undefined),
    [post],
  );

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
  const headings = headingsOf(text.body);
  return (
    <>
      <Seo title={metaTitleOf(post, i18n.language)} description={metaDescriptionOf(post, i18n.language)} image={post.cover_image || undefined} imageAlt={post.cover_alt || undefined} article={article} jsonLd={jsonLd} />

      <section className="section">
        <div className="container blog-post">
          <Link to="/blog" className="blog-post__back">{t("blog.back")}</Link>
          {i18n.resolvedLanguage === "en" && !text.translated && <p className="form-hint" role="note">{t("blog.spanishOnly")}</p>}
          <p className="blog-post__date">
            {formatPostDate(post.published_at, i18n.language)} · {t("blog.readTime", { count: readMinutesOf(post, i18n.language) })} · {post.author_name ? t("blog.byAuthor", { name: post.author_name }) : t("blog.byline")}
            {updatedLaterThanPublished(post) && <> · {t("blog.updatedOn", { date: formatPostDate(post.updated_at, i18n.language) })}</>}
          </p>
          <h1>{text.title}</h1>
          {(post.category || (post.tags || []).length > 0) && (
            <p className="blog-post__labels">
              {post.category && <Link to={`/blog?categoria=${encodeURIComponent(post.category)}`} className="blog-label blog-label--category">{post.category}</Link>}
              {(post.tags || []).map((tag) => (
                <Link key={tag} to={blogListPath({ tag })} className="blog-label">#{tag}</Link>
              ))}
            </p>
          )}
          {post.cover_image && <img src={post.cover_image} alt={post.cover_alt || ""} className="blog-post__cover" decoding="async" />}
          {post.cover_image && post.cover_caption && <p className="blog-post__caption">{post.cover_caption}</p>}
          {headings.length > 3 && (
            <nav className="card blog-post__toc" aria-label={t("blog.toc")}>
              <strong>{t("blog.toc")}</strong>
              <ul>
                {headings.map((heading) => (
                  <li key={heading.id} className={heading.level === 3 ? "is-sub" : undefined}>
                    <a href={`#${heading.id}`}>{heading.text}</a>
                  </li>
                ))}
              </ul>
            </nav>
          )}
          <BlogBody body={text.body} lang={text.lang} />
          {author && (
            <aside className="card blog-post__author">
              {author.photo_url && <img src={author.photo_url} alt="" loading="lazy" decoding="async" />}
              <div>
                <p><strong>{author.name}</strong></p>
                {author.bio && <p className="form-hint">{author.bio}</p>}
                {author.slug && <p><Link to={`/asesor/${author.slug}`}>{t("advisorPage.viewProfileOf", { name: author.name })}</Link></p>}
              </div>
            </aside>
          )}
          <div className="blog-post__share">
            <ShareButton title={text.title} url={`${siteOrigin()}/blog/${slug}`} openUpward />
          </div>
          <GuideBanner className="guide-banner--post" />
          {related.length > 0 && (
            <nav className="blog-post__related" aria-labelledby="blog-related-title">
              <h2 id="blog-related-title">{t("blog.related")}</h2>
              <div className="blog-post__related-grid">
                {related.map((item) => (
                  <BlogCard key={item.id} post={item} heading="h3" />
                ))}
              </div>
            </nav>
          )}
        </div>
      </section>
    </>
  );
}
