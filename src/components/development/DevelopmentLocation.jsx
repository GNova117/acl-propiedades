import { lazy, Suspense } from "react";
import { useTranslation } from "react-i18next";
import LoadingState from "../LoadingState";
import TravelTime from "../TravelTime";
import { directionsUrl, streetViewUrl, wazeUrl } from "../../lib/mapLinks";

const PropertyMap = lazy(() => import("../PropertyMap"));

// 701/702: el mismo mapa de la ficha de una casa, con cómo llegar y cuánto se tarda desde el trabajo.
export default function DevelopmentLocation({ development, fromPrice }) {
  const { t } = useTranslation();
  const place = {
    id: development.id,
    title: development.name,
    lat: Number(development.lat),
    lng: Number(development.lng),
    type: "casa",
    price: fromPrice,
    zone: development.zone,
  };
  const links = [
    [directionsUrl(place), t("mapLinks.directions")],
    [streetViewUrl(place), t("mapLinks.streetView")],
    [wazeUrl(place), t("mapLinks.waze")],
  ];
  return (
    <>
      {development.address && <p>{development.address}</p>}
      <Suspense fallback={<LoadingState />}>
        <PropertyMap properties={[place]} height={360} tapToMove plain />
      </Suspense>
      <div className="dev-location__links">
        {links.map(([href, label]) => (
          <a key={label} className="btn btn-outline btn-sm" href={href} target="_blank" rel="noopener noreferrer">
            {label}
          </a>
        ))}
      </div>
      <TravelTime property={place} />
    </>
  );
}
