import { describe, it, expect } from "vitest";
import {
  parseUnitsCsv,
  unitsToCsv,
  parsePrice,
  normalizeUnitStatus,
  developmentStats,
  modelStats,
  groupUnitsByFloor,
  filterUnits,
  resolveUnit,
  unitWhatsappText,
  validateDevelopment,
  developmentSlug,
  resolveDevelopmentMedia,
  buildDevelopmentPayload,
  EMPTY_UNIT_FILTERS,
  developmentKind,
  emptyUnitFilters,
  groupUnitsByBlock,
  developmentBlocks,
  developmentWhatsappText,
  lotId,
  LAND_ONLY,
  planPosition,
  clampPlanPercent,
  hasSitePlan,
  keepPlanPositions,
  developmentSections,
  groupBlocksBySection,
  acceptedCredits,
  pendingAmenitySuggestions,
  appendAmenity,
  AMENITY_SUGGESTIONS,
  fitSeoText,
  developmentSeoDescription,
  unitFromParams,
  unitSeoText,
} from "./developments";

const MODELS = [
  { key: "a", name: "Modelo A", area_m2: 62, bedrooms: 1, bathrooms: 1, parking: 1, images: ["a.jpg"] },
  { key: "b", name: "Modelo B", area_m2: 88, bedrooms: 2, bathrooms: 2, parking: 2, images: ["b.jpg"] },
];

const DEV = {
  name: "Torre Aurora",
  models: MODELS,
  units: [
    { number: "101", floor: 1, model: "a", price: 1800000, status: "vendida", view: "Norte" },
    { number: "102", floor: 1, model: "b", price: 2500000, status: "disponible", view: "Sur" },
    { number: "201", floor: 2, model: "a", price: 1850000, status: "disponible", view: "Norte" },
    { number: "202", floor: 2, model: "b", price: 2550000, status: "apartada", view: "Sur" },
    { number: "301", floor: 3, model: "a", price: 1900000, status: "disponible", view: "Norte" },
  ],
};

describe("parsePrice", () => {
  it("acepta símbolo de pesos, comas y decimales", () => {
    expect(parsePrice("$1,850,000")).toBe(1850000);
    expect(parsePrice("2500000.50")).toBe(2500000.5);
  });
  it("rechaza vacío, texto y cero", () => {
    expect(parsePrice("")).toBeNull();
    expect(parsePrice("mucho")).toBeNull();
    expect(parsePrice("0")).toBeNull();
  });
});

describe("normalizeUnitStatus", () => {
  it("entiende masculino, femenino y mayúsculas", () => {
    expect(normalizeUnitStatus("Apartado")).toBe("apartada");
    expect(normalizeUnitStatus(" VENDIDO ")).toBe("vendida");
    expect(normalizeUnitStatus("Disponible")).toBe("disponible");
    expect(normalizeUnitStatus("rentado")).toBeNull();
  });
});

describe("parseUnitsCsv", () => {
  it("lee encabezados en cualquier orden y acepta el nombre o la clave del modelo", () => {
    const text = "piso,numero,modelo,estatus,precio\n1,101,Modelo A,vendido,1800000\n2,201,b,disponible,2550000";
    const { units, errors } = parseUnitsCsv(text, MODELS);
    expect(errors).toEqual([]);
    expect(units).toEqual([
      { number: "101", floor: 1, model: "a", price: 1800000, status: "vendida", view: "" },
      { number: "201", floor: 2, model: "b", price: 2550000, status: "disponible", view: "" },
    ]);
  });

  it("sin encabezados usa el orden número, piso, modelo, precio, estatus, vista", () => {
    const { units, errors } = parseUnitsCsv("301;3;a;1900000;apartada;Poniente", MODELS);
    expect(errors).toEqual([]);
    expect(units[0]).toMatchObject({ number: "301", floor: 3, status: "apartada", view: "Poniente" });
  });

  it("acepta pegado desde Excel (tabuladores) y precios con comas entre comillas", () => {
    const { units } = parseUnitsCsv("101\t1\ta\t$1,800,000\tdisponible", MODELS);
    expect(units[0].price).toBe(1800000);
    const quoted = parseUnitsCsv('numero,piso,modelo,precio\n101,1,a,"1,800,000"', MODELS);
    expect(quoted.units[0].price).toBe(1800000);
  });

  it("estatus vacío cuenta como disponible", () => {
    const { units } = parseUnitsCsv("numero,piso,modelo,precio\n101,1,a,1800000", MODELS);
    expect(units[0].status).toBe("disponible");
  });

  it("reporta cada fila mala con su número de línea y conserva las buenas", () => {
    const text = [
      "numero,piso,modelo,precio,estatus",
      "101,1,a,1800000,disponible",
      "101,1,a,1800000,disponible",
      "102,x,a,1800000,disponible",
      "103,1,zzz,1800000,disponible",
      "104,1,a,gratis,disponible",
      "105,1,a,1800000,regalado",
      ",1,a,1800000,disponible",
    ].join("\n");
    const { units, errors } = parseUnitsCsv(text, MODELS);
    expect(units.map((u) => u.number)).toEqual(["101"]);
    expect(errors.map((e) => e.line)).toEqual([3, 4, 5, 6, 7, 8]);
    expect(errors[0].message).toMatch(/repetido/);
    expect(errors[2].message).toMatch(/modelo/);
  });

  it("texto vacío no es error", () => {
    expect(parseUnitsCsv("  \n ", MODELS)).toEqual({ units: [], errors: [] });
  });
});

