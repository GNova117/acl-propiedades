// 425: «en negociación» = una propiedad con ofertas abiertas. No es un estatus nuevo (el público sigue viendo disponible o apartada, y
// ningún filtro, alerta o sitemap cambia): se calcula de las ofertas que ya captura el equipo. Funciones puras.

export const NEGOTIATION_STALE_DAYS = 7; // una oferta abierta sin movimiento este tiempo pide seguimiento

const dayNumber = (iso) => Math.floor(new Date(iso).getTime() / 86400000);

// offers: filas de property_offers (cualquier estado; solo cuentan las «abierta»).
// → Map(propertyId → { count, best: { amount, party, buyer_name }, lastAt, daysIdle, stale })
// «Mejor» = la oferta más alta de CLIENTE si la hay (lo que realmente se puede aceptar); si solo hay contraofertas del propietario,
// la más baja de ellas (lo que el propietario pide).
export function negotiationByProperty(offers, now = new Date()) {
  const map = new Map();
  for (const offer of offers || []) {
    if (offer.status !== "abierta" || !offer.property_id) continue;
    const entry = map.get(offer.property_id) || { count: 0, clientBest: null, ownerBest: null, lastAt: null };
    entry.count += 1;
    const amount = Number(offer.amount);
    if (offer.party === "cliente" && (!entry.clientBest || amount > Number(entry.clientBest.amount))) entry.clientBest = offer;
    if (offer.party === "propietario" && (!entry.ownerBest || amount < Number(entry.ownerBest.amount))) entry.ownerBest = offer;
    if (offer.created_at && (!entry.lastAt || offer.created_at > entry.lastAt)) entry.lastAt = offer.created_at;
    map.set(offer.property_id, entry);
  }
  const today = dayNumber(now.toISOString());
  const out = new Map();
  for (const [id, entry] of map) {
    const best = entry.clientBest || entry.ownerBest;
    const daysIdle = entry.lastAt ? Math.max(0, today - dayNumber(entry.lastAt)) : null;
    out.set(id, {
      count: entry.count,
      best: best ? { amount: Number(best.amount), party: best.party, buyer_name: best.buyer_name } : null,
      lastAt: entry.lastAt,
      daysIdle,
      stale: daysIdle != null && daysIdle >= NEGOTIATION_STALE_DAYS,
    });
  }
  return out;
}

// Solo una propiedad que sigue en el mercado (disponible o apartada) está «en negociación»: si ya se vendió o rentó, una oferta que
// quedó abierta es un cabo suelto, no una negociación.
export const inNegotiation = (property, negotiation) => ["disponible", "apartada"].includes(property?.status ?? "disponible") && negotiation.has(property?.id);

// Para Mi día: las que están en negociación, primero las estancadas (más días sin movimiento) y luego las de mayor monto.
export function negotiationQueue(properties, negotiation) {
  return (properties || [])
    .filter((p) => inNegotiation(p, negotiation))
    .map((property) => ({ property, ...negotiation.get(property.id) }))
    .sort((a, b) => Number(b.stale) - Number(a.stale) || (b.daysIdle ?? 0) - (a.daysIdle ?? 0) || (b.best?.amount ?? 0) - (a.best?.amount ?? 0));
}
