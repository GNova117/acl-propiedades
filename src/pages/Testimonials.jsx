import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import Seo from "../components/Seo";
import Reveal from "../components/Reveal";
import Stars from "../components/Stars";
import LoadingState from "../components/LoadingState";
import EmptyState from "../components/EmptyState";
import LoadFailed from "../components/LoadFailed";
import { contactPathWithMessage } from "../lib/contactPrefill";
import GoogleReviews from "../components/GoogleReviews";
import { db } from "../lib/dataStore";
import { monthYear, videoLink } from "../lib/testimonialMedia";
import { propertyPath } from "../lib/propertyUrl.js";
import "./Home.css";
import "./Testimonials.css";

// Lo que acompaña a un testimonio: de dónde viene, cuándo, la propiedad que compró (si todavía se puede abrir) y el video.
function TestimonialExtras({ testimonial, property, language }) {
  const { t } = useTranslation();
  const video = videoLink(testimonial.video_url);
  const when = monthYear(testimonial.testimonial_date, language === "en" ? "en-US" : "es-MX");
  const source = testimonial.source && testimonial.source !== "directo" ? t(`testimonials.sources.${testimonial.source}`) : "";
  const line = [source, when].filter(Boolean).join(" · ");
  if (!line && !property && !video) return null;
  return (
    <div className="testimonial-card__extras">
      {line && <p className="testimonial-card__meta">{line}</p>}
      {property && (
        <p className="testimonial-card__meta">
          {t("testimonials.bought")} <Link to={propertyPath(property)}>{property.title}</Link>
        </p>
      )}
      {video?.kind === "file" && <video className="testimonial-card__video" controls preload="none" src={video.url} aria-label={t("testimonials.videoOf", { name: testimonial.name })} />}
      {video?.kind === "link" && (
        <a className="btn btn-outline btn-sm" href={video.url} target="_blank" rel="noopener noreferrer">
          {t("testimonials.watchVideo", { host: video.host })}
        </a>
      )}
    </div>
  );
}

// 302: el inicio solo muestra los primeros testimonios; esta página los trae todos, y debajo van las reseñas de Google.
export default function Testimonials() {
  const { t, i18n } = useTranslation();
  const [items, setItems] = useState([]);
  const [linked, setLinked] = useState({}); // propiedades ligadas que se pueden ver en el sitio, por id
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setFailed(false);
    db.getTestimonials()
      .then((data) => {
        if (!active) return;
        const visible = data.filter((item) => item.active);
        setItems(visible);
        // 374: la propiedad que compraron, solo si todavía se puede abrir en el sitio.
        const ids = [...new Set(visible.map((item) => item.property_id).filter(Boolean))];
        if (ids.length) {
          db.getPropertiesByIds(ids)
            .then((list) => active && setLinked(Object.fromEntries(list.map((property) => [property.id, property]))))
            .catch(() => {});
        }
      })
      .catch(() => active && setFailed(true))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [reloadKey]);

  return (
    <>
      <Seo title={t("testimonials.pageTitle")} description={t("testimonials.pageSeoDescription")} />
      <section className="section">
        <div className="container">
          <Reveal className="section-heading">
            <span className="section-heading__eyebrow">{t("testimonials.homeEyebrow")}</span>
            <h1>{t("testimonials.pageTitle")}</h1>
            <p>{t("testimonials.pageSubtitle")}</p>
          </Reveal>
          {loading ? (
            // 531: siluetas del tamaño de las tarjetas; con tres renglones el pie de página saltaba hacia abajo al llegar los datos.
            <LoadingState variant="cards" count={3} />
          ) : failed ? (
            <LoadFailed onRetry={() => setReloadKey((n) => n + 1)} />
          ) : items.length === 0 ? (
            <EmptyState illustration="heart" title={t("testimonials.pageEmptyTitle")} text={t("testimonials.pageEmptyText")}>
              <Link to="/propiedades" className="btn btn-primary">{t("featured.cta")}</Link>
            </EmptyState>
          ) : (
            <div className="testimonials-page__grid">
              {items.map((testimonial) => (
                <div key={testimonial.id} className="card testimonial-card">
                  <Stars rating={testimonial.rating} />
                  <p className="testimonial-card__quote">&ldquo;{testimonial.quote}&rdquo;</p>
                  <div className="testimonial-card__person">
                    {testimonial.photo_url && <img src={testimonial.photo_url} alt="" className="testimonial-card__photo" loading="lazy" decoding="async" />}
                    <div>
                      <p className="testimonial-card__name">{testimonial.name}</p>
                      {testimonial.role && <p className="testimonial-card__role">{testimonial.role}</p>}
                    </div>
                  </div>
                  <TestimonialExtras testimonial={testimonial} property={linked[testimonial.property_id]} language={i18n.language} />
                </div>
              ))}
            </div>
          )}
          {/* 778: la opinión llega a Mensajes del panel, donde se revisa antes de publicarla. */}
          <p className="testimonials-page__leave">
            <Link to={contactPathWithMessage(t("testimonials.leaveMessage"))} className="btn btn-outline">{t("testimonials.leave")}</Link>
          </p>
        </div>
      </section>
      <GoogleReviews />
    </>
  );
}