describe("unitsToCsv", () => {
  it("exporta algo que parseUnitsCsv vuelve a leer igual", () => {
    const csv = unitsToCsv(DEV.units, MODELS);
    const { units, errors } = parseUnitsCsv(csv, MODELS);
    expect(errors).toEqual([]);
    expect(units).toEqual(DEV.units);
  });
});

describe("developmentStats", () => {
  it("cuenta por estatus y toma el precio inicial solo de los disponibles", () => {
    const stats = developmentStats(DEV);
    expect(stats).toMatchObject({ total: 5, available: 3, reserved: 1, sold: 1, fromPrice: 1850000, toPrice: 2500000, floors: 3 });
  });
  it("rangos de m² y recámaras salen de los modelos en uso", () => {
    const stats = developmentStats(DEV);
    expect(stats).toMatchObject({ minArea: 62, maxArea: 88, minBedrooms: 1, maxBedrooms: 2 });
  });
  it("una torre sin departamentos no truena", () => {
    expect(developmentStats({ models: MODELS, units: [] })).toMatchObject({ total: 0, fromPrice: null, floors: 0 });
  });
});

describe("modelStats", () => {
  it("cuántos quedan y desde cuánto, por modelo", () => {
    const [a, b] = modelStats(DEV);
    expect(a).toMatchObject({ total: 3, available: 2, fromPrice: 1850000 });
    expect(b).toMatchObject({ total: 2, available: 1, fromPrice: 2500000 });
  });
});

describe("groupUnitsByFloor", () => {
  it("el piso más alto primero y los deptos en orden numérico", () => {
    const grouped = groupUnitsByFloor([...DEV.units].reverse());
    expect(grouped.map((g) => g.floor)).toEqual([3, 2, 1]);
    expect(grouped[2].units.map((u) => u.number)).toEqual(["101", "102"]);
  });
});

describe("resolveUnit", () => {
  it("hereda m², recámaras y fotos del modelo", () => {
    const unit = resolveUnit(DEV, DEV.units[1]);
    expect(unit).toMatchObject({ area_m2: 88, bedrooms: 2, model_name: "Modelo B", images: ["b.jpg"], type: "departamento" });
  });
});

describe("filterUnits", () => {
  it("por defecto solo muestra disponibles, del piso más alto al más bajo", () => {
    expect(filterUnits(DEV).map((u) => u.number)).toEqual(["301", "201", "102"]);
  });
  it("combina modelo, recámaras, piso mínimo y presupuesto", () => {
    expect(filterUnits(DEV, { ...EMPTY_UNIT_FILTERS, status: "", model: "b" }).map((u) => u.number)).toEqual(["202", "102"]);
    expect(filterUnits(DEV, { ...EMPTY_UNIT_FILTERS, bedrooms: "2" }).map((u) => u.number)).toEqual(["102"]);
    expect(filterUnits(DEV, { ...EMPTY_UNIT_FILTERS, floorFrom: "3" }).map((u) => u.number)).toEqual(["301"]);
    expect(filterUnits(DEV, { ...EMPTY_UNIT_FILTERS, maxPrice: "1900000" }).map((u) => u.number)).toEqual(["301", "201"]);
  });
  it("ordena por precio", () => {
    expect(filterUnits(DEV, { ...EMPTY_UNIT_FILTERS, sortBy: "price_asc" }).map((u) => u.number)).toEqual(["201", "301", "102"]);
  });
  it("estatus vacío trae todos", () => {
    expect(filterUnits(DEV, { ...EMPTY_UNIT_FILTERS, status: "" })).toHaveLength(5);
  });
});

describe("unitWhatsappText", () => {
  it("menciona torre, depto, piso y modelo", () => {
    const text = unitWhatsappText(DEV, resolveUnit(DEV, DEV.units[1]), "https://x.test/d");
    expect(text).toContain("departamento 102");
    expect(text).toContain("piso 1");
    expect(text).toContain("Modelo B");
    expect(text).toContain("Torre Aurora");
    expect(text.endsWith("https://x.test/d")).toBe(true);
  });
});

describe("validateDevelopment", () => {
  const ok = { name: "Torre", developer_name: "Desarrolladora", zone: "Torreón", models: MODELS, units: DEV.units };
  it("sin errores cuando todo está completo", () => {
    expect(validateDevelopment(ok)).toEqual({});
  });
  it("exige nombre, desarrollador y zona", () => {
    expect(validateDevelopment({ ...ok, name: " ", developer_name: "", zone: "" })).toEqual({
      name: "required",
      developer_name: "required",
      zone: "required",
    });
  });
  it("detecta modelos incompletos o repetidos y deptos con modelo inexistente", () => {
    expect(validateDevelopment({ ...ok, models: [{ key: "a", name: "" }] }).models).toBe("modelIncomplete");
    expect(validateDevelopment({ ...ok, models: [MODELS[0], MODELS[0]] }).models).toBe("modelDuplicate");
    expect(validateDevelopment({ ...ok, models: [MODELS[0]] }).units).toBe("unitModelMissing");
  });
});

