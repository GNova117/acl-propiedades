import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import ResponsiveImg from "./ResponsiveImg";
import "./PropertyImageCarousel.css";

// La tarjeta ocupa todo el ancho en teléfono y unos 400 px en computadora.
const CARD_SIZES = "(max-width: 640px) 100vw, 400px";

// Fotos deslizables dentro de la tarjeta del listado: con el dedo (el navegador
// engancha cada foto al deslizar) y con flechas en computadora. Solo se baja la
// primera foto hasta que alguien toca, pasa el cursor o enfoca la tarjeta: con 24
// tarjetas por página, bajar 6 fotos de cada una de golpe sería demasiado.
// 549: `priority` (las primeras tarjetas del listado) baja la primera foto de inmediato y con prioridad alta: es lo más
// grande que ve la persona al abrir /propiedades y antes esperaba a que el navegador decidiera que estaba en pantalla.
// 647: la foto es un enlace de verdad (botón central, «abrir en otra pestaña»). Los botones de la tarjeta son sus hermanos, no
// van dentro (251); el título sigue siendo el enlace para teclado y lector de pantalla.
function PhotoLink({ href, linkState, label, className, children }) {
  if (!href) return children;
  return (
    <Link to={href} state={linkState} className={className} tabIndex={-1} aria-label={label} draggable="false">
      {children}
    </Link>
  );
}

export default function PropertyImageCarousel({ images, alt, priority = false, href, linkState }) {
  const { t } = useTranslation();
  const trackRef = useRef(null);
  const [index, setIndex] = useState(0);
  const [activated, setActivated] = useState(false);

  // Sin fotos la tarjeta no deja un hueco: se muestra la imagen de reemplazo.
  if (images.length === 0) return <img src="/sin-foto.svg" alt="" loading="lazy" decoding="async" />;
  const first = priority ? { loading: "eager", fetchPriority: "high" } : { loading: "lazy" };
  if (images.length === 1) {
    return (
      <PhotoLink href={href} linkState={linkState} label={alt} className="card-carousel__link">
        <ResponsiveImg src={images[0]} sizes={CARD_SIZES} alt={alt} {...first} decoding="async" />
      </PhotoLink>
    );
  }

  const visible = activated ? images : images.slice(0, 1);

  const onScroll = () => {
    const track = trackRef.current;
    if (!track || !track.clientWidth) return;
    setIndex(Math.round(track.scrollLeft / track.clientWidth));
  };

  const go = (event, delta) => {
    // La tarjeta entera es un enlace a la ficha: las flechas no deben abrirla.
    event.preventDefault();
    event.stopPropagation();
    const track = trackRef.current;
    if (!track) return;
    setActivated(true);
    const next = Math.min(Math.max(index + delta, 0), images.length - 1);
    track.scrollTo({ left: next * track.clientWidth, behavior: "smooth" });
  };

  return (
    <div
      className="card-carousel"
      onPointerEnter={() => setActivated(true)}
      onTouchStart={() => setActivated(true)}
      onFocus={() => setActivated(true)}
    >
      <div className="card-carousel__track" ref={trackRef} onScroll={onScroll}>
        {visible.map((src, i) => (
          <PhotoLink key={src} href={href} linkState={linkState} label={alt} className="card-carousel__slide card-carousel__link">
            <ResponsiveImg
              className={href ? undefined : "card-carousel__slide"}
              src={src}
              sizes={CARD_SIZES}
              alt={i === 0 ? alt : ""}
              {...(i === 0 ? first : {})}
              decoding="async"
              draggable="false"
            />
          </PhotoLink>
        ))}
      </div>
      {index > 0 && (
        <button type="button" className="card-carousel__nav card-carousel__nav--prev" onClick={(e) => go(e, -1)} aria-label={t("gallery.prev")}>
          ‹
        </button>
      )}
      {index < images.length - 1 && (
        <button type="button" className="card-carousel__nav card-carousel__nav--next" onClick={(e) => go(e, 1)} aria-label={t("gallery.next")}>
          ›
        </button>
      )}
      <span className="card-carousel__dots" aria-hidden="true">
        {images.map((src, i) => (
          <span key={src} className={i === index ? "is-active" : ""} />
        ))}
      </span>
    </div>
  );
}
