// 424: historial de precios de una propiedad a partir de la bitácora de cambios (`property_changes`, campo `price`).
// Funciones puras: arman la serie para la gráfica y un resumen (de cuánto a cuánto, cuántos cambios, cuánto se movió).

// changes: [{ field, old_value, new_value, created_at }] en cualquier orden. property: { price, created_at }.
// → { points: [{ at, price }], summary } (sin cambios de precio: points vacío)
export function priceHistory(changes, property, now = Date.now()) {
  const moves = (changes || [])
    .filter((c) => c?.field === "price" && Number.isFinite(Number(c.new_value)) && Number.isFinite(Date.parse(c.created_at)))
    .sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));
  if (moves.length === 0) return { points: [], summary: null };

  const startPrice = Number(moves[0].old_value);
  const startAt = property?.created_at && Date.parse(property.created_at) < Date.parse(moves[0].created_at) ? property.created_at : moves[0].created_at;
  const points = [];
  if (Number.isFinite(startPrice) && startPrice > 0) points.push({ at: startAt, price: startPrice });
  for (const move of moves) points.push({ at: move.created_at, price: Number(move.new_value) });

  const prices = points.map((p) => p.price);
  const first = points[0].price;
  const last = points[points.length - 1].price;
  const summary = {
    first,
    last,
    min: Math.min(...prices),
    max: Math.max(...prices),
    changes: moves.length,
    percent: first > 0 ? Math.round(((last - first) / first) * 1000) / 10 : 0,
    // La gráfica llega hasta hoy con el último precio.
    until: new Date(now).toISOString(),
  };
  return { points, summary };
}

// Coordenadas de una gráfica de escalones dentro de un rectángulo (x: fecha, y: precio, el más alto arriba).
export function stepChartPath(points, { width, height, padLeft = 0, padRight = 0, padTop = 0, padBottom = 0, until } = {}) {
  if (!points || points.length === 0) return { path: "", dots: [], yMin: 0, yMax: 0 };
  const times = points.map((p) => Date.parse(p.at));
  const end = Math.max(Date.parse(until || "") || 0, ...times);
  const t0 = times[0];
  const span = Math.max(end - t0, 1);
  const prices = points.map((p) => p.price);
  const yMin = Math.min(...prices);
  const yMax = Math.max(...prices);
  const rangeY = yMax - yMin || 1;
  const innerW = width - padLeft - padRight;
  const innerH = height - padTop - padBottom;
  const x = (time) => padLeft + ((time - t0) / span) * innerW;
  const y = (price) => padTop + (1 - (price - yMin) / rangeY) * innerH;
  let path = "";
  const dots = points.map((p, i) => ({ x: x(times[i]), y: y(p.price), price: p.price, at: p.at }));
  dots.forEach((dot, i) => {
    path += i === 0 ? `M${dot.x.toFixed(1)} ${dot.y.toFixed(1)}` : ` H${dot.x.toFixed(1)} V${dot.y.toFixed(1)}`;
  });
  path += ` H${x(end).toFixed(1)}`;
  return { path, dots, yMin, yMax };
}