describe("developmentSlug", () => {
  it("minúsculas, sin acentos y con guiones", () => {
    expect(developmentSlug("Torre Aurora")).toBe("torre-aurora");
    expect(developmentSlug("  Residencial Ámbar  II ")).toBe("residencial-ambar-ii");
    expect(developmentSlug("***")).toBe("desarrollo");
  });
});

describe("resolveDevelopmentMedia", () => {
  const upload = async (files) => files.map((f) => `up:${f}`);
  it("junta fotos existentes con las nuevas, en orden, por torre y por modelo", async () => {
    const media = await resolveDevelopmentMedia(
      {
        heroFile: "hero.jpg",
        existingImages: ["old1"],
        imageFiles: ["new1", "new2"],
        models: [
          { key: "a", existingImages: ["a-old"], imageFiles: ["a-new"], planFile: "plan.png" },
          { key: "b", existingImages: [], imageFiles: [], existingPlan: "b-plan" },
        ],
      },
      upload
    );
    expect(media.hero_image).toBe("up:hero.jpg");
    expect(media.images).toEqual(["old1", "up:new1", "up:new2"]);
    expect(media.models.a).toEqual({ images: ["a-old", "up:a-new"], plan_image: "up:plan.png" });
    expect(media.models.b).toEqual({ images: [], plan_image: "b-plan" });
  });
  it("sin portada propia usa la primera foto de la galería", async () => {
    const media = await resolveDevelopmentMedia({ existingImages: ["g1", "g2"], models: [] }, upload);
    expect(media.hero_image).toBe("g1");
  });
});

describe("buildDevelopmentPayload", () => {
  it("recorta textos, convierte números y descarta amenidades vacías", () => {
    const payload = buildDevelopmentPayload(
      {
        name: "  Torre Aurora ",
        zone: "Torreón",
        developer_name: " Grupo X ",
        stage: "inventada",
        lat: "25.5",
        lng: "",
        amenities: [" Alberca ", "", "Gimnasio"],
        models: [{ key: "a", name: " A ", area_m2: "62", bedrooms: "1", bathrooms: "", parking: "" }],
        units: [{ number: 101, floor: "1", model: "a", price: "1800000", status: "disponible" }],
        published: 1,
      },
      { hero_image: "h", developer_logo: "", images: ["g"], models: { a: { images: ["m"], plan_image: "" } } }
    );
    expect(payload).toMatchObject({
      name: "Torre Aurora",
      developer_name: "Grupo X",
      stage: "preventa",
      lat: 25.5,
      lng: null,
      amenities: ["Alberca", "Gimnasio"],
      published: true,
      developer_logo: null,
    });
    expect(payload.models[0]).toMatchObject({ name: "A", area_m2: 62, bedrooms: 1, bathrooms: null, images: ["m"], plan_image: null });
    expect(payload.units[0]).toEqual({ number: "101", floor: 1, model: "a", price: 1800000, status: "disponible", view: "" });
  });
});

// ── Privadas (fraccionamientos residenciales) ──────────────────────────────

const CASAS = [
  { key: "encino", name: "Modelo Encino", area_m2: 105, bedrooms: 2, bathrooms: 2, parking: 2, levels: 1, images: ["e.jpg"] },
  { key: "roble", name: "Modelo Roble", area_m2: 148, bedrooms: 3, bathrooms: 2.5, parking: 2, levels: 2, images: ["r.jpg"] },
];

const PRIVADA = {
  kind: "privada",
  name: "Privada Los Encinos",
  models: CASAS,
  units: [
    { number: "2-1", block: "2", lot: "1", model: "encino", price: 2200000, status: "disponible", land_m2: 126, corner: true },
    { number: "1-10", block: "1", lot: "10", model: "roble", price: 3000000, status: "disponible", land_m2: 140 },
    { number: "1-2", block: "1", lot: "2", model: "encino", price: 2150000, status: "vendida", land_m2: 126 },
    { number: "3-1", block: "3", lot: "1", model: "", price: 1100000, status: "disponible", land_m2: 180, green_area: true },
  ],
};

describe("developmentKind", () => {
  it("todo lo que no dice privada es torre (filas viejas sin tipo)", () => {
    expect(developmentKind({ kind: "privada" })).toBe("privada");
    expect(developmentKind({})).toBe("torre");
    expect(developmentKind({ kind: "otra" })).toBe("torre");
    expect(developmentKind(null)).toBe("torre");
  });
});

