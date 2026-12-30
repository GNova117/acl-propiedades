import { useEffect, useState } from "react";

// 527: barra de secciones de la ficha de un desarrollo (Modelos · Plano · Lotes · Amenidades · Contacto). La página de una
// privada mide más de 13,000 px en celular; con esta barra fija bajo el encabezado se salta a cada parte y se ve en cuál va.
// `sections`: [{ id, label }] en el orden de la página; cada id es el de su <section>.
export default function DevelopmentSectionNav({ sections, label }) {
  // Ninguna marcada mientras se ve la portada (todavía no se llega a «Modelos»).
  const [active, setActive] = useState(null);
  const key = sections.map((s) => s.id).join(",");

  // La sección activa es la primera (en orden) que ocupa la franja alta de la pantalla, bajo el encabezado y esta barra.
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return undefined;
    const ids = key.split(",");
    const seen = new Map();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) seen.set(entry.target.id, entry.isIntersecting);
        setActive(ids.find((id) => seen.get(id)) ?? null);
      },
      { rootMargin: "-140px 0px -55% 0px" },
    );
    for (const id of ids) {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    }
    return () => observer.disconnect();
  }, [key]);

  // La pestaña activa a la vista dentro de la barra (en celular la barra se desliza de lado).
  useEffect(() => {
    // 711: de vuelta arriba (sin sección activa) la barra regresa al principio.
    if (!active) {
      const list = document.querySelector(".dev-section-nav ul");
      if (list) list.scrollLeft = 0;
      return;
    }
    const link = document.querySelector(`.dev-section-nav a[data-section="${active}"]`);
    const bar = link?.parentElement?.parentElement;
    if (!link || !bar || bar.scrollWidth <= bar.clientWidth) return;
    bar.scrollTo({ left: link.offsetLeft - (bar.clientWidth - link.offsetWidth) / 2, behavior: "auto" });
  }, [active]);

  const go = (event, id) => {
    const target = document.getElementById(id);
    if (!target) return;
    event.preventDefault();
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    target.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    setActive(id);
  };

  return (
    <nav className="dev-section-nav" aria-label={label}>
      <ul className="container">
        {sections.map(({ id, label: text }) => (
          <li key={id}>
            <a href={`#${id}`} data-section={id} aria-current={active === id ? "true" : undefined} onClick={(e) => go(e, id)}>
              {text}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
