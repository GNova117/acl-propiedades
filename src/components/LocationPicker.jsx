import { useEffect } from "react";
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import MapA11y from "./MapA11y";

const TORREON = [25.5428, -103.4068];
const PIN = L.divIcon({ className: "location-picker__pin", iconSize: [26, 26], iconAnchor: [13, 13] });

function Events({ point, onPick }) {
  const map = useMap();
  useMapEvents({ click: (e) => onPick(e.latlng) });
  const [lat, lng] = point || [];
  // Si las coordenadas cambian (búsqueda por dirección o a mano), el mapa va hacia el punto.
  useEffect(() => {
    if (lat == null || map.getBounds().contains([lat, lng])) return;
    map.setView([lat, lng], Math.max(map.getZoom(), 15));
  }, [map, lat, lng]);
  return null;
}

// 955: el punto de la propiedad sobre un mapa gratuito (OpenStreetMap): se toca o se arrastra.
export default function LocationPicker({ lat, lng, onPick, label }) {
  const has = String(lat ?? "").trim() !== "" && String(lng ?? "").trim() !== "" && Number.isFinite(Number(lat)) && Number.isFinite(Number(lng));
  const point = has && Math.abs(Number(lat)) <= 90 && Math.abs(Number(lng)) <= 180 ? [Number(lat), Number(lng)] : null;
  return (
    <div className="location-picker" role="group" aria-label={label}>
      <MapContainer center={point || TORREON} zoom={point ? 16 : 12} scrollWheelZoom={false} style={{ height: "100%", width: "100%" }}>
        <TileLayer attribution="&copy; OpenStreetMap" url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" />
        <MapA11y />
        <Events point={point} onPick={onPick} />
        {point && <Marker position={point} icon={PIN} draggable eventHandlers={{ dragend: (e) => onPick(e.target.getLatLng()) }} />}
      </MapContainer>
    </div>
  );
}
