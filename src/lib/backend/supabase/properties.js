// Backend con Supabase: métodos de «properties» (13). Se juntan en supabaseBackend.js; `this` es el objeto completo, así que
// un método puede llamar a los de otros módulos como siempre.
import { propertyMediaPaths } from "../../propertyMediaCleanup.js";
import { FEATURED_POOL, VIDEO_POOL, buildHomeData } from "../../homeData";
import { supabase } from "../../supabaseClient";
import { normalizeOperation } from "../../operationType";
import { getOrCreateVisitorId } from "../../visitorId";
import { isValidBounds, accentPattern, supabaseSearchFilters } from "../../propertySearch";
import { saveWithExtrasFallback } from "../../propertyExtras";
import { countByZone } from "../../zoneCounts";
import { PRICE_DROP_DAYS } from "../../propertyBadges";
import { archivePatch, restorePatch, trashPatch } from "../../propertyTrash";
import { fetchAll, discardUploads, collectMedia, isMissingColumn, isMissingTable, mapPropertyRow, propertySelect, hasStaffSession, PROPERTY_SELECT_STAFF, PROPERTY_SELECT_PUBLIC, PROPERTY_SORTERS, loadBackendRules } from "./shared.js";
import { normalizePropertyCode } from "../../propertyUrl.js";

const withExtrasFallback = (payload, run) => saveWithExtrasFallback(payload, run, isMissingColumn);