describe("parseUnitsCsv (privada)", () => {
  it("lee manzana, lote, modelo, terreno, frente, fondo, esquina y área verde con encabezados de Excel", () => {
    const csv = "Manzana\tLote\tModelo\tM² terreno\tFrente\tFondo\tPrecio\tEstatus\tOrientación\tEsquina\tÁrea verde\n" +
      "1\t1\tModelo Encino\t126\t7\t18\t$2,150,000\tvendido\tNorte\tsí\t\n" +
      "1\t2\troble\t140\t\t\t3000000\t\tSur\t\tx";
    const { units, errors } = parseUnitsCsv(csv, CASAS, "privada");
    expect(errors).toEqual([]);
    expect(units[0]).toEqual({
      number: "1-1", block: "1", lot: "1", model: "encino", price: 2150000, status: "vendida",
      land_m2: 126, front_m: 7, depth_m: 18, view: "Norte", corner: true, green_area: false,
    });
    expect(units[1]).toMatchObject({ number: "1-2", model: "roble", status: "disponible", front_m: null, corner: false, green_area: true });
  });

  it("sin encabezados usa manzana, lote, modelo, terreno, precio, estatus, orientación", () => {
    const { units, errors } = parseUnitsCsv('3,7,Modelo Roble,160,"2,950,000",apartado,Oriente', CASAS, "privada");
    expect(errors).toEqual([]);
    expect(units[0]).toMatchObject({ number: "3-7", block: "3", lot: "7", model: "roble", land_m2: 160, price: 2950000, status: "apartada", view: "Oriente" });
  });

  it("un lote sin modelo (vacío o «terreno») es solo terreno, pero necesita sus m²", () => {
    const { units, errors } = parseUnitsCsv("4,1,terreno,180,1100000\n4,2,,200,1200000\n4,3,,,900000", CASAS, "privada");
    expect(units.map((u) => [u.number, u.model])).toEqual([["4-1", ""], ["4-2", ""]]);
    expect(errors).toEqual([{ line: 3, message: "Manzana 4, lote 3: un lote sin casa necesita sus m² de terreno." }]);
  });

  it("sin manzana el lote se llama solo por su número; reporta repetidos, modelos y números malos", () => {
    const csv = "lote,modelo,terreno,precio\n5,Modelo Encino,126,2100000\n5,Modelo Encino,126,2100000\n6,Modelo Pino,126,2100000\n7,Modelo Encino,mucho,2100000\n8,Modelo Encino,126,gratis";
    const { units, errors } = parseUnitsCsv(csv, CASAS, "privada");
    expect(units.map((u) => u.number)).toEqual(["5"]);
    expect(errors.map((e) => e.line)).toEqual([3, 4, 5, 6]);
    expect(errors[0].message).toMatch(/repetido/);
    expect(errors[1].message).toMatch(/Modelo Pino/);
    expect(errors[2].message).toMatch(/terreno/);
    expect(errors[3].message).toMatch(/precio/);
  });
});

describe("unitsToCsv (privada)", () => {
  it("exporta algo que parseUnitsCsv vuelve a leer igual, incluidos los lotes sin casa", () => {
    const { units } = parseUnitsCsv("1,1,Modelo Encino,126,2150000,disponible,Norte\n3,1,,180,1100000,apartado,Sur", CASAS, "privada");
    const again = parseUnitsCsv(unitsToCsv(units, CASAS, "privada"), CASAS, "privada");
    expect(again.errors).toEqual([]);
    expect(again.units).toEqual(units);
  });
});

describe("lotId", () => {
  it("manzana-lote, o solo el lote si no hay manzana", () => {
    expect(lotId("3", "12")).toBe("3-12");
    expect(lotId("", "12")).toBe("12");
    expect(lotId(" 2 ", " 4 ")).toBe("2-4");
  });
});

describe("resolveUnit (privada)", () => {
  it("la casa hereda construcción, recámaras y niveles del modelo; el terreno es del lote", () => {
    const casa = resolveUnit(PRIVADA, PRIVADA.units[0]);
    expect(casa).toMatchObject({ model_name: "Modelo Encino", area_m2: 105, land_m2: 126, levels: 1, land_only: false, type: "casa" });
  });
  it("un lote sin modelo es solo terreno, sin fotos de modelo ni mensualidad de crédito de vivienda", () => {
    const lote = resolveUnit(PRIVADA, PRIVADA.units[3]);
    expect(lote).toMatchObject({ model_name: "", land_only: true, area_m2: null, bedrooms: null, images: [], type: "terreno" });
  });
});

describe("developmentStats (privada)", () => {
  it("rango de terreno de los lotes, construcción de los modelos y cuántos son solo terreno", () => {
    const stats = developmentStats(PRIVADA);
    expect(stats).toMatchObject({ total: 4, available: 3, sold: 1, minLand: 126, maxLand: 180, minArea: 105, maxArea: 148, landOnly: 1, floors: 0 });
  });
  it("en una torre no hay terreno ni lotes sin casa", () => {
    expect(developmentStats(DEV)).toMatchObject({ minLand: null, maxLand: null, landOnly: 0, floors: 3 });
  });
});

describe("groupUnitsByBlock", () => {
  it("manzanas en orden numérico y lotes en orden numérico (2 antes que 10)", () => {
    const groups = groupUnitsByBlock(PRIVADA.units);
    expect(groups.map((g) => g.block)).toEqual(["1", "2", "3"]);
    expect(groups[0].units.map((u) => u.lot)).toEqual(["2", "10"]);
  });
  it("los lotes sin manzana quedan juntos en una fila sin nombre", () => {
    expect(groupUnitsByBlock([{ lot: "2" }, { lot: "1" }])).toEqual([{ block: "", units: [{ lot: "1" }, { lot: "2" }] }]);
  });
  it("developmentBlocks da la lista para el filtro", () => {
    expect(developmentBlocks(PRIVADA)).toEqual(["1", "2", "3"]);
  });
});

