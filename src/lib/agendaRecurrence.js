// Citas en serie (434): «Repetir» crea varias citas independientes que comparten `serie_id` (migración 0144). Funciones puras.
// Las fechas son texto AAAA-MM-DD y se calculan en UTC: así el horario de verano o la zona del navegador no mueven un día.

export const RECURRENCE_FREQS = ["weekly", "biweekly", "monthly"];
export const MAX_OCCURRENCES = 12; // contando la primera

const pad = (n) => String(n).padStart(2, "0");
const isoOfUtc = (d) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
const daysInMonth = (year, monthIndex) => new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();

// Las fechas de una serie, la primera incluida. Mensual conserva el día del mes y, si el mes no lo tiene (31 en abril), usa el último.
// → [] si la fecha o la frecuencia no sirven; `count` se acota a 1…MAX_OCCURRENCES.
export function recurrenceDates(startIso, freq, count) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(startIso || "")) || !RECURRENCE_FREQS.includes(freq)) return [];
  const total = Math.max(1, Math.min(MAX_OCCURRENCES, Math.floor(Number(count)) || 1));
  const [y, m, d] = startIso.split("-").map(Number);
  const out = [];
  for (let i = 0; i < total; i += 1) {
    if (freq === "monthly") {
      const monthIndex = m - 1 + i;
      const year = y + Math.floor(monthIndex / 12);
      const month = ((monthIndex % 12) + 12) % 12;
      out.push(`${year}-${pad(month + 1)}-${pad(Math.min(d, daysInMonth(year, month)))}`);
    } else {
      out.push(isoOfUtc(new Date(Date.UTC(y, m - 1, d + i * (freq === "weekly" ? 7 : 14)))));
    }
  }
  return out;
}

// Las citas de una misma serie, en orden.
export const seriesCitas = (cita, citas) =>
  cita?.serie_id ? (citas || []).filter((c) => c.serie_id === cita.serie_id).sort((a, b) => (a.fecha + (a.hora || "")).localeCompare(b.fecha + (b.hora || ""))) : [];

// «3 de 8»: el lugar de esta cita dentro de su serie (las canceladas también cuentan: son parte de la serie). null si no es de una serie.
export function seriesPosition(cita, citas) {
  const all = seriesCitas(cita, citas);
  if (all.length < 2) return null;
  const index = all.findIndex((c) => c.id === cita.id);
  return index === -1 ? null : { index: index + 1, total: all.length };
}

// Esta cita y las siguientes de su serie que siguen sin cancelar ni cerrar (lo que «Cancelar esta y las siguientes» toca).
export function cancellableFromHere(cita, citas) {
  const key = (c) => c.fecha + (c.hora || "");
  return seriesCitas(cita, citas).filter((c) => key(c) >= key(cita) && (c.status || "confirmada") === "confirmada");
}
