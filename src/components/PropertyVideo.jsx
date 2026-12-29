import { useState } from "react";
import { useTranslation } from "react-i18next";

const clock = (seconds) => `${Math.floor(seconds / 60)}:${String(Math.round(seconds % 60)).padStart(2, "0")}`;

// Video de la ficha. Si el video es vertical (tipo Reel) se muestra en un
// marco angosto 9:16 en vez de estirarlo al ancho de la columna.
// 686: se ve un cuadro del video como portada (`#t=0.5`) y cuánto dura antes de reproducirlo.
export default function PropertyVideo({ src }) {
  const { t } = useTranslation();
  const [vertical, setVertical] = useState(false);
  const [duration, setDuration] = useState(0);
  return (
    <figure className="property-detail__video">
      <video
        className={vertical ? "property-detail__video--vertical" : undefined}
        src={/^https?:/.test(src) && !src.includes("#") ? `${src}#t=0.5` : src}
        controls
        playsInline
        preload="metadata"
        onLoadedMetadata={(e) => {
          setVertical(e.currentTarget.videoHeight > e.currentTarget.videoWidth);
          if (Number.isFinite(e.currentTarget.duration)) setDuration(e.currentTarget.duration);
        }}
      />
      {duration > 0 && <figcaption className="form-hint">{t("detail.videoDuration", { time: clock(duration) })}</figcaption>}
    </figure>
  );
}
