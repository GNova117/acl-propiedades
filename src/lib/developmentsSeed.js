// Torre de ejemplo para el modo demo (sin Supabase). Las imágenes son
// ilustraciones SVG generadas aquí mismo — no hay fotos reales ni dependencias
// de red — y se rotulan "Imagen ilustrativa". En producción cada torre trae sus
// renders o fotos reales, subidas desde /admin/desarrollos.

const svgUri = (svg) => `data:image/svg+xml;utf8,${encodeURIComponent(svg.replace(/\s+/g, " ").trim())}`;

const CAPTION = (text) =>
  `<text x="600" y="776" text-anchor="middle" font-family="Inter,Arial,sans-serif" font-size="22" fill="#ffffff" fill-opacity="0.75">${text}</text>`;

function towerArt(title) {
  const windows = [];
  for (let row = 0; row < 14; row += 1) {
    for (let col = 0; col < 6; col += 1) {
      const lit = (row * 7 + col * 3) % 5 !== 0;
      windows.push(
        `<rect x="${430 + col * 56}" y="${150 + row * 42}" width="38" height="26" rx="2" fill="${lit ? "#ffe9a8" : "#8fb4d9"}" fill-opacity="${lit ? 0.92 : 0.55}"/>`
      );
    }
  }
  return svgUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 800">
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#0d3b73"/><stop offset="0.6" stop-color="#2f9bdc"/><stop offset="1" stop-color="#f6c28b"/>
        </linearGradient>
        <linearGradient id="body" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stop-color="#e9eef5"/><stop offset="1" stop-color="#b9c6d8"/>
        </linearGradient>
      </defs>
      <rect width="1200" height="800" fill="url(#sky)"/>
      <rect x="40" y="430" width="150" height="300" fill="#0d3b73" fill-opacity="0.55"/>
      <rect x="200" y="360" width="120" height="370" fill="#0d3b73" fill-opacity="0.45"/>
      <rect x="890" y="400" width="140" height="330" fill="#0d3b73" fill-opacity="0.5"/>
      <rect x="1040" y="470" width="130" height="260" fill="#0d3b73" fill-opacity="0.4"/>
      <rect x="410" y="110" width="380" height="640" fill="url(#body)"/>
      <rect x="440" y="80" width="320" height="34" fill="#0d3b73"/>
      ${windows.join("")}
      <rect x="500" y="690" width="200" height="60" fill="#0d3b73"/>
      <rect x="0" y="750" width="1200" height="50" fill="#0a0e14" fill-opacity="0.65"/>
      <text x="600" y="62" text-anchor="middle" font-family="Rajdhani,Arial,sans-serif" font-size="34" font-weight="700" letter-spacing="8" fill="#ffffff">${title}</text>
      ${CAPTION("Imagen ilustrativa")}
    </svg>`);
}

function roomArt(label, wall, floor) {
  return svgUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 800">
      <rect width="1200" height="800" fill="${wall}"/>
      <rect y="560" width="1200" height="240" fill="${floor}"/>
      <rect x="720" y="110" width="360" height="330" fill="#cfe6f7" stroke="#ffffff" stroke-width="14"/>
      <rect x="720" y="110" width="360" height="330" fill="#ffffff" fill-opacity="0.0" stroke="#ffffff" stroke-width="6" stroke-dasharray="0"/>
      <line x1="900" y1="110" x2="900" y2="440" stroke="#ffffff" stroke-width="10"/>
      <rect x="130" y="400" width="470" height="170" rx="22" fill="#34506f"/>
      <rect x="130" y="350" width="470" height="90" rx="22" fill="#436286"/>
      <rect x="170" y="590" width="390" height="110" rx="10" fill="#f4f1ea"/>
      <circle cx="640" cy="620" r="34" fill="#2e7d5b"/>
      <rect x="628" y="640" width="24" height="70" fill="#6a4a2e"/>
      <text x="600" y="62" text-anchor="middle" font-family="Rajdhani,Arial,sans-serif" font-size="30" font-weight="700" letter-spacing="6" fill="#0d3b73">${label}</text>
      ${CAPTION("Imagen ilustrativa").replace('fill="#ffffff" fill-opacity="0.75"', 'fill="#0d3b73" fill-opacity="0.7"')}
    </svg>`);
}

