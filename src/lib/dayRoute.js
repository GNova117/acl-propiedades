// «Ruta de hoy»: las visitas que faltan hoy, en orden de hora, como paradas para abrir en Google Maps con varias
// escalas. Cada parada sale de las coordenadas de la propiedad de la cita (lo más exacto) o, si no hay, del texto
// del lugar. Citas sin lugar usable (o con un enlace en vez de una dirección) no son parada: se cuentan aparte.
// Google Maps acepta hasta 9 puntos intermedios más el destino.

import { hasCoordinates } from "./mapLinks";
import { citaDuration } from "./agendaCitas";
import { DEFAULT_DURATION_MINUTES } from "./calendarEvent";
import { estimateDrivingMinutes, haversineKm } from "./travelTime";

export const MAX_STOPS = 10;
// Margen para estacionarse, llegar al lugar y saludar: por debajo de esto el tramo «va justo».
export const BUFFER_MINUTES = 10;

const isLink = (text) => /^https?:\/\//i.test(text);

const minutesOfDay = (hora) => {
  const [h, m] = String(hora).split(":").map(Number);
  return h * 60 + (m || 0);
};

// Tramo desde la parada anterior (solo si las dos tienen ubicación exacta): { km, minutes, gap, level }, calculado en línea recta
// ajustado a la calle (travelTime.js) —un aviso de «va justo», no un tiempo de navegación—.
//   gap   — minutos entre que termina la última visita de la anterior y empieza la primera de esta (null si falta una hora)
//   level — "late" (no alcanzas: el hueco es menor al trayecto), "tight" (sobran menos de BUFFER_MINUTES) o null (con tiempo)
function addLegs(stops) {
  for (let i = 1; i < stops.length; i += 1) {
    const from = stops[i - 1];
    const to = stops[i];
    if (!from.pin || !to.pin) continue;
    const straight = haversineKm(from.pin, to.pin);
    const leg = { km: Math.round(straight * 1.35 * 10) / 10, minutes: estimateDrivingMinutes(straight), gap: null, level: null };
    const last = from.citas[from.citas.length - 1];
    const next = to.citas[0];
    if (last.hora && next.hora) {
      leg.gap = minutesOfDay(next.hora) - (minutesOfDay(last.hora) + citaDuration(last, DEFAULT_DURATION_MINUTES));
      leg.level = leg.gap < leg.minutes ? "late" : leg.gap < leg.minutes + BUFFER_MINUTES ? "tight" : null;
    }
    to.leg = leg;
  }
}

// items: salida de todayAgenda (`{ cita, state }`). Solo entran las que aún no pasan.
export function buildDayRoute(items, properties = []) {
  const byId = new Map(properties.map((p) => [p.id, p]));
  const stops = [];
  const unplaced = [];
  for (const { cita, state } of items) {
    if (state === "past" || state === "allDay") continue;
    const property = cita.property_id ? byId.get(cita.property_id) : null;
    const lugar = String(cita.lugar || "").trim();
    let query = null;
    let pin = null;
    if (property && hasCoordinates(property)) {
      pin = { lat: Number(property.lat), lng: Number(property.lng) };
      query = `${pin.lat},${pin.lng}`;
    } else if (lugar && !isLink(lugar)) query = lugar;
    if (!query) {
      unplaced.push(cita);
      continue;
    }
    const last = stops[stops.length - 1];
    // Dos visitas seguidas en el mismo lugar son una sola parada.
    if (last && last.query === query) {
      last.citas.push(cita);
      continue;
    }
    stops.push({ query, pin, citas: [cita], hora: cita.hora ? String(cita.hora).slice(0, 5) : "", label: property?.title || lugar || cita.titulo });
  }
  addLegs(stops);
  return { stops: stops.slice(0, MAX_STOPS), truncated: Math.max(0, stops.length - MAX_STOPS), unplaced };
}

// Enlace de Google Maps desde donde esté la persona hasta la última parada, pasando por las demás en orden.
export function routeUrl(stops) {
  if (!stops || stops.length === 0) return null;
  const last = stops[stops.length - 1];
  const params = [`api=1`, `destination=${encodeURIComponent(last.query)}`, `travelmode=driving`];
  const waypoints = stops.slice(0, -1).map((s) => s.query);
  if (waypoints.length > 0) params.push(`waypoints=${waypoints.map(encodeURIComponent).join("%7C")}`);
  return `https://www.google.com/maps/dir/?${params.join("&")}`;
}

// 449: hoja imprimible del día. Una línea por visita que falta (en orden de hora) con lo que se lleva en la mano:
// hora, título, dirección (de la propiedad o del lugar escrito), contacto de quien se visita y notas.
export function buildDaySheet(items, properties = []) {
  const byId = new Map(properties.map((p) => [p.id, p]));
  return items
    .filter(({ state }) => state !== "past")
    .map(({ cita }) => {
      const property = cita.property_id ? byId.get(cita.property_id) : null;
      const lugar = String(cita.lugar || "").trim();
      return {
        id: cita.id,
        hora: cita.hora ? String(cita.hora).slice(0, 5) : "",
        titulo: cita.titulo || "",
        propiedad: property ? [property.code, property.title].filter(Boolean).join(" · ") : "",
        direccion: property?.address || (lugar && !isLink(lugar) ? lugar : ""),
        contacto: [cita.contact_name, cita.contact_phone].filter(Boolean).join(" · "),
        notas: String(cita.actividades || "").trim(),
      };
    });
}
