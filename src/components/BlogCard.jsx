import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { postText, readMinutesOf } from "../lib/blogPosts";

export const formatPostDate = (iso, locale) => new Date(iso).toLocaleDateString(locale === "en" ? "en-US" : "es-MX", { dateStyle: "long" });

// La tarjeta de un artículo: la usan la lista del blog y los relacionados al final de cada artículo.
export default function BlogCard({ post, heading: Heading = "h2" }) {
  const { t, i18n } = useTranslation();
  const text = postText(post, i18n.language);
  return (
    <Link to={`/blog/${post.slug}`} className="card blog-card">
      {post.cover_image ? (
        <img src={post.cover_image} alt="" className="blog-card__image" loading="lazy" decoding="async" />
      ) : (
        <div className="blog-card__image blog-card__image--placeholder" />
      )}
      <div className="blog-card__body">
        <p className="blog-card__date">
          {formatPostDate(post.published_at, i18n.language)} · {t("blog.readTime", { count: readMinutesOf(post, i18n.language) })}
          {post.category ? ` · ${post.category}` : ""}
        </p>
        <Heading className="blog-card__title">{text.title}</Heading>
        {text.excerpt && <p className="blog-card__excerpt">{text.excerpt}</p>}
        {post.author_name && <p className="blog-card__date">{t("blog.byAuthor", { name: post.author_name })}</p>}
      </div>
    </Link>
  );
}