export const propertiesMethods = {
  // `page`/`pageSize` son opcionales: sin ellos se comporta exactamente
  // igual que antes (devuelve el arreglo completo) — así no se toca a los
  // ~20 llamadores (admin, reportes, el buscador global, etc.) que sí
  // necesitan el catálogo entero. Solo el listado público (/propiedades)
  // los manda, para no bajar cada propiedad —con todas sus imágenes— de
  // una sola vez conforme crece el catálogo. `count: "exact"` le pide a
  // Postgres el total de filas que cumplen el filtro en la misma consulta
  // (vía el header Content-Range), sin una segunda ida y vuelta.
  async getProperties(filters = {}) {
    const paginated = filters.pageSize != null;
    const select = await propertySelect();
    // 454: lo que está en la papelera solo sale al pedirlo (`trashed`); las pantallas del panel (sin `activeOnly`) no lo ven. Si la base
    // aún no tiene la columna `deleted_at` (SQL sin correr), se reintenta sin ese filtro.
    const build = (withTrashFilter) => {
      let query = supabase.from("properties").select(select, paginated ? { count: "exact" } : undefined);
      if (filters.trashed) query = query.not("deleted_at", "is", null);
      else if (withTrashFilter && !filters.activeOnly) query = query.is("deleted_at", null);
      if (filters.activeOnly) query = query.eq("active", true);
      if (filters.type) query = query.eq("type", filters.type);
      else if (filters.types) query = query.in("type", filters.types);
      if (filters.operation_type) query = query.eq("operation_type", normalizeOperation(filters.operation_type));
      if (filters.statuses?.length) query = query.in("status", filters.statuses);
      if (filters.tipo_nave) query = query.eq("tipo_nave", filters.tipo_nave);
      if (filters.zone) {
        // Colonia exacta (páginas de aterrizaje) o parte del nombre, sin importar mayúsculas ni acentos (lo que se escribe en el filtro).
        if (filters.zoneExact) query = query.eq("zone", filters.zone);
        else query = query.filter("zone", "imatch", accentPattern(filters.zone)); // 629
      }
      // Página de ciudad (628): la zona es la ciudad sola o «Ciudad - Colonia». Se filtra en la base, no en el teléfono.
      if (filters.city) {
        const city = String(filters.city).replace(/["\\%_*(),]/g, "");
        query = query.or(`zone.ilike."${city}",zone.ilike."${city} - %"`);
      }
      // 631: «nuevas desde tu última visita».
      if (filters.createdAfter) query = query.gt("created_at", new Date(filters.createdAfter).toISOString());
      if (filters.minPrice != null) query = query.gte("price", filters.minPrice);
      if (filters.maxPrice != null) query = query.lte("price", filters.maxPrice);
      if (filters.minArea != null) query = query.gte("area_m2", filters.minArea);
      if (filters.maxArea != null) query = query.lte("area_m2", filters.maxArea);
      if (filters.minBedrooms != null) query = query.gte("bedrooms", filters.minBedrooms);
      if (filters.minBathrooms != null) query = query.gte("bathrooms", filters.minBathrooms);
      if (filters.minParking != null) query = query.gte("parking", filters.minParking);
      if (filters.amenities?.length) query = query.contains("amenities", filters.amenities);
      if (filters.gated) query = query.eq("gated_community", true);
      // 340: «rebajadas» = bajaron de precio en los últimos PRICE_DROP_DAYS días (previous_price solo se guarda al bajar).
      if (filters.dropped) query = query.not("previous_price", "is", null).gte("price_changed_at", new Date(Date.now() - PRICE_DROP_DAYS * 86400000).toISOString());
      if (filters.credit) query = query.contains("credit_types", [filters.credit]);
      // 338: filtros de renta (mismas reglas que matchesFilters en el modo demo).
      if (filters.furnished) query = query.eq("furnished", true);
      if (filters.petsAllowed) query = query.eq("pets_allowed", true);
      if (filters.maxDeposit != null) query = query.lte("rent_deposit", filters.maxDeposit);
      if (filters.maxLeaseMonths != null) query = query.lte("min_lease_months", filters.maxLeaseMonths);
      if (/^\d{4}-\d{2}-\d{2}$/.test(filters.availableBy || "")) query = query.or(`available_from.is.null,available_from.lte.${filters.availableBy}`);
      // Búsqueda de texto: un `or` por palabra (se combinan con Y). Ver propertySearch.js.
      for (const clause of supabaseSearchFilters(filters.q)) query = query.or(clause);
      // "Buscar en esta zona" del mapa.
      if (isValidBounds(filters.bounds)) {
        query = query
          .gte("lat", filters.bounds.south)
          .lte("lat", filters.bounds.north)
          .gte("lng", filters.bounds.west)
          .lte("lng", filters.bounds.east);
      }
      for (const [column, ascending, extra] of PROPERTY_SORTERS[filters.sortBy] || PROPERTY_SORTERS.newest) {
        query = query.order(column, { ascending, ...extra });
      }
      if (paginated) {
        const from = (filters.page || 0) * filters.pageSize;
        query = query.range(from, from + filters.pageSize - 1);
      } else {
        query = query.order("id"); // el catálogo completo se pide por páginas (fetchAll): el orden no puede empatar
      }
      return query;
    };
    if (!paginated) {
      const all = (withTrashFilter) => fetchAll(() => build(withTrashFilter));
      const rows = await all(true).catch((err) => {
        if (isMissingColumn(err) && !filters.trashed) return all(false);
        throw err;
      });
      return rows.map(mapPropertyRow);
    }
    let { data, error, count } = await build(true);
    if (error && isMissingColumn(error) && !filters.trashed) ({ data, error, count } = await build(false));
    if (error) throw error;
    const mapped = (data || []).map(mapPropertyRow);
    return { data: mapped, total: count ?? mapped.length };
  },

  // Cuántas propiedades activas hay por tipo: { casa: 12, terreno: 3, ... }. Un conteo en el servidor (public_type_counts);
  // si esa función aún no existe (no se ha corrido el SQL), se cuenta bajando la lista como antes.
  async getTypeCounts() {
    const { data, error } = await supabase.rpc("public_type_counts");
    if (!error && data && typeof data === "object") return data;
    return buildHomeData(await this.getProperties({ activeOnly: true })).counts;
  },

  // 401: cuántas propiedades ofrecidas hay por zona, { zona: n }. Un conteo en el servidor (public_zone_counts); si esa función aún
  // no existe (no se ha corrido el SQL), se cuenta con las filas mínimas del resumen de mercado.
  async getZoneCounts() {
    const { data, error } = await supabase.rpc("public_zone_counts");
    if (!error && data && typeof data === "object") return data;
    return countByZone(await this.getMarketRows());
  },

  // Lo del inicio sin bajar el catálogo: conteos por tipo, cuántas están disponibles y solo los candidatos a «destacadas» y
  // «recorridos en video» (ver lib/homeData.js, que garantiza la misma selección que con todo el catálogo).
  async getHomeData() {
    const counts = await supabase.rpc("public_type_counts");
    if (counts.error || !counts.data || typeof counts.data !== "object") {
      return buildHomeData(await this.getProperties({ activeOnly: true })); // respaldo: aún sin el SQL
    }
    const since = new Date(Date.now() - 30 * 86400000).toISOString();
    const select = await propertySelect();
    const base = () => supabase.from("properties").select(select).eq("active", true).eq("status", "disponible");
    const [available, newest, dropped, videos, pinned] = await Promise.all([
      supabase.from("properties").select("id", { count: "exact", head: true }).eq("active", true).eq("status", "disponible"),
      base().not("main_image", "is", null).order("created_at", { ascending: false }).limit(FEATURED_POOL),
      base().not("main_image", "is", null).not("previous_price", "is", null).gte("price_changed_at", since).order("created_at", { ascending: false }).limit(FEATURED_POOL),
      base().neq("videos", "{}").order("created_at", { ascending: false }).limit(VIDEO_POOL),
      // 455: las fijadas a mano (si la base aún no tiene `featured_at`, esta consulta falla y simplemente no hay fijadas).
      base().not("main_image", "is", null).not("featured_at", "is", null).order("featured_at", { ascending: false }).limit(FEATURED_POOL),
    ]);
    const failed = [available, newest, dropped, videos].find((r) => r.error);
    if (failed) throw failed.error;
    if (pinned.error && !isMissingColumn(pinned.error)) throw pinned.error;
    const pool = new Map([...(pinned.data || []), ...(dropped.data || []), ...(newest.data || [])].map((row) => [row.id, mapPropertyRow(row)]));
    return {
      counts: counts.data,
      availableCount: available.count || 0,
      featuredPool: [...pool.values()],
      videoPool: (videos.data || []).map(mapPropertyRow),
    };
  },

  // 221: lo mínimo para el resumen de mercado de una ciudad o colonia (zona, tipo, precio, superficie, operación y estatus) de las
  // propiedades activas: sin fotos, videos ni descripciones. La página ya pedía el catálogo completo dos veces (resumen + listado).
  async getMarketRows() {
    return fetchAll(() =>
      supabase.from("properties").select("id, zone, type, status, active, operation_type, price, area_m2").eq("active", true).order("id"),
    );
  },

  // Referencias mínimas de TODAS las propiedades (para pantallas que solo muestran código, título, precio y asesores, como Mensajes):
  // evita bajar fotos, videos y descripciones de todo el catálogo.
  async getPropertyRefs() {
    const rows = await fetchAll(() =>
      supabase.from("properties").select("id, code, title, price, property_advisors(advisor_id, advisors(id, name))").order("created_at", { ascending: false }).order("id"),
    );
    return rows.map((row) => ({
      id: row.id,
      code: row.code,
      title: row.title,
      price: row.price,
      advisors: (row.property_advisors || []).map((pa) => pa.advisors).filter(Boolean),
    }));
  },

  // Solo propiedades publicadas (activas), por sus ids: el sitio público las pide así (p. ej. las vendidas del bloque de confianza).
  async getPropertiesByIds(ids) {
    const list = (ids || []).filter(Boolean);
    if (list.length === 0) return [];
    const { data, error } = await supabase.from("properties").select(await propertySelect()).eq("active", true).in("id", list);
    if (error) throw error;
    return (data || []).map(mapPropertyRow);
  },

  // Las de un asesor, sin bajar el catálogo completo para quedarse con unas pocas.
  async getAdvisorProperties(advisorId) {
    const { data, error } = await supabase.from("property_advisors").select("property_id").eq("advisor_id", advisorId);
    if (error) throw error;
    return this.getPropertiesByIds((data || []).map((row) => row.property_id));
  },

  async getPropertyById(id) {
    const staff = await hasStaffSession();
    const { data, error } = await supabase.from("properties").select(staff ? PROPERTY_SELECT_STAFF : PROPERTY_SELECT_PUBLIC).eq("id", id).maybeSingle();
    if (error) throw error;
    if (!data) return null;
    const property = mapPropertyRow(data);
    // Con la ubicación aproximada, `lat`/`lng` de la fila son el punto difuminado. El personal con Propiedades recibe las exactas
    // (la tabla las protege con RLS: para los demás la consulta vuelve vacía y se queda el punto difuminado), para que el formulario
    // las muestre y vuelva a guardar las exactas, no las difuminadas.
    if (staff && property.location_approximate) {
      const { data: exact } = await supabase.from("property_exact_location").select("lat, lng").eq("property_id", id).maybeSingle();
      if (exact) return { ...property, lat: exact.lat, lng: exact.lng };
    }
    return property;
  },

  async getPropertyByCode(code) {
    const normalized = normalizePropertyCode(code);
    const { data, error } = await supabase.from("properties").select(await propertySelect()).eq("code", normalized).maybeSingle();
    if (error) throw error;
    return data ? mapPropertyRow(data) : null;
  },

  // record_property_view (schema.sql, security definer): registra la vista
  // de este visitante (como máximo una por día, por propiedad) y devuelve en
  // la misma llamada cuántos visitantes distintos la vieron en los últimos
  // `days` días — para el indicador "N vistas recientes" de la ficha pública.
  async trackPropertyView(propertyId, days = 3) {
    const { data, error } = await supabase.rpc("record_property_view", {
      p_property_id: propertyId,
      p_visitor_id: getOrCreateVisitorId(),
      p_days: days,
    });
    if (error) throw error;
    return data || 0;
  },

  // public_sales_stats (schema.sql, security definer): cifras agregadas de
  // ventas para el inicio (total, último año, días promedio, vendidas
  // recientes). `ventas` es interna; la función no revela asesor ni fechas.
  async getPublicSalesStats() {
    const { data, error } = await supabase.rpc("public_sales_stats");
    if (error) throw error;
    return data;
  },

  async addProperty(data) {
    const { propertyFields } = await loadBackendRules();
    const uploaded = [];
    const { images, videos, tour_360_images } = await collectMedia(data, uploaded);
    const payload = propertyFields(data, { images, videos, tour_360_images }, { isNew: true });
    const { data: inserted, error } = await withExtrasFallback(payload, (row) => supabase.from("properties").insert(row).select().single());
    if (error) {
      await discardUploads(uploaded);
      throw error;
    }
    await this._syncAdvisors(inserted.id, data.advisor_ids || []);
    // Cada propiedad nueva llega ya con su proyecto de remodelación
    // vinculado — no requiere seleccionarse/capturarse a mano en
    // Remodelaciones (ver integración Propiedades → Remodelaciones →
    // Liquidación).
    await this.addRemodelProject({
      name: inserted.title,
      property_id: inserted.id,
      area_m2: inserted.area_m2,
      materials: [],
      spaces: [],
    });
    return inserted;
  },

  async updateProperty(id, data) {
    const { propertyFields } = await loadBackendRules();
    const uploaded = [];
    const { images, videos, tour_360_images } = await collectMedia(data, uploaded);
    const payload = { ...propertyFields(data, { images, videos, tour_360_images }), updated_at: new Date().toISOString() };
    const { data: updated, error } = await withExtrasFallback(payload, (row) => supabase.from("properties").update(row).eq("id", id).select().single());
    if (error) {
      await discardUploads(uploaded);
      throw error;
    }
    await this._syncAdvisors(id, data.advisor_ids || []);
    return updated;
  },

  // Solo el interruptor «Activa»: guardar la propiedad entera desde la lista borraba sus videos y fotos 360° (934).
  async setPropertyActive(id, active) {
    const { data, error } = await supabase
      .from("properties")
      .update({ active: Boolean(active), updated_at: new Date().toISOString() })
      .eq("id", id)
      .select()
      .single();
    if (error) throw error;
    return data;
  },

  // Plano de la propiedad que se ve en la ficha pública (columna
  // `floor_plan_url`, ver el bloque "Plano en la ficha" de schema.sql). Va
  // aparte de addProperty/updateProperty a propósito: guardar una propiedad
  // no depende de que esa columna ya exista, solo esta acción. `file` = el
  // PNG/JPG del plano, o null para quitarlo. Se sube tal cual (sin
  // recomprimir a JPEG, que mancha las líneas finas de un plano).
  async setPropertyFloorPlan(id, file) {
    let url = null;
    let uploadedPath = null;
    if (file) {
      const ext = (file.type === "image/jpeg" ? "jpg" : "png");
      uploadedPath = `plano-${id}-${Date.now()}.${ext}`;
      const { error: uploadError } = await supabase.storage.from("property-images").upload(uploadedPath, file, { upsert: false, contentType: file.type || "image/png" });
      if (uploadError) throw uploadError;
      url = supabase.storage.from("property-images").getPublicUrl(uploadedPath).data.publicUrl;
    }
    const { data, error } = await supabase
      .from("properties")
      .update({ floor_plan_url: url, updated_at: new Date().toISOString() })
      .eq("id", id)
      .select()
      .single();
    if (error) {
      if (uploadedPath) await discardUploads([{ bucket: "property-images", path: uploadedPath }]);
      throw error;
    }
    return data;
  },

  async deleteProperty(id) {
    // Borrar la propiedad borra en cascada las filas de su bitácora, pero no
    // los comprobantes en Storage: se anotan antes y se limpian después. Es
    // "lo mejor posible" a propósito (sin el apartado 'bitacora' RLS devuelve
    // 0 filas; si la tabla aún no existe, `data` llega vacío): nada de eso
    // debe impedir borrar la propiedad.
    const { data: logFiles } = await supabase.from("property_log").select("file_path").eq("property_id", id).not("file_path", "is", null);
    // 501: las fotos, videos, 360° y plano de la propiedad también se limpian (se leen antes de borrar la fila).
    const { data: media } = await supabase.from("properties").select("images, videos, tour_360_images, floor_plan_url").eq("id", id).maybeSingle();
    const { error } = await supabase.from("properties").delete().eq("id", id);
    if (error) throw error;
    if (logFiles?.length) await supabase.storage.from("property-log-files").remove(logFiles.map((f) => f.file_path));
    for (const [bucket, paths] of Object.entries(propertyMediaPaths(media))) {
      const { error: removeError } = await supabase.storage.from(bucket).remove(paths);
      if (removeError) console.error("deleteProperty: no se pudieron borrar archivos de", bucket, removeError);
    }
  },

  // ── 454 papelera · 412 archivo · 455 destacar a mano (migración 0134) ──
  // Mandar a la papelera, archivar o restaurar no borra nada: la propiedad queda inactiva (el público no la ve) con su marca.
  async trashProperty(id) {
    return this._patchProperty(id, trashPatch());
  },
  async restoreProperty(id) {
    return this._patchProperty(id, restorePatch());
  },
  async archiveProperty(id) {
    return this._patchProperty(id, archivePatch());
  },
  // Fijar (o quitar) la propiedad entre las destacadas del inicio. Las fijadas salen primero, la más reciente arriba.
  async setPropertyFeatured(id, featured) {
    return this._patchProperty(id, { featured_at: featured ? new Date().toISOString() : null });
  },
  // «No avisar» esta baja de precio a quienes pidieron alerta: solo se les avisará si el precio baja más (migración 0144).
  // Sin el SQL el error se muestra: la baja ya está guardada, solo no se pudo silenciar.
  async mutePriceAlerts(id, price) {
    return this._patchProperty(id, { price_alert_muted_price: Number(price) });
  },
  async _patchProperty(id, patch) {
    const { data, error } = await supabase.from("properties").update(patch).eq("id", id).select().single();
    if (error) throw error;
    return data;
  },

  // 426: el cliente vendedor ligado a la propiedad (o null). Tabla aparte solo para el personal.
  async getPropertyOwner(propertyId) {
    const { data, error } = await supabase.from("property_owners").select("client_id, clients(id, name, phone, email)").eq("property_id", propertyId).maybeSingle();
    if (error) {
      if (isMissingTable(error)) return null; // aún sin el SQL
      throw error;
    }
    return data?.clients || null;
  },
  async getPropertyOwnerNames() {
    const { data, error } = await supabase.from("property_owners").select("property_id, clients(name)");
    if (error) {
      if (isMissingTable(error)) return {};
      throw error;
    }
    return Object.fromEntries((data || []).map((o) => [o.property_id, o.clients?.name]));
  },
  async setPropertyOwner(propertyId, clientId) {
    if (!clientId) {
      const { error } = await supabase.from("property_owners").delete().eq("property_id", propertyId);
      if (error && !isMissingTable(error)) throw error;
      return null;
    }
    const { error } = await supabase.from("property_owners").upsert({ property_id: propertyId, client_id: clientId, updated_at: new Date().toISOString() }, { onConflict: "property_id" });
    if (error) throw error;
    return clientId;
  },

  // 412: regla de archivo automático de vendidas (una fila; apagada por omisión) y cuántas archivaría hoy.
  async getArchiveRule() {
    const { data, error } = await supabase.from("property_archive_rule").select("enabled, days").eq("id", true).maybeSingle();
    if (error) {
      if (isMissingTable(error)) return null;
      throw error;
    }
    return data || null;
  },
  async saveArchiveRule({ enabled, days }) {
    const { error } = await supabase
      .from("property_archive_rule")
      .update({ enabled: Boolean(enabled), days: Number(days), updated_at: new Date().toISOString() })
      .eq("id", true);
    if (error) throw error;
  },
  // La corrida diaria la hace la base (pg_cron `archivar-vendidas`): aquí no hay nada que hacer.
  async archiveDueProperties() {
    return 0;
  },
  async countSoldToArchive(days) {
    const { data, error } = await supabase.rpc("ventas_por_archivar", { p_days: Number(days) });
    if (error) {
      if (isMissingTable(error) || error.code === "42883" || error.code === "PGRST202") return null;
      throw error;
    }
    return (data || []).length;
  },

  async getPropertyChanges(propertyId) {
    const { data, error } = await supabase
      .from("property_changes")
      .select("*")
      .eq("property_id", propertyId)
      .order("created_at", { ascending: false });
    if (error) throw error;
    return data || [];
  },
};