function planArt(label, rooms) {
  const cells = rooms
    .map(
      ([name, x, y, w, h]) =>
        `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#ffffff" stroke="#0d3b73" stroke-width="5"/>
         <text x="${x + w / 2}" y="${y + h / 2 + 8}" text-anchor="middle" font-family="Inter,Arial,sans-serif" font-size="24" fill="#0d3b73">${name}</text>`
    )
    .join("");
  return svgUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 800">
      <rect width="1200" height="800" fill="#f4f6f9"/>
      <text x="600" y="64" text-anchor="middle" font-family="Rajdhani,Arial,sans-serif" font-size="32" font-weight="700" letter-spacing="6" fill="#0d3b73">${label}</text>
      <g transform="translate(120 110)">${cells}</g>
      <text x="600" y="776" text-anchor="middle" font-family="Inter,Arial,sans-serif" font-size="22" fill="#0d3b73" fill-opacity="0.7">Plano esquemático, sin escala</text>
    </svg>`);
}

const MODELS = [
  {
    key: "a",
    name: "Modelo A",
    area_m2: 62,
    bedrooms: 1,
    bathrooms: 1,
    parking: 1,
    description: "Una recámara con terraza. Ideal para vivir solo o como inversión de renta.",
    images: [roomArt("MODELO A · SALA", "#eef3f8", "#c9b79c")],
    plan_image: planArt("MODELO A · 62 m²", [
      ["Sala-comedor", 0, 0, 520, 300],
      ["Cocina", 520, 0, 260, 160],
      ["Baño", 520, 160, 260, 140],
      ["Recámara", 0, 300, 400, 260],
      ["Terraza", 400, 300, 380, 260],
    ]),
  },
  {
    key: "b",
    name: "Modelo B",
    area_m2: 88,
    bedrooms: 2,
    bathrooms: 2,
    parking: 2,
    description: "Dos recámaras con vestidor en la principal y balcón corrido.",
    images: [roomArt("MODELO B · SALA", "#f1efe9", "#b8a384")],
    plan_image: planArt("MODELO B · 88 m²", [
      ["Sala-comedor", 0, 0, 480, 320],
      ["Cocina", 480, 0, 300, 170],
      ["Baño", 480, 170, 150, 150],
      ["Cuarto serv.", 630, 170, 150, 150],
      ["Recámara 2", 0, 320, 330, 240],
      ["Recámara principal", 330, 320, 450, 240],
    ]),
  },
  {
    key: "c",
    name: "Modelo C",
    area_m2: 104,
    bedrooms: 2,
    bathrooms: 2.5,
    parking: 2,
    description: "El más amplio de piso regular: dos recámaras, cuarto de estudio y cocina abierta.",
    images: [roomArt("MODELO C · SALA", "#e9eff1", "#a89478")],
    plan_image: planArt("MODELO C · 104 m²", [
      ["Sala", 0, 0, 380, 300],
      ["Comedor", 380, 0, 220, 300],
      ["Cocina", 600, 0, 180, 300],
      ["Estudio", 0, 300, 260, 260],
      ["Recámara 2", 260, 300, 260, 260],
      ["Recámara principal", 520, 300, 260, 260],
    ]),
  },
  {
    key: "ph",
    name: "Penthouse",
    area_m2: 168,
    bedrooms: 3,
    bathrooms: 3.5,
    parking: 3,
    description: "Último piso con terraza privada, tres recámaras y vista panorámica de la ciudad.",
    images: [roomArt("PENTHOUSE · SALA", "#f6f3ee", "#8d7a5e")],
    plan_image: planArt("PENTHOUSE · 168 m²", [
      ["Sala-comedor", 0, 0, 500, 330],
      ["Cocina", 500, 0, 280, 200],
      ["Terraza privada", 500, 200, 280, 130],
      ["Recámara 3", 0, 330, 260, 230],
      ["Recámara 2", 260, 330, 260, 230],
      ["Recámara principal", 520, 330, 260, 230],
    ]),
  },
];

// Pisos 1-9: cuatro deptos por piso (A, B, B, C). Piso 10: dos penthouses.
// Los precios suben con el piso; los primeros pisos ya están vendidos o
// apartados, como en una preventa con avance — todo determinístico.
function buildUnits() {
  const base = { a: 1750000, b: 2350000, c: 2850000, ph: 5600000 };
  const layout = ["a", "b", "b", "c"];
  const views = ["Norte", "Poniente", "Oriente", "Sur"];
  const units = [];
  for (let floor = 1; floor <= 9; floor += 1) {
    layout.forEach((model, index) => {
      const sequence = (floor - 1) * 4 + index;
      let status = "disponible";
      if (sequence < 14) status = "vendida";
      else if (sequence < 19 || sequence % 9 === 0) status = "apartada";
      units.push({
        number: `${floor}0${index + 1}`,
        floor,
        model,
        price: base[model] + (floor - 1) * 35000,
        status,
        view: views[index],
      });
    });
  }
  ["Panorámica norte", "Panorámica sur"].forEach((view, index) => {
    units.push({ number: `100${index + 1}`, floor: 10, model: "ph", price: base.ph + index * 150000, status: index === 0 ? "apartada" : "disponible", view });
  });
  return units;
}

// ── Privada de ejemplo (casas y lotes) ──────────────────────────────────────

function privadaArt(title) {
  const house = (x, levels, wall, roof) => {
    const top = levels === 2 ? 430 : 520;
    const upper =
      levels === 2
        ? `<rect x="${x + 18}" y="${top + 28}" width="44" height="40" fill="#cfe6f7"/><rect x="${x + 98}" y="${top + 28}" width="44" height="40" fill="#cfe6f7"/>`
        : "";
    return `<polygon points="${x - 10},${top} ${x + 80},${top - 46} ${x + 170},${top}" fill="${roof}"/>
      <rect x="${x}" y="${top}" width="160" height="${730 - top}" fill="${wall}"/>
      ${upper}
      <rect x="${x + 14}" y="650" width="74" height="80" fill="#5b6b7d"/>
      <rect x="${x + 104}" y="640" width="40" height="90" fill="#8a5a3b"/>
      <rect x="${x + 100}" y="${levels === 2 ? 560 : 575}" width="48" height="40" fill="#cfe6f7"/>`;
  };
  const tree = (x, y, r) => `<rect x="${x - 6}" y="${y}" width="12" height="${730 - y}" fill="#6a4a2e"/><circle cx="${x}" cy="${y}" r="${r}" fill="#2e7d5b"/>`;
  return svgUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 800">
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#2f7fc1"/><stop offset="0.7" stop-color="#9fd0f0"/><stop offset="1" stop-color="#f6dcae"/>
        </linearGradient>
      </defs>
      <rect width="1200" height="800" fill="url(#sky)"/>
      ${house(40, 2, "#f1e7d8", "#a0522d")}
      ${house(250, 1, "#e9eef5", "#7b4a2a")}
      ${house(860, 2, "#efe4d2", "#8b4c2c")}
      ${house(1050, 1, "#e6ece4", "#a0522d")}
      ${tree(225, 560, 48)}
      ${tree(840, 545, 52)}
      <rect x="470" y="300" width="36" height="430" fill="#d8c7a6"/>
      <rect x="694" y="300" width="36" height="430" fill="#d8c7a6"/>
      <rect x="450" y="250" width="300" height="70" rx="8" fill="#0d3b73"/>
      <text x="600" y="296" text-anchor="middle" font-family="Rajdhani,Arial,sans-serif" font-size="30" font-weight="700" letter-spacing="5" fill="#ffffff">${title}</text>
      <rect x="520" y="560" width="72" height="170" fill="#b9c6d8"/>
      <rect x="532" y="585" width="48" height="36" fill="#cfe6f7"/>
      <line x1="610" y1="700" x2="690" y2="660" stroke="#f2b134" stroke-width="10"/>
      <rect x="0" y="730" width="1200" height="70" fill="#7b8794"/>
      <rect x="0" y="750" width="1200" height="50" fill="#0a0e14" fill-opacity="0.55"/>
      ${CAPTION("Imagen ilustrativa")}
    </svg>`);
}

