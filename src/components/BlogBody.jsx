import { Link } from "react-router-dom";
import { headingsOf, parseBlogBody } from "../lib/blogMarkdown";

// Texto en línea del artículo: enlaces internos con <Link>, externos en pestaña nueva, negritas.
function Inline({ parts }) {
  return parts.map((part, i) => {
    if (part.type === "bold") return <strong key={i}>{part.text}</strong>;
    if (part.type !== "link") return <span key={i}>{part.text}</span>;
    return part.external || part.href.startsWith("mailto:") || part.href.startsWith("tel:") ? (
      <a key={i} href={part.href} target={part.external ? "_blank" : undefined} rel={part.external ? "noopener noreferrer" : undefined}>
        {part.text}
      </a>
    ) : (
      <Link key={i} to={part.href}>
        {part.text}
      </Link>
    );
  });
}

function BlogBlock({ block, id }) {
  if (block.type === "heading") {
    const Tag = block.level === 2 ? "h2" : "h3";
    return (
      <Tag id={id}>
        <Inline parts={block.inline} />
      </Tag>
    );
  }
  if (block.type === "image") return <img src={block.src} alt={block.alt} loading="lazy" decoding="async" className="blog-post__figure" />;
  if (block.type === "list") {
    const List = block.ordered ? "ol" : "ul";
    return (
      <List>
        {block.items.map((item, i) => (
          <li key={i}>
            <Inline parts={item} />
          </li>
        ))}
      </List>
    );
  }
  return (
    <p>
      <Inline parts={block.inline} />
    </p>
  );
}

// El cuerpo de un artículo ya armado (lo usan la página pública y la vista previa del panel).
export default function BlogBody({ body, lang = "es" }) {
  const anchors = headingsOf(body);
  let next = 0;
  return (
    <div className="blog-post__body" lang={lang}>
      {parseBlogBody(body).map((block, i) => (
        <BlogBlock key={i} block={block} id={block.type === "heading" ? anchors[next++]?.id : undefined} />
      ))}
    </div>
  );
}
