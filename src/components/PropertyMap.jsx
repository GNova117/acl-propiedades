import ResponsiveImg from "./ResponsiveImg";
import MapA11y from "./MapA11y";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { MapContainer, TileLayer, LayersControl, Marker, Popup, Circle, useMap, useMapEvents } from "react-leaflet";
import L from "leaflet";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { formatMXN, formatArea, propertyTypeLabel } from "../lib/format";
import "leaflet/dist/leaflet.css";
import "./PropertyMap.css";
import { propertyPath } from "../lib/propertyUrl.js";
import { formatCompactMXN } from "../lib/priceRanges";
import { readMapView, saveMapView } from "../lib/mapView";

const TYPE_COLORS = {
  casa: "#1565c0",
  departamento: "#2f9bdc",
  nave_industrial: "#0d3b73",
  terreno: "#1e8e5a",
  local_comercial: "#b45309",
};

const TYPE_SYMBOLS = {
  casa: "M3 11.5 12 4l9 7.5M5.5 9.8V20h5v-6h3v6h5V9.8",
  departamento: "M4 21V4h10v17M14 9h6v12M7 8h1M7 12h1M7 16h1M11 8h1M11 12h1M11 16h1M17 12h1M17 16h1",
  nave_industrial: "M3 21V11l5 3v-3l5 3v-3l5 3v7H3ZM6 21v-5M12 21v-5M18 21v-5",
  terreno: "M3 20h18M5 20V8h14v12M9 8V4h2v4M13 8V4h2v4",
  local_comercial: "M4 4h16l1 5H3l1-5ZM3 9a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0M5 12v8h14v-8M10 20v-5h4v5",
};

function buildIcon(type, price, highlighted) {
  const color = TYPE_COLORS[type] || TYPE_COLORS.casa;
  const path = TYPE_SYMBOLS[type] || TYPE_SYMBOLS.casa;
  const html = `
    <div class="map-marker${highlighted ? " is-highlighted" : ""}" style="background:${color}">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="${path}" />
      </svg>
    </div>${price ? `<span class="map-marker__price${highlighted ? " is-highlighted" : ""}">${price}</span>` : ""}`;
  return L.divIcon({
    html,
    className: "map-marker-wrapper",
    iconSize: [32, 32],
    iconAnchor: [16, 30],
    popupAnchor: [0, -28],
  });
}

const ICON_CACHE = {};
function getIcon(type, price = "", highlighted = false) {
  const key = `${type}|${price}|${highlighted}`;
  if (!ICON_CACHE[key]) ICON_CACHE[key] = buildIcon(type, price, highlighted);
  return ICON_CACHE[key];
}
// 654: «$2.4 M» bajo el pin, para no abrirlos uno por uno.
const shortPrice = (p) => (Number(p.price) > 0 ? formatCompactMXN(p.price) : "");

const CLUSTER_ICON_CACHE = {};
function getClusterIcon(count, highlighted = false) {
  const key = `${count}|${highlighted}`;
  if (!CLUSTER_ICON_CACHE[key]) {
    const size = count < 10 ? 36 : count < 50 ? 44 : 52;
    CLUSTER_ICON_CACHE[key] = L.divIcon({
      html: `<div class="map-cluster${highlighted ? " is-highlighted" : ""}" style="width:${size}px;height:${size}px">${count}</div>`,
      className: "map-cluster-wrapper",
      iconSize: [size, size],
    });
  }
  return CLUSTER_ICON_CACHE[key];
}

// `suppress`: bandera compartida con AreaSearchButton para que el ajuste
// automático del mapa no se confunda con que la persona lo movió. `skip`: con
// una zona buscada el mapa no se reajusta a los resultados (la persona ya
// eligió dónde mirar).
// Solo propiedades con coordenadas de verdad: con lat/lng vacíos o nulos `fitBounds` recibía límites inválidos y el mapa se quedaba en [null, null].
const hasCoordinates = (p) => Number.isFinite(Number(p.lat)) && Number.isFinite(Number(p.lng)) && p.lat !== null && p.lng !== null && p.lat !== "" && p.lng !== "";