function houseArt(label, levels, wall, roof) {
  const top = levels === 2 ? 210 : 360;
  const upper =
    levels === 2
      ? `<rect x="400" y="260" width="140" height="110" fill="#cfe6f7" stroke="#ffffff" stroke-width="8"/>
         <rect x="660" y="260" width="140" height="110" fill="#cfe6f7" stroke="#ffffff" stroke-width="8"/>
         <rect x="370" y="400" width="460" height="14" fill="#c9b79c"/>`
      : "";
  return svgUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 800">
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#3b8fd0"/><stop offset="1" stop-color="#d6ecf8"/>
        </linearGradient>
      </defs>
      <rect width="1200" height="800" fill="url(#sky)"/>
      <polygon points="320,${top} 600,${top - 120} 880,${top}" fill="${roof}"/>
      <rect x="340" y="${top}" width="520" height="${690 - top}" fill="${wall}"/>
      ${upper}
      <rect x="380" y="500" width="230" height="190" fill="#5b6b7d"/>
      <line x1="380" y1="548" x2="610" y2="548" stroke="#4a5866" stroke-width="6"/>
      <line x1="380" y1="596" x2="610" y2="596" stroke="#4a5866" stroke-width="6"/>
      <line x1="380" y1="644" x2="610" y2="644" stroke="#4a5866" stroke-width="6"/>
      <rect x="680" y="520" width="90" height="170" fill="#8a5a3b"/>
      <rect x="660" y="440" width="140" height="60" fill="#cfe6f7" stroke="#ffffff" stroke-width="6"/>
      <rect x="140" y="500" width="14" height="190" fill="#6a4a2e"/>
      <circle cx="147" cy="470" r="80" fill="#2e7d5b"/>
      <rect x="0" y="690" width="1200" height="110" fill="#9aa5b1"/>
      <text x="600" y="62" text-anchor="middle" font-family="Rajdhani,Arial,sans-serif" font-size="30" font-weight="700" letter-spacing="6" fill="#0d3b73">${label}</text>
      ${CAPTION("Imagen ilustrativa")}
    </svg>`);
}

const PRIVADA_MODELS = [
  {
    key: "encino",
    name: "Modelo Encino",
    area_m2: 105,
    levels: 1,
    bedrooms: 2,
    bathrooms: 2,
    parking: 2,
    description: "Casa de una planta con dos recámaras, patio trasero y cochera para dos autos.",
    images: [houseArt("MODELO ENCINO · FACHADA", 1, "#f1e7d8", "#a0522d"), roomArt("MODELO ENCINO · SALA", "#f3efe8", "#c9b79c")],
    plan_image: planArt("MODELO ENCINO · 105 m²", [
      ["Cochera", 0, 0, 300, 220],
      ["Sala-comedor", 300, 0, 480, 220],
      ["Cocina", 300, 220, 230, 160],
      ["Baño", 530, 220, 250, 160],
      ["Recámara 2", 0, 220, 300, 340],
      ["Recámara principal", 300, 380, 480, 180],
    ]),
  },
  {
    key: "roble",
    name: "Modelo Roble",
    area_m2: 148,
    levels: 2,
    bedrooms: 3,
    bathrooms: 2.5,
    parking: 2,
    description: "Dos plantas: sala, comedor y cocina abajo; tres recámaras arriba, la principal con vestidor y baño.",
    images: [houseArt("MODELO ROBLE · FACHADA", 2, "#e9eef5", "#7b4a2a"), roomArt("MODELO ROBLE · SALA", "#eef3f8", "#b8a384")],
    plan_image: planArt("MODELO ROBLE · 148 m² (2 plantas)", [
      ["PB: Cochera", 0, 0, 260, 260],
      ["PB: Sala-comedor", 260, 0, 520, 260],
      ["PB: Cocina y ½ baño", 0, 260, 380, 140],
      ["PA: Recámara 2", 380, 260, 200, 140],
      ["PA: Recámara 3", 580, 260, 200, 140],
      ["PA: Recámara principal", 0, 400, 780, 160],
    ]),
  },
  {
    key: "nogal",
    name: "Modelo Nogal",
    area_m2: 196,
    levels: 2,
    bedrooms: 3,
    bathrooms: 3.5,
    parking: 3,
    description: "La más amplia: estudio en planta baja, terraza techada, tres recámaras con baño propio y cochera para tres autos.",
    images: [houseArt("MODELO NOGAL · FACHADA", 2, "#efe4d2", "#8b4c2c"), roomArt("MODELO NOGAL · SALA", "#f6f3ee", "#8d7a5e")],
    plan_image: planArt("MODELO NOGAL · 196 m² (2 plantas)", [
      ["PB: Cochera", 0, 0, 260, 240],
      ["PB: Sala-comedor", 260, 0, 340, 240],
      ["PB: Estudio", 600, 0, 180, 240],
      ["PB: Cocina y terraza", 0, 240, 390, 150],
      ["PA: Recámaras 2 y 3", 390, 240, 390, 150],
      ["PA: Recámara principal con vestidor", 0, 390, 780, 170],
    ]),
  },
];

// Plano de lotificación de ejemplo (1200 × 820): las cuatro manzanas una debajo de otra, con la avenida de acceso y la
// caseta a la izquierda, un parque entre las manzanas 2 y 3 (los lotes «frente a área verde») y la casa club, la alberca y
// los juegos a la derecha. Cada lote mide de ancho lo que su frente (7 a 11 m); su centro es su lugar en el plano.
const PLAN_W = 1200;
const PLAN_H = 820;
const PLAN_ROW_Y = { 1: 90, 2: 250, 3: 490, 4: 650 };
const PLAN_ROW_H = 110;
const PLAN_X0 = 170;
const PLAN_LOT_W = { 126: 66, 160: 76, 180: 86, 200: 95, 220: 105 };

function layoutLots(lots) {
  const next = {};
  return lots.map((lot) => {
    const x = next[lot.block] ?? PLAN_X0;
    const w = PLAN_LOT_W[lot.land_m2];
    next[lot.block] = x + w;
    return { lot, x, y: PLAN_ROW_Y[lot.block], w, h: PLAN_ROW_H };
  });
}

function sitePlanArt(lots) {
  const street = "#d6dadf";
  const rows = layoutLots(lots)
    .map(({ lot, x, y, w, h }) => {
      const house = lot.model ? `<rect x="${x + 9}" y="${y + 22}" width="${w - 18}" height="${h - 50}" fill="#ece4d4" stroke="#c9bca3"/>` : "";
      return `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#fffdf7" stroke="#b3a68c" stroke-width="1.5"/>${house}`;
    })
    .join("");
  const trees = [398, 430, 600, 632].map((cx, i) => `<circle cx="${cx}" cy="${i % 2 ? 437 : 413}" r="11" fill="#5f9e57"/>`).join("");
  const label = (x, y, text, size = 13, fill = "#5b6470") =>
    `<text x="${x}" y="${y}" font-family="Inter,Arial,sans-serif" font-size="${size}" font-weight="700" letter-spacing="2" fill="${fill}">${text}</text>`;
  return svgUri(`<svg xmlns="http://www.w3.org/2000/svg" width="${PLAN_W}" height="${PLAN_H}" viewBox="0 0 ${PLAN_W} ${PLAN_H}">
    <rect width="${PLAN_W}" height="${PLAN_H}" fill="#eef2e6"/>
    <rect x="20" y="20" width="1160" height="780" fill="none" stroke="#9aa39a" stroke-width="4" stroke-dasharray="14 6"/>
    <rect x="100" y="40" width="950" height="50" fill="${street}"/>
    <rect x="100" y="200" width="950" height="50" fill="${street}"/>
    <rect x="100" y="360" width="950" height="130" fill="${street}"/>
    <rect x="100" y="600" width="950" height="50" fill="${street}"/>
    <rect x="100" y="40" width="70" height="720" fill="${street}"/>
    <rect x="1000" y="40" width="50" height="610" fill="${street}"/>
    <rect x="20" y="400" width="80" height="50" fill="${street}"/>
    <rect x="378" y="398" width="274" height="54" rx="10" fill="#a8d5a2" stroke="#7fb877"/>${trees}
    ${label(462, 430, "ÁREA VERDE", 12, "#2f5d2b")}
    <rect x="26" y="350" width="68" height="40" rx="4" fill="#ffffff" stroke="#7a8390"/>
    ${label(33, 375, "CASETA", 10)}
    ${label(26, 474, "ACCESO", 12, "#1f4f8a")}
    <path d="M30 425 h52 m-12 -10 l12 10 l-12 10" stroke="#1f4f8a" stroke-width="4" fill="none" stroke-linecap="round"/>
    <rect x="1060" y="90" width="110" height="160" rx="6" fill="#e6ebf2" stroke="#8a97a8"/>
    ${label(1072, 175, "CASA CLUB", 12)}
    <rect x="1060" y="270" width="110" height="90" rx="20" fill="#9fd3f0" stroke="#5aa5cf"/>
    ${label(1078, 320, "ALBERCA", 12, "#1d5f86")}
    <rect x="1060" y="400" width="110" height="200" rx="8" fill="#a8d5a2" stroke="#7fb877"/>
    ${label(1074, 495, "JUEGOS", 12, "#2f5d2b")}
    <rect x="860" y="90" width="140" height="110" fill="#d3e6c8"/><rect x="860" y="250" width="140" height="110" fill="#d3e6c8"/>
    ${rows}
    ${label(178, 72, "MANZANA 1")}${label(178, 232, "MANZANA 2")}${label(178, 478, "MANZANA 3")}${label(178, 632, "MANZANA 4")}
    <rect x="850" y="665" width="320" height="105" fill="#ffffff" stroke="#9aa39a"/>
    ${label(866, 700, "PRIVADA LOS ENCINOS", 16, "#0d2c54")}
    ${label(866, 724, "PLANO DE LOTIFICACIÓN", 11)}
    <text x="866" y="752" font-family="Inter,Arial,sans-serif" font-size="12" fill="#7a8390">Imagen ilustrativa · sin escala</text>
    <path d="M1140 755 l12 -40 l12 40 l-12 -9 z" fill="#0d2c54"/>
    ${label(1145, 708, "N", 12, "#0d2c54")}
  </svg>`);
}