describe("filterUnits (privada)", () => {
  const all = { ...emptyUnitFilters("privada"), status: "" };
  it("por defecto solo disponibles, por manzana y lote", () => {
    expect(emptyUnitFilters("privada").sortBy).toBe("lot_asc");
    expect(emptyUnitFilters().sortBy).toBe("floor_desc");
    expect(filterUnits(PRIVADA, emptyUnitFilters("privada")).map((u) => u.number)).toEqual(["1-10", "2-1", "3-1"]);
  });
  it("«solo terreno», manzana, terreno mínimo y esquina/área verde", () => {
    expect(filterUnits(PRIVADA, { ...all, model: LAND_ONLY }).map((u) => u.number)).toEqual(["3-1"]);
    expect(filterUnits(PRIVADA, { ...all, block: "1" }).map((u) => u.number)).toEqual(["1-2", "1-10"]);
    expect(filterUnits(PRIVADA, { ...all, minLand: "140" }).map((u) => u.number)).toEqual(["1-10", "3-1"]);
    expect(filterUnits(PRIVADA, { ...all, premium: true }).map((u) => u.number)).toEqual(["2-1", "3-1"]);
  });
  it("ordena por terreno de mayor a menor", () => {
    expect(filterUnits(PRIVADA, { ...all, sortBy: "land_desc" }).map((u) => u.number)).toEqual(["3-1", "1-10", "1-2", "2-1"]);
  });
  it("con recámaras mínimas los lotes sin casa no salen", () => {
    expect(filterUnits(PRIVADA, { ...all, bedrooms: "2" }).some((u) => u.land_only)).toBe(false);
  });
});

describe("WhatsApp (privada)", () => {
  it("menciona lote, manzana y modelo — o «solo terreno»", () => {
    const casa = resolveUnit(PRIVADA, PRIVADA.units[0]);
    expect(unitWhatsappText(PRIVADA, casa, "https://x/y")).toBe("Hola, me interesa el lote 1 de la manzana 2 (modelo Modelo Encino) de Privada Los Encinos.\nhttps://x/y");
    const lote = resolveUnit(PRIVADA, PRIVADA.units[3]);
    expect(unitWhatsappText(PRIVADA, lote)).toBe("Hola, me interesa el lote 1 de la manzana 3 (solo terreno) de Privada Los Encinos.");
    expect(developmentWhatsappText(PRIVADA)).toBe("Hola, quiero información de las casas y lotes de Privada Los Encinos.");
  });
});

describe("validateDevelopment (privada)", () => {
  const base = { name: "P", developer_name: "D", zone: "Torreón", models: CASAS };
  it("en una privada un lote sin modelo es válido; en una torre no", () => {
    const units = [{ number: "1-1", model: "" }];
    expect(validateDevelopment({ ...base, kind: "privada", units })).toEqual({});
    expect(validateDevelopment({ ...base, units })).toEqual({ units: "unitModelMissing" });
  });
  it("un modelo que ya no existe sigue siendo error en la privada", () => {
    expect(validateDevelopment({ ...base, kind: "privada", units: [{ number: "1-1", model: "pino" }] })).toEqual({ units: "unitModelMissing" });
  });
});

describe("buildDevelopmentPayload (privada)", () => {
  it("guarda el tipo, los niveles del modelo y los datos de cada lote", () => {
    const payload = buildDevelopmentPayload(
      {
        kind: "privada",
        name: "Privada",
        zone: "Torreón",
        developer_name: "D",
        models: [{ key: "encino", name: "Encino", area_m2: "105", levels: "1" }],
        units: [{ block: "1", lot: "3", model: "", price: "1100000", status: "disponible", land_m2: "180", front_m: "", corner: 1 }],
      },
      { hero_image: "", developer_logo: "", images: [], models: {} }
    );
    expect(payload.kind).toBe("privada");
    expect(payload.models[0]).toMatchObject({ area_m2: 105, levels: 1 });
    expect(payload.units[0]).toEqual({
      number: "1-3", block: "1", lot: "3", model: "", price: 1100000, status: "disponible",
      land_m2: 180, front_m: null, depth_m: null, view: "", corner: true, green_area: false,
    });
  });
  it("sin tipo (o uno inventado) se guarda como torre y sin niveles", () => {
    const payload = buildDevelopmentPayload(
      { kind: "castillo", name: "T", zone: "Z", developer_name: "D", models: [{ key: "a", name: "A" }], units: [] },
      { hero_image: "", developer_logo: "", images: [], models: {} }
    );
    expect(payload.kind).toBe("torre");
    expect(payload.models[0]).not.toHaveProperty("levels");
  });
});

