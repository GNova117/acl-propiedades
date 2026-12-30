import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import useBusinessJsonLd from "../lib/useBusinessJsonLd";
import Seo from "../components/Seo";
import HomeHero from "../components/HomeHero";
import HomeSellBanner from "../components/HomeSellBanner";
import HomeDevelopments from "../components/HomeDevelopments";
import CategoryCard from "../components/CategoryCard";
import Reveal from "../components/Reveal";
import Stars from "../components/Stars";
import Logo from "../components/Logo";
import RecentlyViewed from "../components/RecentlyViewed";
import FeaturedProperties from "../components/FeaturedProperties";
import TrustStats from "../components/TrustStats";
import VideoTours from "../components/VideoTours";
import HomeOpenHouses from "../components/HomeOpenHouses";
import GoogleReviews from "../components/GoogleReviews";
import { db } from "../lib/dataStore";
import { getRecentlyViewedIds } from "../lib/recentlyViewed";
import { buildTrustSummary } from "../lib/trustStats";
import "./Home.css";
import "./Blog.css";

// Las tarjetas de categoría del inicio son contenido curado (imagen + copy
// propios en CategoryCard.jsx/i18n), no la lista completa de tipos — se
// quedan fijas en estos 5 aunque se agreguen más tipos desde
// /admin/zonas; un tipo nuevo solo aparece en el filtro de "/propiedades".
const HOME_CATEGORY_TYPES = ["casa", "departamento", "nave_industrial", "terreno", "local_comercial"];

const MAX_HOME_TESTIMONIALS = 6;
const MAX_HOME_BLOG_POSTS = 3;