// 4 manzanas, 40 lotes. Las manzanas 1 y 2 van más avanzadas (vendidas y apartadas, como una preventa con avance); en la 4
// hay cuatro lotes sin casa para quien quiere construir. Precios: base del modelo + el terreno extra a $6,500/m², +4 % en
// esquina y +3 % frente a área verde; un lote solo, $6,300/m². Todo determinístico.
function buildLots() {
  const base = { encino: 2150000, roble: 2950000, nogal: 3850000 };
  const size = { 126: [7, 18], 160: [8, 20], 180: [9, 20], 200: [10, 20], 220: [11, 20] };
  const round = (n) => Math.round(n / 5000) * 5000;
  const blocks = [
    { block: "1", view: "Norte", models: ["encino", "encino", "roble", "encino", "roble", "roble", "encino", "nogal", "roble", "nogal"], status: "vvvvvavava".split(""), green: [] },
    { block: "2", view: "Sur", models: ["roble", "encino", "encino", "roble", "nogal", "roble", "encino", "encino", "roble", "nogal"], status: "vvvavdadvd".split(""), green: [4, 5, 6, 7] },
    { block: "3", view: "Oriente", models: ["nogal", "roble", "encino", "encino", "roble", "nogal", "roble", "encino", "encino", "roble", "encino", "nogal"], status: "ddddaddddddd".split(""), green: [5, 6, 7] },
    { block: "4", view: "Poniente", models: ["", "", "", "", "roble", "nogal", "roble", "nogal"], status: "addddddd".split(""), green: [] },
  ];
  const STATUS = { v: "vendida", a: "apartada", d: "disponible" };
  const landOnlySizes = [220, 180, 180, 200];
  const lots = [];
  for (const { block, view, models, status, green } of blocks) {
    models.forEach((model, index) => {
      const lot = String(index + 1);
      const corner = index === 0 || index === models.length - 1;
      const greenArea = green.includes(index + 1);
      const land = model ? (corner || model === "nogal" ? 160 : 126) : landOnlySizes[index];
      let price = model ? base[model] + (land - 126) * 6500 : land * 6300;
      if (corner) price *= 1.04;
      if (greenArea) price *= 1.03;
      const [front, depth] = size[land];
      lots.push({
        number: `${block}-${lot}`,
        block,
        lot,
        model,
        price: round(price),
        status: STATUS[status[index]],
        land_m2: land,
        front_m: front,
        depth_m: depth,
        view,
        corner,
        green_area: greenArea,
        // Se vende en dos etapas: las manzanas 1 y 2 primero, la 3 y la 4 después.
        section: Number(block) <= 2 ? "Etapa 1" : "Etapa 2",
      });
    });
  }
  // Su lugar en el plano de lotificación de ejemplo: el centro de su rectángulo, en % de la imagen.
  for (const { lot, x, y, w, h } of layoutLots(lots)) {
    lot.plan_x = Math.round(((x + w / 2) / PLAN_W) * 10000) / 100;
    lot.plan_y = Math.round(((y + h / 2) / PLAN_H) * 10000) / 100;
  }
  return lots;
}

