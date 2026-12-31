// 929: cada persona elige qué bloques ve en el Panel principal y en qué orden. Se guarda en este dispositivo.
export const DASHBOARD_BLOCKS = ["pending", "stats", "charts", "panels"];

const storageKey = (user) => `acl:dashboard-layout:${user || "anon"}`;

// Lo guardado puede venir de una versión anterior: se ignoran bloques que ya no existen y los nuevos van al final.
export function normalizeLayout(value) {
  const order = (Array.isArray(value?.order) ? value.order : []).filter((k) => DASHBOARD_BLOCKS.includes(k));
  const hidden = (Array.isArray(value?.hidden) ? value.hidden : []).filter((k) => DASHBOARD_BLOCKS.includes(k));
  return { order: [...new Set([...order, ...DASHBOARD_BLOCKS])], hidden };
}

export function moveBlock(layout, key, delta) {
  const order = [...layout.order];
  const from = order.indexOf(key);
  const to = from + delta;
  if (from < 0 || to < 0 || to >= order.length) return layout;
  [order[from], order[to]] = [order[to], order[from]];
  return { ...layout, order };
}

export function toggleBlock(layout, key) {
  return { ...layout, hidden: layout.hidden.includes(key) ? layout.hidden.filter((k) => k !== key) : [...layout.hidden, key] };
}

export function loadLayout(user) {
  try {
    return normalizeLayout(JSON.parse(localStorage.getItem(storageKey(user))));
  } catch {
    return normalizeLayout(null);
  }
}

export function saveLayout(user, layout) {
  try {
    localStorage.setItem(storageKey(user), JSON.stringify(layout));
  } catch {
    // Sin almacenamiento: el orden dura lo que dure la pantalla.
  }
}