describe("plano de lotificación", () => {
  it("planPosition acepta 0 a 100 (también como texto) y redondea a dos decimales", () => {
    expect(planPosition({ plan_x: 12.3456, plan_y: "80" })).toEqual({ plan_x: 12.35, plan_y: 80 });
    expect(planPosition({ plan_x: 0, plan_y: 100 })).toEqual({ plan_x: 0, plan_y: 100 });
    expect(planPosition({ plan_x: 50 })).toBeNull();
    expect(planPosition({ plan_x: "", plan_y: 3 })).toBeNull();
    expect(planPosition({ plan_x: 101, plan_y: 3 })).toBeNull();
    expect(planPosition({ plan_x: "x", plan_y: 3 })).toBeNull();
    expect(planPosition(null)).toBeNull();
  });

  it("clampPlanPercent deja el punto dentro de la imagen", () => {
    expect(clampPlanPercent(-4)).toBe(0);
    expect(clampPlanPercent(104.2)).toBe(100);
    expect(clampPlanPercent(33.3333)).toBe(33.33);
  });

  it("hasSitePlan pide privada, imagen y al menos un lote ubicado", () => {
    const units = [{ number: "1-1", plan_x: 10, plan_y: 20 }];
    expect(hasSitePlan({ kind: "privada", site_plan: "plano.png", units })).toBe(true);
    expect(hasSitePlan({ kind: "privada", site_plan: "", units })).toBe(false);
    expect(hasSitePlan({ kind: "privada", site_plan: "plano.png", units: [{ number: "1-1" }] })).toBe(false);
    expect(hasSitePlan({ kind: "torre", site_plan: "plano.png", units })).toBe(false);
  });

  it("la lista pegada lee plano_x y plano_y (los dos o ninguno, de 0 a 100)", () => {
    const csv = "manzana,lote,modelo,terreno,precio,plano_x,plano_y\n1,1,terreno,180,1100000,12.5,\"40,25\"\n1,2,terreno,180,1100000,,\n1,3,terreno,180,1100000,120,4\n1,4,terreno,180,1100000,30,";
    const { units, errors } = parseUnitsCsv(csv, CASAS, "privada");
    expect(units[0]).toMatchObject({ number: "1-1", plan_x: 12.5, plan_y: 40.25 });
    expect(units[1]).not.toHaveProperty("plan_x");
    expect(errors.map((e) => e.line)).toEqual([4, 5]);
    expect(errors[0].message).toMatch(/posición en el plano/);
  });

  it("la lista descargada incluye el plano solo si hay lotes ubicados, y se vuelve a leer igual", () => {
    const { units } = parseUnitsCsv("1,1,Modelo Encino,126,2150000\n1,2,,180,1100000", CASAS, "privada");
    expect(unitsToCsv(units, CASAS, "privada").split("\n")[0]).not.toMatch(/plano_x/);
    const placed = [{ ...units[0], plan_x: 10.5, plan_y: 20 }, units[1]];
    const csv = unitsToCsv(placed, CASAS, "privada");
    expect(csv.split("\n")[0]).toMatch(/,plano_x,plano_y$/);
    const again = parseUnitsCsv(csv, CASAS, "privada");
    expect(again.errors).toEqual([]);
    expect(again.units).toEqual(placed);
  });

  it("keepPlanPositions conserva el lugar de los lotes que ya estaban ubicados", () => {
    const previous = [{ number: "1-1", plan_x: 10, plan_y: 20 }, { number: "1-2", plan_x: 30, plan_y: 40 }];
    const pasted = [{ number: "1-1", price: 1 }, { number: "1-2", price: 2, plan_x: 50, plan_y: 60 }, { number: "1-3", price: 3 }];
    expect(keepPlanPositions(pasted, previous)).toEqual([
      { number: "1-1", price: 1, plan_x: 10, plan_y: 20 },
      { number: "1-2", price: 2, plan_x: 50, plan_y: 60 },
      { number: "1-3", price: 3 },
    ]);
  });

  it("el payload guarda el plano y el lugar de cada lote solo en una privada", () => {
    const data = {
      kind: "privada",
      name: "P",
      zone: "Z",
      developer_name: "D",
      models: [],
      units: [{ block: "1", lot: "1", price: 1, status: "disponible", land_m2: 100, plan_x: "12.345", plan_y: 7 }, { block: "1", lot: "2", price: 1, status: "disponible", land_m2: 100 }],
    };
    const media = { hero_image: "", developer_logo: "", images: [], models: {}, site_plan: "plano.png" };
    const payload = buildDevelopmentPayload(data, media);
    expect(payload.site_plan).toBe("plano.png");
    expect(payload.units[0]).toMatchObject({ plan_x: 12.35, plan_y: 7 });
    expect(payload.units[1]).not.toHaveProperty("plan_x");
    expect(buildDevelopmentPayload({ ...data, kind: "torre", units: [] }, media).site_plan).toBeNull();
  });

  it("resolveDevelopmentMedia sube el plano nuevo o conserva el que había", async () => {
    const upload = async (files) => files.map((f) => `up:${f.name}`);
    expect((await resolveDevelopmentMedia({ sitePlanFile: { name: "plano.png" } }, upload)).site_plan).toBe("up:plano.png");
    expect((await resolveDevelopmentMedia({ existingSitePlan: "viejo.png" }, upload)).site_plan).toBe("viejo.png");
    expect((await resolveDevelopmentMedia({}, upload)).site_plan).toBe("");
  });
});

// ── Extras: etapas, cuota de mantenimiento, créditos y amenidades sugeridas ──

const ETAPAS = {
  ...PRIVADA,
  units: [
    { number: "3-1", block: "3", lot: "1", model: "", price: 1100000, status: "disponible", land_m2: 180, section: "Etapa 2" },
    { number: "1-1", block: "1", lot: "1", model: "encino", price: 2150000, status: "disponible", land_m2: 126, section: "Etapa 1" },
    { number: "2-1", block: "2", lot: "1", model: "roble", price: 3000000, status: "vendida", land_m2: 140, section: "Etapa 1" },
    { number: "1-2", block: "1", lot: "2", model: "encino", price: 2150000, status: "disponible", land_m2: 126, section: "Etapa 1" },
  ],
};

