// 432: tiempo de traslado entre dos citas del mismo día para el aviso de la agenda («saldrías con 10 min para llegar a otra zona»).
// (El «cómo llegar» a una propiedad vive en travelTime.js; esto es otra cosa.)
// Es una estimación gruesa y a propósito simple: misma zona, 10 min; otra zona, 30 min. No bloquea nada: solo avisa.
export const SAME_ZONE_MIN = 10;
export const OTHER_ZONE_MIN = 30;

const fold = (text) => String(text ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

// null si no se sabe de alguna de las dos zonas (no se avisa de lo que no se conoce).
export function travelMinutes(zoneA, zoneB) {
  const a = fold(zoneA);
  const b = fold(zoneB);
  if (!a || !b) return null;
  return a === b ? SAME_ZONE_MIN : OTHER_ZONE_MIN;
}

const toMin = (hhmm) => {
  const match = /^(\d{1,2}):(\d{2})/.exec(String(hhmm ?? ""));
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
};
const durationOf = (cita) => (Number(cita?.duracion_min) > 0 ? Number(cita.duracion_min) : 60);

// Citas del mismo asesor y día, al lado de la nueva (la anterior y la siguiente en el tiempo) que no alcanzan a llegar:
// el hueco entre una y otra es menor que el traslado. `zoneOf(cita)` da la zona de una cita (o null).
// → [{ other, gapMin, needMin, position: "before" | "after" }]
export function travelConflicts(cita, citas, zoneOf) {
  const start = toMin(cita?.hora);
  if (!cita?.advisor_id || !cita?.fecha || start == null) return [];
  const end = start + durationOf(cita);
  const sameDay = (citas || [])
    .filter((o) => o.id !== cita.id && o.advisor_id === cita.advisor_id && o.fecha === cita.fecha && o.status !== "cancelada" && toMin(o.hora) != null)
    .map((o) => ({ other: o, from: toMin(o.hora), to: toMin(o.hora) + durationOf(o) }));

  const before = sameDay.filter((o) => o.to <= start).sort((a, b) => b.to - a.to)[0];
  const after = sameDay.filter((o) => o.from >= end).sort((a, b) => a.from - b.from)[0];
  const here = zoneOf(cita);
  const out = [];
  for (const [entry, position] of [[before, "before"], [after, "after"]]) {
    if (!entry) continue;
    const need = travelMinutes(here, zoneOf(entry.other));
    if (need == null) continue;
    const gap = position === "before" ? start - entry.to : entry.from - end;
    if (gap < need) out.push({ other: entry.other, gapMin: gap, needMin: need, position });
  }
  return out;
}