export default function Home() {
  const { t, i18n } = useTranslation();
  const businessJsonLd = useBusinessJsonLd();
  const [counts, setCounts] = useState(null);
  // Candidatos a destacadas y a recorridos en video (no todo el catálogo: ver lib/homeData.js).
  // null = aún cargando: la sección se pinta con siluetas para que lo de abajo no brinque al llegar (522).
  const [featuredPool, setFeaturedPool] = useState(null);
  const [videoPool, setVideoPool] = useState([]);
  const [availableCount, setAvailableCount] = useState(0);
  const [soldProperties, setSoldProperties] = useState([]);
  const [salesStats, setSalesStats] = useState(null);
  const [propertyTypes, setPropertyTypes] = useState([]);
  const [testimonials, setTestimonials] = useState([]);
  const [blogPosts, setBlogPosts] = useState([]);
  const [rentCount, setRentCount] = useState(0);
  // Lectura síncrona de localStorage: evita renderizar la sección vacía
  // (con su padding) mientras RecentlyViewed todavía pide los datos frescos.
  const [hasRecentlyViewed] = useState(() => getRecentlyViewedIds().length > 0);

  useEffect(() => {
    let active = true;
    db.getHomeData()
      .then((home) => {
        if (!active) return;
        setFeaturedPool(home.featuredPool);
        setVideoPool(home.videoPool);
        setAvailableCount(home.availableCount);
        setCounts({ casa: 0, departamento: 0, nave_industrial: 0, terreno: 0, ...home.counts });
      })
      .catch(() => active && setFeaturedPool([]));
    // Cifras de ventas: si la función SQL aún no existe, el bloque no se muestra. Solo se piden las propiedades vendidas
    // que se nombran en el bloque (las más recientes), no todo el catálogo.
    db.getPublicSalesStats()
      .then(async (data) => {
        if (!active) return;
        setSalesStats(data);
        const sold = await db.getPropertiesByIds(data?.recent_property_ids).catch(() => []);
        if (active) setSoldProperties(sold);
      })
      .catch(() => {});
    db.getProperties({ activeOnly: true, operation_type: "renta", statuses: ["disponible"], page: 0, pageSize: 1 })
      .then(({ total }) => active && setRentCount(total))
      .catch(() => {});
    db.getPropertyTypes()
      .then((data) => {
        if (active) setPropertyTypes(data);
      })
      .catch(() => {});
    db.getTestimonials({ activeOnly: true, limit: MAX_HOME_TESTIMONIALS })
      .then((data) => {
        if (active) setTestimonials(data.filter((tst) => tst.active).slice(0, MAX_HOME_TESTIMONIALS));
      })
      .catch(() => {});
    db.getBlogPosts({ publishedOnly: true, limit: MAX_HOME_BLOG_POSTS })
      .then((data) => {
        if (active) setBlogPosts(data.slice(0, MAX_HOME_BLOG_POSTS));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const trustSummary = buildTrustSummary(salesStats, soldProperties, { availableCount });

  const typeByKey = (key) => propertyTypes.find((pt) => pt.key === key);

  // Una categoría activa con 0 propiedades se oculta (antes decía "0
  // propiedades disponibles", que hace ver el sitio abandonado) y vuelve a
  // aparecer sola en cuanto se publica una. Las desactivadas desde
  // /admin/zonas sí se quedan, como "Próximamente" — eso es un anuncio
  // intencional del negocio, no un hueco. Mientras no llegan los conteos
  // se muestran todas, para no brincar de 0 tarjetas a N.
  const visibleCategoryTypes = HOME_CATEGORY_TYPES.filter((type) => {
    const typeRecord = typeByKey(type);
    const active = !typeRecord || typeRecord.active !== false;
    return !active || !counts || counts[type] > 0;
  });

  return (
    <div className="home-page">
      <Seo
        absoluteTitle={t("home.seoTitle")}
        description={t("home.seoDescription")}
        jsonLd={businessJsonLd}
      />

      <HomeHero />

      <FeaturedProperties properties={featuredPool} />

      <HomeOpenHouses />

      <section className="section">
        <div className="container">
          <Reveal className="section-heading">
            <span className="section-heading__eyebrow">{t("categories.eyebrow")}</span>
            <h2>{t("categories.title")}</h2>
          </Reveal>
          <div className="home-categories" style={{ "--home-categories-cols": Math.min(visibleCategoryTypes.length + (rentCount > 0 ? 1 : 0), 3) }}>
            {visibleCategoryTypes.map((type, index) => {
              const typeRecord = typeByKey(type);
              return (
                <Reveal key={type} delay={index * 80}>
                  <CategoryCard
                    type={type}
                    count={counts ? (counts[type] ?? 0) : null}
                    active={!typeRecord || typeRecord.active !== false}
                    imageUrl={typeRecord?.image_url}
                  />
                </Reveal>
              );
            })}
            {/* 598: «Rentas» tiene su propia página; aparece cuando hay alguna publicada. */}
            {rentCount > 0 && (
              <Reveal>
                <CategoryCard type="renta" count={rentCount} />
              </Reveal>
            )}
          </div>
        </div>
      </section>

      <HomeDevelopments />

      <HomeSellBanner />

      <TrustStats summary={trustSummary} />

      <VideoTours properties={videoPool} />

      {hasRecentlyViewed && (
        <section className="section">
          <div className="container">
            <Reveal>
              <RecentlyViewed />
            </Reveal>
          </div>
        </section>
      )}

      {testimonials.length > 0 && (
        <section className="section">
          <div className="container">
            <Reveal className="section-heading">
              <span className="section-heading__eyebrow">{t("testimonials.homeEyebrow")}</span>
              <h2>{t("testimonials.homeTitle")}</h2>
            </Reveal>
            <div className="testimonials-grid">
              {testimonials.map((testimonial, index) => (
                <Reveal key={testimonial.id} delay={(index % 6) * 70}>
                  <div className="card testimonial-card">
                    <Stars rating={testimonial.rating} />
                    <p className="testimonial-card__quote">&ldquo;{testimonial.quote}&rdquo;</p>
                    <p className="testimonial-card__name">{testimonial.name}</p>
                    {testimonial.role && <p className="testimonial-card__role">{testimonial.role}</p>}
                  </div>
                </Reveal>
              ))}
            </div>
            <div style={{ textAlign: "center", marginTop: "1.5rem" }}>
              <Link to="/testimonios" className="btn btn-outline">{t("testimonials.viewAll")}</Link>
            </div>
          </div>
        </section>
      )}

      <GoogleReviews />

      {blogPosts.length > 0 && (
        <section className="section">
          <div className="container">
            <Reveal className="section-heading">
              <span className="section-heading__eyebrow">{t("blog.homeEyebrow")}</span>
              <h2>{t("blog.homeTitle")}</h2>
            </Reveal>
            <div className="blog-grid">
              {blogPosts.map((post, index) => (
                <Reveal key={post.id} delay={(index % 6) * 70}>
                  <Link to={`/blog/${post.slug}`} className="card blog-card">
                    {post.cover_image ? (
                      <img src={post.cover_image} alt="" className="blog-card__image" loading="lazy" decoding="async" />
                    ) : (
                      <div className="blog-card__image blog-card__image--placeholder" aria-hidden="true">
                        <Logo size="sm" />
                      </div>
                    )}
                    <div className="blog-card__body">
                      <p className="blog-card__date">
                        {new Date(post.published_at).toLocaleDateString(i18n.language === "en" ? "en-US" : "es-MX", { dateStyle: "long" })}
                      </p>
                      <h3 className="blog-card__title">{post.title}</h3>
                      {post.excerpt && <p className="blog-card__excerpt">{post.excerpt}</p>}
                    </div>
                  </Link>
                </Reveal>
              ))}
            </div>
            <div style={{ textAlign: "center", marginTop: "1.5rem" }}>
              <Link to="/blog" className="btn btn-outline">{t("blog.viewAll")}</Link>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