function FitBounds({ properties, suppress, skip, keep }) {
  const map = useMap();
  useEffect(() => {
    // Las mismas propiedades sobre una posición conservada: no se reajusta.
    if (keep.current === idsOf(properties)) return;
    keep.current = "";
    const located = properties.filter(hasCoordinates);
    if (located.length === 0 || skip) return;
    const bounds = L.latLngBounds(located.map((p) => [Number(p.lat), Number(p.lng)]));
    if (suppress) suppress.current = true;
    // Sin animación: el ajuste inicial no la necesita, y si el mapa se desmonta (p. ej. al volver al
    // listado) mientras la animación sigue, Leaflet toca un panel ya destruido y lanza
    // "Cannot read properties of undefined (reading '_leaflet_pos')".
    map.fitBounds(bounds, { padding: [40, 40], maxZoom: 14, animate: false });
    if (suppress) setTimeout(() => (suppress.current = false), 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [properties]);
  return null;
}

const idsOf = (properties) => properties.map((p) => p.id).join(",");

// 651/695: se anota dónde quedó el mapa (al pasar a pantalla completa o volver de una ficha se abre ahí mismo).
function KeepView({ viewRef, properties, storageKey }) {
  const map = useMapEvents({
    moveend: () => {
      const { lat, lng } = map.getCenter();
      viewRef.current = { center: [lat, lng], zoom: map.getZoom(), ids: idsOf(properties) };
      saveMapView(storageKey, viewRef.current);
    },
  });
  return null;
}

// 652: en pantalla completa la rueda acerca; en la vista normal solo con Ctrl (si no, la página no se podría desplazar), y se avisa.
function WheelZoom({ fullscreen }) {
  const { t } = useTranslation();
  const map = useMap();
  const [hint, setHint] = useState(false);
  useEffect(() => {
    if (fullscreen) {
      map.scrollWheelZoom.enable();
      return () => map.scrollWheelZoom.disable();
    }
    const node = map.getContainer();
    let timer;
    let last = 0;
    const onWheel = (event) => {
      if (event.ctrlKey || event.metaKey) {
        event.preventDefault();
        setHint(false);
        if (Date.now() - last < 200) return;
        last = Date.now();
        map.setZoom(map.getZoom() + (event.deltaY < 0 ? 1 : -1));
        return;
      }
      setHint(true);
      clearTimeout(timer);
      timer = setTimeout(() => setHint(false), 1500);
    };
    node.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      clearTimeout(timer);
      node.removeEventListener("wheel", onWheel);
    };
  }, [fullscreen, map]);
  return hint ? <div className="map-wheel-hint">{t("properties.mapWheelHint")}</div> : null;
}

// "Buscar en esta zona": aparece cuando la persona mueve o acerca el mapa y,
// al tocarlo, avisa los límites visibles para que el listado se quede solo con
// lo que hay ahí.
function AreaSearchButton({ onSearchArea, suppress }) {
  const { t } = useTranslation();
  const map = useMap();
  const [dirty, setDirty] = useState(false);
  useMapEvents({
    moveend: () => {
      if (!suppress.current) setDirty(true);
    },
  });
  if (!dirty) return null;
  return (
    <div
      className="map-area-search"
      ref={(el) => {
        if (el) {
          L.DomEvent.disableClickPropagation(el);
          L.DomEvent.disableScrollPropagation(el);
        }
      }}
    >
      <button
        type="button"
        onClick={() => {
          const b = map.getBounds();
          setDirty(false);
          onSearchArea({ south: b.getSouth(), west: b.getWest(), north: b.getNorth(), east: b.getEast() });
        }}
      >
        {t("properties.searchThisArea")}
      </button>
    </div>
  );
}

// Agrupa los marcadores que caen a menos de CLUSTER_PIXEL_RADIUS px entre sí
// EN LA PANTALLA (no en grados de lat/lng, que no son a escala real) — así
// el agrupamiento se ve igual de apretado en cualquier zoom. Se recalcula
// solo al mover/hacer zoom, no en cada render.
const CLUSTER_PIXEL_RADIUS = 56;

function clusterByPixelDistance(map, properties) {
  const points = properties
    .filter(hasCoordinates)
    .map((p) => ({ property: p, point: map.latLngToLayerPoint([Number(p.lat), Number(p.lng)]) }));
  const used = new Array(points.length).fill(false);
  const groups = [];
  for (let i = 0; i < points.length; i++) {
    if (used[i]) continue;
    const group = [points[i].property];
    used[i] = true;
    for (let j = i + 1; j < points.length; j++) {
      if (used[j]) continue;
      if (points[i].point.distanceTo(points[j].point) <= CLUSTER_PIXEL_RADIUS) {
        group.push(points[j].property);
        used[j] = true;
      }
    }
    groups.push(group);
  }
  return groups;
}

function clusterCenter(properties) {
  const lat = properties.reduce((sum, p) => sum + p.lat, 0) / properties.length;
  const lng = properties.reduce((sum, p) => sum + p.lng, 0) / properties.length;
  return [lat, lng];
}

// Radio del círculo de una propiedad con ubicación aproximada: el punto guardado está a menos de ~350 m del real (ver la migración
// 0122), así que 500 m lo contiene siempre sin delatar la calle.
const APPROXIMATE_RADIUS_M = 500;

function PropertyPopup({ property }) {
  const { t } = useTranslation();
  return (
    <Popup>
      <div className="map-popup">
        {property.main_image && <ResponsiveImg src={property.main_image} sizes="240px" alt={property.title} loading="lazy" decoding="async" />}
        <strong>{property.title}</strong>
        <span className="map-popup__price">{formatMXN(property.price)}</span>
        <span className="map-popup__area">
          {[formatArea(property.area_m2), property.bedrooms != null && `${property.bedrooms} ${t("properties.bedroomsWord", { count: Number(property.bedrooms) })}`, property.bathrooms != null && `${property.bathrooms} ${t("properties.bathroomsWord", { count: Number(property.bathrooms) })}`].filter(Boolean).join(" · ")}
        </span>
        <Link to={propertyPath(property)} className="btn btn-primary btn-sm">
          {t("properties.viewDetail")}
        </Link>
      </div>
    </Popup>
  );
}

// 653: propiedades en el mismo punto (o ya en el máximo acercamiento) no se pueden separar: se listan.
const STACK_ZOOM = 17;
const samePoint = (group) => group.every((p) => Math.abs(p.lat - group[0].lat) < 0.0001 && Math.abs(p.lng - group[0].lng) < 0.0001);

function ClusteredMarkers({ properties, highlightId, plain }) {
  const { t } = useTranslation();
  const map = useMap();
  // Las de ubicación aproximada van como círculo (nunca como punto) y no se agrupan con las demás.
  const exact = properties.filter((p) => !p.location_approximate && hasCoordinates(p));
  const approximate = properties.filter((p) => p.location_approximate && hasCoordinates(p));
  const [groups, setGroups] = useState(() => clusterByPixelDistance(map, exact));

  const recompute = () => setGroups(clusterByPixelDistance(map, exact));

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(recompute, [properties]);
  useMapEvents({ zoomend: recompute, moveend: recompute });

  const circles = approximate.map((property) => (
    <Circle
      key={`approx-${property.id}`}
      center={[property.lat, property.lng]}
      radius={APPROXIMATE_RADIUS_M}
      pathOptions={{ color: TYPE_COLORS[property.type] || TYPE_COLORS.casa, fillOpacity: 0.2, weight: 2 }}
    >
      <PropertyPopup property={property} />
    </Circle>
  ));

  return [circles, ...groups.map((group, i) => {
    if (group.length === 1) {
      const property = group[0];
      return (
        <Marker key={property.id} position={[property.lat, property.lng]} icon={getIcon(property.type, shortPrice(property), property.id === highlightId)} title={property.title} alt={property.title}>
          {!plain && <PropertyPopup property={property} />}
        </Marker>
      );
    }
    const stacked = samePoint(group) || map.getZoom() >= STACK_ZOOM;
    return (
      <Marker
        key={`cluster-${i}-${group.length}-${stacked}`}
        position={clusterCenter(group)}
        icon={getClusterIcon(group.length, group.some((p) => p.id === highlightId))}
        title={t("propertyMap.cluster", { count: group.length })}
        alt={t("propertyMap.cluster", { count: group.length })}
        eventHandlers={{
          click: () => {
            if (stacked) return; // se abre la lista
            const bounds = L.latLngBounds(group.map((p) => [p.lat, p.lng]));
            map.fitBounds(bounds, { padding: [60, 60], maxZoom: 17 });
          },
        }}
      >
        {stacked && (
          <Popup>
            <ul className="map-popup map-popup--list">
              {group.map((p) => (
                <li key={p.id}>
                  <Link to={propertyPath(p)}>{p.title}</Link> <span>{shortPrice(p)}</span>
                </li>
              ))}
            </ul>
          </Popup>
        )}
      </Marker>
    );
  })];
}

// 305: leyenda de colores de los marcadores (solo los tipos que de verdad hay en el mapa).
function MapLegend({ properties }) {
  const { t } = useTranslation();
  const types = [...new Set(properties.filter(hasCoordinates).map((p) => p.type))].filter((type) => TYPE_COLORS[type]);
  if (types.length < 2) return null;
  return (
    <ul className="map-legend" aria-label={t("properties.mapLegend")}>
      {types.map((type) => (
        <li key={type}>
          <span className="map-legend__dot" style={{ background: TYPE_COLORS[type] }} aria-hidden="true" />
          {propertyTypeLabel(t, type)}
        </li>
      ))}
    </ul>
  );
}

function FullscreenButton({ fullscreen, onToggle }) {
  const { t } = useTranslation();
  const map = useMap();
  useEffect(() => {
    // Leaflet cachea el tamaño del contenedor: al cambiar entre tamaño
    // normal y pantalla completa hay que avisarle que vuelva a medir.
    const id = setTimeout(() => map.invalidateSize(), 80);
    return () => clearTimeout(id);
  }, [fullscreen, map]);

  return (
    <button type="button" className="map-fullscreen-btn" onClick={onToggle}>
      {fullscreen ? t("properties.mapExitFullscreen") : t("properties.mapFullscreen")}
    </button>
  );
}

// 684: en el teléfono, el mapa de la ficha no se mueve hasta tocarlo (antes, al bajar con el dedo se movía el mapa y no la página).
function TapToMove({ fullscreen }) {
  const { t } = useTranslation();
  const map = useMap();
  const [locked, setLocked] = useState(() => window.matchMedia?.("(pointer: coarse)").matches ?? false);
  useEffect(() => {
    const method = locked && !fullscreen ? "disable" : "enable";
    map.dragging[method]();
    map.touchZoom[method]();
  }, [locked, fullscreen, map]);
  if (!locked || fullscreen) return null;
  return (
    <button type="button" className="map-tap-to-move" onClick={() => setLocked(false)}>
      {t("properties.mapTapToMove")}
    </button>
  );
}

export default function PropertyMap({ properties, height = 480, onSearchArea, areaActive = false, tapToMove = false, highlightId = null, storageKey = "", plain = false }) {
  const { t, i18n } = useTranslation();
  const [fullscreen, setFullscreen] = useState(false);
  const suppressRef = useRef(false);
  const firstLocated = properties.find(hasCoordinates);
  const center = firstLocated ? [Number(firstLocated.lat), Number(firstLocated.lng)] : [25.5428, -103.4068];
  const viewRef = useRef(undefined);
  if (viewRef.current === undefined) viewRef.current = storageKey ? readMapView(storageKey) : null;
  const keepIds = useRef(viewRef.current?.ids || "");
  // Al cambiar de tamaño el mapa se vuelve a montar: se le pasa la posición en la que estaba.
  const toggleFullscreen = () => {
    keepIds.current = viewRef.current?.ids || "";
    setFullscreen((v) => !v);
  };

  useEffect(() => {
    if (!fullscreen) return undefined;
    const onKey = (e) => e.key === "Escape" && setFullscreen(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [fullscreen]);

  const map = (
    <div className={`property-map ${fullscreen ? "property-map--fullscreen" : ""}`} style={fullscreen ? undefined : { height }}>
      <MapContainer center={viewRef.current?.center || center} zoom={viewRef.current?.zoom || 11} scrollWheelZoom={false} style={{ height: "100%", width: "100%" }}>
        {/* 383: calles o satélite. key: Leaflet fija los nombres de las capas al crear el control. */}
        <LayersControl key={i18n.language} position="topright">
          <LayersControl.BaseLayer checked name={t("valuation.map.streets")}>
            <TileLayer
              className="tile-street"
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
          </LayersControl.BaseLayer>
          <LayersControl.BaseLayer name={t("valuation.map.satellite")}>
            <TileLayer
              attribution="Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics"
              url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
              maxNativeZoom={19}
              maxZoom={20}
            />
          </LayersControl.BaseLayer>
        </LayersControl>
        <MapA11y label={t("propertyMap.label")} />
        <FitBounds properties={properties} suppress={suppressRef} skip={areaActive} keep={keepIds} />
        <KeepView viewRef={viewRef} properties={properties} storageKey={storageKey} />
        <WheelZoom fullscreen={fullscreen} />
        {tapToMove && <TapToMove fullscreen={fullscreen} />}
        <ClusteredMarkers properties={properties} highlightId={highlightId} plain={plain} />
        {onSearchArea && <AreaSearchButton onSearchArea={onSearchArea} suppress={suppressRef} />}
        <FullscreenButton fullscreen={fullscreen} onToggle={toggleFullscreen} />
      </MapContainer>
      {!plain && <MapLegend properties={properties} />}
    </div>
  );

  // En pantalla completa se saca del flujo normal con un portal a <body>:
  // así no importa si algún ancestro de la página crea su propio stacking
  // context (position/transform/opacity) que le gane al z-index de aquí.
  return fullscreen ? createPortal(map, document.body) : map;
}
