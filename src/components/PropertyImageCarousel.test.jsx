import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import PropertyImageCarousel from "./PropertyImageCarousel.jsx";

const firstImg = (html) => html.match(/<img[^>]*>/)[0];

describe("PropertyImageCarousel · 549 prioridad de la primera foto", () => {
  for (const images of [["/a.jpg"], ["/a.jpg", "/b.jpg", "/c.jpg"]]) {
    it(`con ${images.length} foto(s): normal espera (lazy); con prioridad se pide ya y con prioridad alta`, () => {
      const normal = firstImg(renderToStaticMarkup(<PropertyImageCarousel images={images} alt="Casa" />));
      expect(normal).toContain('loading="lazy"');
      expect(normal).not.toContain("fetchpriority");

      const urgent = firstImg(renderToStaticMarkup(<PropertyImageCarousel images={images} alt="Casa" priority />));
      expect(urgent).toContain('loading="eager"');
      expect(urgent).toContain('fetchPriority="high"');
      expect(urgent).toContain('alt="Casa"');
    });
  }
});
