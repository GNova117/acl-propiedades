// «Mis ventas y comisiones» del asesor: sus ventas por mes y lo que le toca cobrar de cada una. Funciones puras; la pantalla solo
// trae los datos y pinta el resultado.
//
// De dónde sale cada cosa (la base ya deja leer a cada asesor solo lo suyo; no hace falta nada nuevo):
//   ventas        — las ventas que el asesor registró como suyas (ventas.advisor_id; RLS «Asesor ve sus propias ventas»).
//   comisiones    — `commissions`, las que la oficina registró para el asesor (RLS «Cada asesor lee sus commissions»), con su
//                   estado: «pendiente» (por cobrar) o «pagada» (con su fecha). La liquidación completa es confidencial: el asesor
//                   solo ve su monto, no la utilidad ni lo de nadie más.
//   propiedades   — el precio es el de cierre de la venta; si no se capturó, el vigente de la propiedad (igual que en el Panel principal).
// Una persona puede tener comisión de una casa sin haberla vendido (la captó y la vendió otro): esa fila trae su comisión de
// captación pero no cuenta como venta suya ni suma al volumen.

const byDateDesc = (a, b) => String(b.fecha).localeCompare(String(a.fecha));

// Una fila por propiedad en la que el asesor vendió o tiene comisión, lo más reciente primero.
//   { propertyId, property, fecha, price, sold, concepts: ("captacion"|"venta")[], commission: null | { total, paid, pending } }
// `commission` es null mientras la oficina no registre la suya (se muestra «Por registrar», no «$0»).
export function buildMySales({ ventas = [], properties = [], commissions = [], advisorId }) {
  const propertyById = new Map(properties.map((p) => [p.id, p]));
  const rows = new Map();
  const rowFor = (propertyId, fecha) => {
    if (!rows.has(propertyId)) {
      const property = propertyById.get(propertyId) || null;
      rows.set(propertyId, { propertyId, property, fecha: fecha || "", price: Number(property?.price) || 0, sold: false, concepts: [], commission: null });
    }
    return rows.get(propertyId);
  };

  for (const venta of ventas) {
    if (venta.advisor_id !== advisorId) continue;
    const row = rowFor(venta.property_id, venta.fecha_venta);
    row.sold = true;
    // 924: el precio de cierre, si se capturó; si no, el publicado (igual que el Panel principal).
    if (venta.final_price != null) row.price = Number(venta.final_price);
    row.fecha = venta.fecha_venta || row.fecha;
  }
  const saleDate = new Map(ventas.map((v) => [v.property_id, v.fecha_venta]));
  for (const c of commissions) {
    if (c.advisor_id !== advisorId) continue;
    // Sin venta propia, la fecha es la de la venta de la casa (si la vemos), la del pago o la de captura de la comisión.
    const fecha = saleDate.get(c.property_id) || c.paid_on || String(c.created_at || "").slice(0, 10);
    const row = rowFor(c.property_id, fecha);
    if (!row.fecha) row.fecha = fecha;
    const amount = Number(c.amount) || 0;
    row.commission ||= { total: 0, paid: 0, pending: 0 };
    row.commission.total += amount;
    row.commission[c.status === "pagada" ? "paid" : "pending"] += amount;
    if (!row.concepts.includes(c.concept)) row.concepts.push(c.concept);
  }
  for (const row of rows.values()) row.concepts.sort((a, b) => (a === "captacion" ? -1 : 1) - (b === "captacion" ? -1 : 1));
  return [...rows.values()].filter((row) => row.fecha).sort(byDateDesc);
}

const yearOf = (fecha) => Number(String(fecha).slice(0, 4));
const monthOf = (fecha) => Number(String(fecha).slice(5, 7)) - 1;

// Años con algo que mostrar, el más reciente primero; siempre incluye el año en curso.
export function salesYears(rows, now = new Date()) {
  const years = new Set([now.getFullYear(), ...rows.map((r) => yearOf(r.fecha)).filter(Number.isFinite)]);
  return [...years].sort((a, b) => b - a);
}

// Resumen de un año: cifras totales y por mes (12 posiciones, enero = 0).
//   count / volume — ventas cerradas por el asesor (no cuentan las filas donde solo captó)
//   commission     — total de comisiones registradas (paid: ya cobrado; pending: por cobrar)
//   unregistered   — ventas suyas del año cuya comisión aún no se registra
export function summarizeYear(rows, year) {
  const months = Array.from({ length: 12 }, () => ({ count: 0, volume: 0, commission: 0 }));
  const summary = { year, count: 0, volume: 0, commission: 0, paid: 0, pending: 0, unregistered: 0, months };
  for (const row of rows) {
    if (yearOf(row.fecha) !== year) continue;
    const month = months[monthOf(row.fecha)];
    if (row.sold) {
      summary.count += 1;
      summary.volume += row.price;
      month.count += 1;
      month.volume += row.price;
      if (!row.commission) summary.unregistered += 1;
    }
    if (row.commission) {
      summary.commission += row.commission.total;
      summary.paid += row.commission.paid;
      summary.pending += row.commission.pending;
      month.commission += row.commission.total;
    }
  }
  return summary;
}

export const rowsOfYear = (rows, year) => rows.filter((r) => yearOf(r.fecha) === year);