const PRIVADA_LOTS = buildLots();

// Formas de pago de ejemplo (preventa).
const AURORA_PLANS = [
  { name: "Contado", down_pct: 100, months: 0, monthly_pct: 0, discount_pct: 6 },
  { name: "Enganche y mensualidades", down_pct: 20, months: 18, monthly_pct: 30, discount_pct: 0 },
  { name: "Crédito bancario", down_pct: 10, months: 0, monthly_pct: 0, discount_pct: 0 },
];
const ENCINOS_PLANS = [
  { name: "Contado", down_pct: 100, months: 0, monthly_pct: 0, discount_pct: 5 },
  { name: "Enganche y mensualidades", down_pct: 15, months: 12, monthly_pct: 15, discount_pct: 0 },
  { name: "Infonavit o Fovissste", down_pct: 5, months: 0, monthly_pct: 0, discount_pct: 0 },
];

// Apartados de ejemplo (modo demo) sobre unidades que ya están «apartadas» en la lista: uno vencido, uno por vencer y
// uno con tiempo, para que se vean en «Mi día» y en el formulario del desarrollo. Las fechas se cuentan desde hoy.
export function developmentHoldsSeed(today = new Date()) {
  const day = (offset) => new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset).toLocaleDateString("en-CA");
  const created = (offset) => new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset, 11).toISOString();
  const hold = (id, development_id, unit_number, buyer_name, buyer_phone, amount, due, made) => ({
    id,
    development_id,
    unit_number,
    advisor_id: null,
    buyer_name,
    buyer_phone,
    amount,
    due_date: day(due),
    note: null,
    status: "vigente",
    created_by: "admin@aclpropiedades.com",
    created_at: created(made),
  });
  return [
    hold("devhold-demo-1", "dev-torre-aurora", "1001", "Familia Ramírez Ortiz", "871 555 0142", 30000, -2, -12),
    hold("devhold-demo-2", "dev-privada-los-encinos", "3-5", "Laura Méndez", "871 555 0187", 20000, 2, -5),
    hold("devhold-demo-3", "dev-privada-los-encinos", "2-7", "Jorge Salinas", "", 20000, 6, -1),
  ];
}