describe("etapas de una privada", () => {
  it("lee la columna etapa (o sección, o fase) y la vuelve a exportar", () => {
    const csv = "manzana,lote,modelo,terreno,precio,etapa\n1,1,Modelo Encino,126,2150000,Etapa 1\n3,1,,180,1100000, Etapa 2 \n4,1,,180,1100000,";
    const { units, errors } = parseUnitsCsv(csv, CASAS, "privada");
    expect(errors).toEqual([]);
    expect(units.map((u) => u.section)).toEqual(["Etapa 1", "Etapa 2", undefined]);
    expect(unitsToCsv(units, CASAS, "privada").split("\n")[0]).toMatch(/,etapa$/);
    expect(parseUnitsCsv(unitsToCsv(units, CASAS, "privada"), CASAS, "privada").units).toEqual(units);
    expect(parseUnitsCsv("manzana,lote,terreno,precio,sección\n1,1,126,900000,Norte", CASAS, "privada").units[0].section).toBe("Norte");
    expect(parseUnitsCsv("manzana,lote,terreno,precio,fase\n1,1,126,900000,Fase 3", CASAS, "privada").units[0].section).toBe("Fase 3");
  });

  it("sin etapas el CSV no agrega la columna", () => {
    const { units } = parseUnitsCsv("1,1,Modelo Encino,126,2150000", CASAS, "privada");
    expect(unitsToCsv(units, CASAS, "privada")).not.toMatch(/etapa/);
  });

  it("si dos etapas repiten la manzana 1, el error explica cómo escribirla", () => {
    const csv = "manzana,lote,terreno,precio,etapa\n1,1,126,900000,Etapa 1\n1,1,126,900000,Etapa 2\n1,2,126,900000,Etapa 1\n1,2,126,900000,Etapa 1";
    const { units, errors } = parseUnitsCsv(csv, CASAS, "privada");
    expect(units.map((u) => u.number)).toEqual(["1-1", "1-2"]);
    expect(errors.map((e) => e.line)).toEqual([3, 5]);
    expect(errors[0].message).toMatch(/repetido/);
    expect(errors[0].message).toMatch(/«E2-1»/);
    expect(errors[1].message).not.toMatch(/etapa/);
  });

  it("lista las etapas en orden y agrupa las manzanas bajo su etapa", () => {
    expect(developmentSections(ETAPAS)).toEqual(["Etapa 1", "Etapa 2"]);
    expect(developmentSections(PRIVADA)).toEqual([]);
    expect(groupBlocksBySection(ETAPAS.units).map((g) => [g.section, g.blocks.map((b) => b.block)])).toEqual([
      ["Etapa 1", ["1", "2"]],
      ["Etapa 2", ["3"]],
    ]);
    expect(groupBlocksBySection(PRIVADA.units)).toHaveLength(1);
    expect(developmentBlocks(ETAPAS)).toEqual(["1", "2", "3"]);
    expect(developmentBlocks(ETAPAS, "Etapa 2")).toEqual(["3"]);
  });

  it("filtra por etapa y ordena por etapa, manzana y lote", () => {
    const all = { ...emptyUnitFilters("privada"), status: "" };
    expect(filterUnits(ETAPAS, { ...all, section: "Etapa 1" }).map((u) => u.number)).toEqual(["1-1", "1-2", "2-1"]);
    expect(filterUnits(ETAPAS, all).map((u) => u.number)).toEqual(["1-1", "1-2", "2-1", "3-1"]);
  });

  it("el WhatsApp dice la etapa después de la manzana", () => {
    const lote = resolveUnit(ETAPAS, ETAPAS.units[0]);
    expect(unitWhatsappText(ETAPAS, lote)).toBe("Hola, me interesa el lote 1 de la manzana 3, Etapa 2 (solo terreno) de Privada Los Encinos.");
  });

  it("guarda la etapa de cada lote solo si la tiene", () => {
    const payload = buildDevelopmentPayload(
      {
        kind: "privada",
        name: "P",
        zone: "Z",
        developer_name: "D",
        models: [],
        units: [
          { block: "1", lot: "1", model: "", price: "1", land_m2: "100", section: " Etapa 1 " },
          { block: "2", lot: "1", model: "", price: "1", land_m2: "100", section: "" },
        ],
      },
      { hero_image: "", developer_logo: "", images: [], models: {} }
    );
    expect(payload.units[0].section).toBe("Etapa 1");
    expect(payload.units[1]).not.toHaveProperty("section");
  });
});

