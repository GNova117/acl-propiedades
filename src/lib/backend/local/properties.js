// Backend de modo demo (localStorage): métodos de «properties» (16). Se juntan en localBackend.js; `this` es el objeto completo, así que
// un método puede llamar a los de otros módulos como siempre.
import { buildHomeData } from "../../homeData";
import { ADVISORS, PROPERTIES, VENTAS_SEED, VISITS_SEED } from "../../seedData";
import { propertyFields } from "../../backendRules";
import { compressImageFile, compressImageFiles } from "../../imageCompression";
import { getOrCreateVisitorId } from "../../visitorId";
import { applyPriceChange } from "../../propertyBadges";
import { archivePatch, restorePatch, trashPatch } from "../../propertyTrash";
import { soldToArchive } from "../../soldArchive";
import { countByZone } from "../../zoneCounts";
import { computeSalesStats } from "../../trustStats";
import { KEYS, readStore, writeStore, writeStoreOrThrowFriendly, uid, nextPropertyCode, filesToDataUrls, withAdvisors, matchesFilters, SORTERS } from "./shared.js";
import { normalizePropertyCode } from "../../propertyUrl.js";

export const propertiesMethods = {
  // Mismo contrato opcional de paginación que supabaseBackend: sin
  // `pageSize` devuelve el arreglo completo como siempre.
  async getProperties(filters = {}) {
    const properties = readStore(KEYS.properties, PROPERTIES);
    const advisors = readStore(KEYS.advisors, ADVISORS);
    const filtered = properties.filter((p) => matchesFilters(p, filters));
    const sorted = (SORTERS[filters.sortBy] || SORTERS.newest)(filtered).map((p) => withAdvisors(p, advisors));
    if (filters.pageSize == null) return sorted;
    const from = (filters.page || 0) * filters.pageSize;
    return { data: sorted.slice(from, from + filters.pageSize), total: sorted.length };
  },

  async getTypeCounts() {
    return buildHomeData(await this.getProperties({ activeOnly: true })).counts;
  },

  // 401: cuántas propiedades ofrecidas hay por zona (mismo contrato que `public_zone_counts`).
  async getZoneCounts() {
    return countByZone(readStore(KEYS.properties, PROPERTIES));
  },

  async getHomeData() {
    return buildHomeData(await this.getProperties({ activeOnly: true }));
  },

  async getMarketRows() {
    const all = await this.getProperties({ activeOnly: true });
    return all.map((p) => ({ id: p.id, zone: p.zone, type: p.type, status: p.status, active: p.active, operation_type: p.operation_type, price: p.price, area_m2: p.area_m2 }));
  },

  async getPropertyRefs() {
    const all = await this.getProperties({});
    return all.map((p) => ({ id: p.id, code: p.code, title: p.title, price: p.price, advisors: (p.advisors || []).map((a) => ({ id: a.id, name: a.name })) }));
  },

  async getPropertiesByIds(ids) {
    const wanted = new Set((ids || []).filter(Boolean));
    return (await this.getProperties({ activeOnly: true })).filter((p) => wanted.has(p.id));
  },

  async getAdvisorProperties(advisorId) {
    return (await this.getProperties({ activeOnly: true })).filter((p) => (p.advisor_ids || []).includes(advisorId) || (p.advisors || []).some((a) => a.id === advisorId));
  },

  async getPropertyById(id) {
    const properties = readStore(KEYS.properties, PROPERTIES);
    const advisors = readStore(KEYS.advisors, ADVISORS);
    const found = properties.find((p) => p.id === id);
    return found ? withAdvisors(found, advisors) : null;
  },

  // Mismo contrato que public_sales_stats() de Supabase, calculado sobre las
  // ventas y propiedades locales del modo demo.
  async getPublicSalesStats() {
    return computeSalesStats(readStore(KEYS.ventas, VENTAS_SEED), readStore(KEYS.properties, PROPERTIES));
  },

  // Espejo de record_property_view (schema.sql): registra como máximo una
  // vista por visitante por propiedad por día y devuelve cuántos visitantes
  // distintos la vieron en los últimos `days` días.
  async trackPropertyView(propertyId, days = 3) {
    const visitorId = getOrCreateVisitorId();
    const today = new Date().toISOString().slice(0, 10);
    const views = readStore(KEYS.propertyViews, []);
    const alreadyToday = views.some((v) => v.property_id === propertyId && v.visitor_id === visitorId && v.viewed_on === today);
    if (!alreadyToday) {
      views.push({ property_id: propertyId, visitor_id: visitorId, viewed_on: today });
      writeStore(KEYS.propertyViews, views);
    }
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - days);
    const cutoffStr = cutoff.toISOString().slice(0, 10);
    const recentVisitors = new Set(
      views.filter((v) => v.property_id === propertyId && v.viewed_on > cutoffStr).map((v) => v.visitor_id)
    );
    return recentVisitors.size;
  },

  async getPropertyByCode(code) {
    const properties = readStore(KEYS.properties, PROPERTIES);
    const advisors = readStore(KEYS.advisors, ADVISORS);
    const normalized = normalizePropertyCode(code);
    const found = properties.find((p) => p.code === normalized);
    return found ? withAdvisors(found, advisors) : null;
  },

  async addProperty(data) {
    const properties = readStore(KEYS.properties, PROPERTIES);
    const newImages = await filesToDataUrls(await compressImageFiles(data.imageFiles));
    const images = [...(data.existingImages || []), ...newImages];
    const newVideos = await filesToDataUrls(data.videoFiles);
    const videos = [...(data.existingVideos || []), ...newVideos];
    const newTour360 = await filesToDataUrls(await compressImageFiles(data.tour360Files));
    const tour_360_images = [...(data.existingTour360Images || []), ...newTour360];
    const record = {
      id: uid("prop"),
      code: nextPropertyCode(),
      ...propertyFields(data, { images, videos, tour_360_images }, { isNew: true }),
      advisor_ids: data.advisor_ids || [],
      created_at: new Date().toISOString(),
    };
    properties.push(record);
    writeStoreOrThrowFriendly(KEYS.properties, properties);
    // Cada propiedad nueva llega ya con su proyecto de remodelación
    // vinculado — no requiere seleccionarse/capturarse a mano en
    // Remodelaciones (ver integración Propiedades → Remodelaciones →
    // Liquidación).
    await this.addRemodelProject({
      name: record.title,
      property_id: record.id,
      area_m2: record.area_m2,
      materials: [],
      spaces: [],
    });
    return record;
  },

  async updateProperty(id, data) {
    const properties = readStore(KEYS.properties, PROPERTIES);
    const idx = properties.findIndex((p) => p.id === id);
    if (idx === -1) throw new Error("Propiedad no encontrada");
    const newImages = await filesToDataUrls(await compressImageFiles(data.imageFiles));
    const images = [...(data.existingImages || []), ...newImages];
    const newVideos = await filesToDataUrls(data.videoFiles);
    const videos = [...(data.existingVideos || []), ...newVideos];
    const newTour360 = await filesToDataUrls(await compressImageFiles(data.tour360Files));
    const tour_360_images = [...(data.existingTour360Images || []), ...newTour360];
    const updated = {
      ...properties[idx],
      ...propertyFields(data, { images, videos, tour_360_images }),
      // Espejo del trigger set_price_drop de schema.sql.
      ...applyPriceChange(properties[idx], data.price),
      advisor_ids: data.advisor_ids || [],
      updated_at: new Date().toISOString(),
    };
    // Modo demo del "Historial" del admin: en Supabase esto lo hace un
    // trigger (log_property_changes(), corre pase lo que pase); aquí no
    // hay trigger real, así que se replica a mano justo antes de guardar,
    // comparando el registro viejo contra el nuevo.
    const changes = readStore(KEYS.propertyChanges, []);
    const previous = properties[idx];
    if (previous.price !== updated.price) {
      changes.push({
        id: uid("change"),
        property_id: id,
        changed_by: "Modo demo",
        field: "price",
        old_value: String(previous.price),
        new_value: String(updated.price),
        created_at: new Date().toISOString(),
      });
    }
    if (previous.status !== updated.status) {
      changes.push({
        id: uid("change"),
        property_id: id,
        changed_by: "Modo demo",
        field: "status",
        old_value: previous.status,
        new_value: updated.status,
        created_at: new Date().toISOString(),
      });
    }
    writeStore(KEYS.propertyChanges, changes);
    properties[idx] = updated;
    writeStoreOrThrowFriendly(KEYS.properties, properties);
    return updated;
  },

  // Solo el interruptor «Activa»: guardar la propiedad entera desde la lista borraba sus videos y fotos 360° (934).
  async setPropertyActive(id, active) {
    const properties = readStore(KEYS.properties, PROPERTIES);
    const idx = properties.findIndex((p) => p.id === id);
    if (idx === -1) throw new Error("Propiedad no encontrada");
    properties[idx] = { ...properties[idx], active: Boolean(active), updated_at: new Date().toISOString() };
    writeStoreOrThrowFriendly(KEYS.properties, properties);
    return properties[idx];
  },

  async getPropertyChanges(propertyId) {
    const changes = readStore(KEYS.propertyChanges, []);
    return changes
      .filter((c) => c.property_id === propertyId)
      .slice()
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  },

  // Espejo de setPropertyFloorPlan de Supabase: el plano queda como data: URL.
  async setPropertyFloorPlan(id, file) {
    const properties = readStore(KEYS.properties, PROPERTIES);
    const idx = properties.findIndex((p) => p.id === id);
    if (idx === -1) throw new Error("Propiedad no encontrada");
    const [url] = file ? await filesToDataUrls([file]) : [null];
    properties[idx] = { ...properties[idx], floor_plan_url: url, updated_at: new Date().toISOString() };
    writeStore(KEYS.properties, properties);
    return properties[idx];
  },

  async deleteProperty(id) {
    const properties = readStore(KEYS.properties, PROPERTIES);
    writeStore(
      KEYS.properties,
      properties.filter((p) => p.id !== id)
    );
    // Igual que el ON DELETE CASCADE de Supabase: la bitácora y el
    // presupuesto de la casa se van con ella.
    writeStore(KEYS.propertyLog, readStore(KEYS.propertyLog, []).filter((e) => e.property_id !== id));
    writeStore(KEYS.propertyBudgets, readStore(KEYS.propertyBudgets, []).filter((b) => b.property_id !== id));
    writeStore(KEYS.visits, readStore(KEYS.visits, VISITS_SEED).filter((v) => v.property_id !== id));
    writeStore(KEYS.reportLinks, readStore(KEYS.reportLinks, []).filter((l) => l.property_id !== id));
    writeStore(KEYS.propertyOwners, readStore(KEYS.propertyOwners, []).filter((o) => o.property_id !== id));
    writeStore(KEYS.openHouses, readStore(KEYS.openHouses, []).filter((o) => o.property_id !== id));
  },

  // ── 454 papelera · 412 archivo · 455 destacar a mano (mismas reglas que en Supabase) ──
  async trashProperty(id) {
    return this._patchProperty(id, trashPatch());
  },
  async restoreProperty(id) {
    return this._patchProperty(id, restorePatch());
  },
  async archiveProperty(id) {
    return this._patchProperty(id, archivePatch());
  },
  async setPropertyFeatured(id, featured) {
    return this._patchProperty(id, { featured_at: featured ? new Date().toISOString() : null });
  },
  // «No avisar» esta baja de precio a quienes pidieron alerta: solo se les avisará si el precio baja más (migración 0144).
  // Sin el SQL el error se muestra: la baja ya está guardada, solo no se pudo silenciar.
  async mutePriceAlerts(id, price) {
    return this._patchProperty(id, { price_alert_muted_price: Number(price) });
  },
  async _patchProperty(id, patch) {
    const properties = readStore(KEYS.properties, PROPERTIES);
    const idx = properties.findIndex((p) => p.id === id);
    if (idx === -1) throw new Error("Propiedad no encontrada");
    properties[idx] = { ...properties[idx], ...patch, updated_at: new Date().toISOString() };
    writeStore(KEYS.properties, properties);
    return properties[idx];
  },

  // 426: el cliente vendedor ligado a la propiedad (o null).
  async getPropertyOwner(propertyId) {
    const link = readStore(KEYS.propertyOwners, []).find((o) => o.property_id === propertyId);
    if (!link) return null;
    const client = readStore(KEYS.clients, []).find((c) => c.id === link.client_id);
    return client ? { id: client.id, name: client.name, phone: client.phone || null, email: client.email || null } : null;
  },
  async getPropertyOwnerNames() {
    const clients = new Map(readStore(KEYS.clients, []).map((c) => [c.id, c.name]));
    return Object.fromEntries(readStore(KEYS.propertyOwners, []).map((o) => [o.property_id, clients.get(o.client_id)]));
  },
  async setPropertyOwner(propertyId, clientId) {
    const rest = readStore(KEYS.propertyOwners, []).filter((o) => o.property_id !== propertyId);
    writeStore(KEYS.propertyOwners, clientId ? [...rest, { property_id: propertyId, client_id: clientId, updated_at: new Date().toISOString() }] : rest);
    return clientId || null;
  },

  // 412: regla de archivo automático de vendidas (apagada por omisión). En el modo demo no hay corrida diaria: se aplica al abrir el panel.
  async getArchiveRule() {
    return readStore(KEYS.archiveRule, { enabled: false, days: 180 });
  },
  async saveArchiveRule({ enabled, days }) {
    writeStore(KEYS.archiveRule, { enabled: Boolean(enabled), days: Number(days) });
  },
  // Lo que en Supabase hace la corrida diaria (pg_cron): archiva las vendidas vencidas si la regla está encendida.
  async archiveDueProperties() {
    const rule = readStore(KEYS.archiveRule, { enabled: false, days: 180 });
    if (!rule.enabled) return 0;
    const properties = readStore(KEYS.properties, PROPERTIES);
    const due = new Set(soldToArchive(properties, readStore(KEYS.ventas, VENTAS_SEED), rule.days).map((p) => p.id));
    if (due.size === 0) return 0;
    const patch = archivePatch();
    writeStore(KEYS.properties, properties.map((p) => (due.has(p.id) ? { ...p, ...patch } : p)));
    return due.size;
  },
  async countSoldToArchive(days) {
    return soldToArchive(readStore(KEYS.properties, PROPERTIES), readStore(KEYS.ventas, VENTAS_SEED), Number(days)).length;
  },

  async _prepareLocalChecklist(checklist) {
    const result = [];
    for (const entry of checklist) {
      if (entry.file) {
        const prepared = await compressImageFile(entry.file);
        const [dataUrl] = await filesToDataUrls([prepared]);
        result.push({ category: entry.category, key: entry.key, estado: entry.estado, file_path: dataUrl });
      } else if (entry.removed) {
        result.push({ category: entry.category, key: entry.key, estado: entry.estado, file_path: null });
      } else {
        result.push({ category: entry.category, key: entry.key, estado: entry.estado, file_path: entry.file_path || null });
      }
    }
    return result;
  },

  // Replica en JS lo que en Supabase hace _visit_report_payload (schema.sql):
  // una lista CERRADA de campos por visita — sin nombre del prospecto, sin
  // asesor, sin notas internas. Lo usan tanto la vista previa del personal como
  // la página pública por token.
  // Espejo del objeto `interest` de _visit_report_payload (schema.sql): vistas de la ficha (una por visitante y
  // día), personas distintas, personas distintas en los últimos 7 días, favoritos y veces compartida.
  _propertyInterest(propertyId) {
    const views = readStore(KEYS.propertyViews, []).filter((v) => v.property_id === propertyId);
    const events = readStore(KEYS.propertyEvents, []).filter((e) => e.property_id === propertyId);
    const weekAgo = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10);
    return {
      views: views.length,
      unique_visitors: new Set(views.map((v) => v.visitor_id)).size,
      views_7d: new Set(views.filter((v) => v.viewed_on > weekAgo).map((v) => v.visitor_id)).size,
      favorites: new Set(events.filter((e) => e.kind === "favorite").map((e) => e.visitor_id)).size,
      shares: events.filter((e) => e.kind === "share").length,
    };
  },

  _visitReportPayload(propertyId) {
    const property = readStore(KEYS.properties, PROPERTIES).find((p) => p.id === propertyId);
    if (!property) return null;
    const sale = property.status === "vendida" ? readStore(KEYS.ventas, VENTAS_SEED).find((v) => v.property_id === propertyId) : null;
    return {
      property: {
        title: property.title,
        code: property.code || null,
        zone: property.zone,
        status: property.status,
        created_at: property.created_at || null,
        main_image: property.main_image || null,
      },
      sold_on: sale?.fecha_venta || null,
      interest: this._propertyInterest(propertyId),
      visits: readStore(KEYS.visits, VISITS_SEED)
        .filter((v) => v.property_id === propertyId)
        .sort((a, b) => String(b.visited_at).localeCompare(String(a.visited_at)))
        .map((v) => ({
          visited_at: v.visited_at,
          interest: v.interest,
          reasons: v.reasons || [],
          comments: v.comments?.trim() || null,
        })),
    };
  },
};