export const DEVELOPMENTS_SEED = [
  {
    id: "dev-torre-aurora",
    slug: "torre-aurora",
    name: "Torre Aurora",
    tagline: "Departamentos con vista a la ciudad, a minutos del Paseo Colón",
    description:
      "Torre residencial de 10 niveles con departamentos de una a tres recámaras, terrazas y amenidades de uso exclusivo para los residentes.\n\nEste es un desarrollo de ejemplo para mostrar cómo se presenta una torre completa en el sitio.",
    zone: "Torreón",
    address: "Blvd. Independencia 1200, Torreón, Coahuila",
    lat: 25.5428,
    lng: -103.4068,
    stage: "preventa",
    delivery_date: "Diciembre 2027",
    developer_name: "Grupo Constructor Aurora",
    developer_logo: "",
    hero_image: towerArt("TORRE AURORA"),
    images: [towerArt("TORRE AURORA"), roomArt("LOBBY", "#e8eef5", "#9fb0c8")],
    amenities: ["Alberca en azotea", "Gimnasio", "Salón de eventos", "Vigilancia 24 h", "Elevadores", "Cajón de estacionamiento techado"],
    maintenance_fee: 2800,
    accepted_credits: ["bancario"],
    payment_plans: AURORA_PLANS,
    reservation_amount: 30000,
    reservation_days: 10,
    models: MODELS,
    units: buildUnits(),
    disclaimer: "",
    published: true,
    created_at: "2026-10-01T12:00:00.000Z",
    updated_at: "2026-10-01T12:00:00.000Z",
  },
  {
    id: "dev-privada-los-encinos",
    kind: "privada",
    slug: "privada-los-encinos",
    name: "Privada Los Encinos",
    tagline: "Casas de una y dos plantas en privada con acceso controlado y áreas verdes",
    description:
      "Privada residencial de 40 lotes en cuatro manzanas y dos etapas, con tres modelos de casa y algunos lotes para construir a tu gusto.\n\nEste es un desarrollo de ejemplo para mostrar cómo se presenta una privada completa en el sitio.",
    zone: "Torreón",
    address: "Calzada de los Encinos 500, Torreón, Coahuila",
    lat: 25.5032,
    lng: -103.3815,
    stage: "construccion",
    delivery_date: "Junio 2027",
    developer_name: "Desarrolladora Encinos del Norte",
    developer_logo: "",
    hero_image: privadaArt("PRIVADA LOS ENCINOS"),
    images: [privadaArt("PRIVADA LOS ENCINOS"), houseArt("CASA CLUB", 1, "#e8eef5", "#5b6b7d")],
    amenities: ["Acceso controlado con caseta 24 h", "Casa club", "Alberca", "Áreas verdes y andador", "Juegos infantiles", "Calles con iluminación y banqueta"],
    maintenance_fee: 950,
    accepted_credits: ["infonavit", "fovissste", "bancario"],
    payment_plans: ENCINOS_PLANS,
    reservation_amount: 20000,
    reservation_days: 7,
    models: PRIVADA_MODELS,
    units: PRIVADA_LOTS,
    site_plan: sitePlanArt(PRIVADA_LOTS),
    disclaimer: "",
    published: true,
    created_at: "2026-11-20T12:00:00.000Z",
    updated_at: "2026-11-20T12:00:00.000Z",
  },
];