describe("cuota de mantenimiento y créditos", () => {
  const base = { name: "P", developer_name: "D", zone: "Torreón", models: CASAS, kind: "privada", units: [] };
  const media = { hero_image: "", developer_logo: "", images: [], models: {} };

  it("la cuota es opcional, pero si se escribe debe ser un número de 0 en adelante", () => {
    expect(validateDevelopment({ ...base, maintenance_fee: "" })).toEqual({});
    expect(validateDevelopment({ ...base, maintenance_fee: "950" })).toEqual({});
    expect(validateDevelopment({ ...base, maintenance_fee: 0 })).toEqual({});
    expect(validateDevelopment({ ...base, maintenance_fee: "-5" })).toEqual({ maintenance_fee: "maintenanceInvalid" });
    expect(validateDevelopment({ ...base, maintenance_fee: "mucho" })).toEqual({ maintenance_fee: "maintenanceInvalid" });
  });

  it("guarda la cuota (vacía o 0 = sin cuota) y solo créditos conocidos, en orden", () => {
    const payload = buildDevelopmentPayload({ ...base, maintenance_fee: "950.5", accepted_credits: ["bancario", "inventado", "infonavit"] }, media);
    expect(payload.maintenance_fee).toBe(950.5);
    expect(payload.accepted_credits).toEqual(["infonavit", "bancario"]);
    const empty = buildDevelopmentPayload({ ...base, maintenance_fee: "0" }, media);
    expect(empty.maintenance_fee).toBeNull();
    expect(empty.accepted_credits).toEqual([]);
  });

  it("acceptedCredits ignora valores desconocidos y respeta el orden", () => {
    expect(acceptedCredits({ accepted_credits: ["cofinavit", "x", "fovissste"] })).toEqual(["fovissste", "cofinavit"]);
    expect(acceptedCredits({})).toEqual([]);
    expect(acceptedCredits(null)).toEqual([]);
  });
});

describe("amenidades sugeridas", () => {
  it("ofrece las de privada o las de torre, sin las que ya están (sin importar acentos ni mayúsculas)", () => {
    const pending = pendingAmenitySuggestions("privada", "casa club\nAREAS VERDES\n");
    expect(pending).not.toContain("Casa club");
    expect(pending).not.toContain("Áreas verdes");
    expect(pending).toContain("Alberca");
    expect(pendingAmenitySuggestions("torre", "")).toEqual(AMENITY_SUGGESTIONS.torre);
    expect(pendingAmenitySuggestions(undefined, "")).toEqual(AMENITY_SUGGESTIONS.torre);
  });

  it("agrega al final, una por renglón, sin dejar renglones vacíos", () => {
    expect(appendAmenity("", "Alberca")).toBe("Alberca");
    expect(appendAmenity("Gimnasio\n\n", "Alberca")).toBe("Gimnasio\nAlberca");
    expect(appendAmenity("Gimnasio", "Alberca")).toBe("Gimnasio\nAlberca");
  });
});

describe("textos para Google y WhatsApp (525/526)", () => {
  it("fitSeoText junta frases hasta el límite sin cortar ninguna a la mitad", () => {
    expect(fitSeoText(["Uno.", null, "Dos.", "Tres."], 9)).toBe("Uno. Dos.");
    // La primera frase va aunque se pase: sin ella no habría descripción.
    expect(fitSeoText(["Una frase larguísima.", "Otra."], 5)).toBe("Una frase larguísima.");
  });

  it("la descripción de una privada dice qué es, dónde, desde cuánto y cuántos lotes quedan", () => {
    const text = developmentSeoDescription({ ...PRIVADA, zone: "Torreón", delivery_date: "2027-06-01", tagline: "Vive en calma" });
    expect(text).toMatch(/^Privada Los Encinos: privada residencial en Torreón\. Casas y lotes desde \$1,100,000; 3 de 4 lotes disponibles\. Entrega: /);
    expect(text).toMatch(/Vive en calma\.$/);
    expect(text.length).toBeLessThanOrEqual(160);
  });

  it("la de una torre habla de departamentos", () => {
    expect(developmentSeoDescription({ ...DEV, zone: "Torreón" })).toBe(
      "Torre Aurora: torre de departamentos en Torreón. Departamentos desde $1,850,000; 3 de 5 departamentos disponibles.",
    );
  });

  it("unitFromParams lee ?lote= en una privada y ?depto= en una torre", () => {
    expect(unitFromParams(PRIVADA, new URLSearchParams("lote=1-10"))).toMatchObject({ number: "1-10", model_name: "Modelo Roble" });
    expect(unitFromParams(DEV, new URLSearchParams("depto=202"))).toMatchObject({ number: "202", floor: 2 });
    expect(unitFromParams(DEV, new URLSearchParams("depto=999"))).toBeNull();
    expect(unitFromParams(DEV, new URLSearchParams(""))).toBeNull();
  });

  it("unitSeoText: título con lote y manzana, y sin repetir «Modelo Modelo»", () => {
    const unit = unitFromParams({ ...PRIVADA, zone: "Torreón" }, new URLSearchParams("lote=1-10"));
    const { title, description } = unitSeoText({ ...PRIVADA, zone: "Torreón" }, unit);
    expect(title).toBe("Lote 10, manzana 1 · Privada Los Encinos");
    expect(description).toMatch(/^Modelo Roble · 140 m² de terreno · /);
    expect(description).not.toMatch(/Modelo Modelo/);
    expect(description).toMatch(/Disponible: \$3,000,000\. Privada Los Encinos, Torreón\.$/);
    const sold = unitSeoText(DEV, unitFromParams(DEV, new URLSearchParams("depto=101")));
    expect(sold.title).toBe("Depto. 101, piso 1 · Torre Aurora");
    expect(sold.description).toMatch(/Vendido\.$/);
  });
});
