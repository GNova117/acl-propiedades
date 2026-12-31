// Backend con Supabase: métodos de «content» (30). Se juntan en supabaseBackend.js; `this` es el objeto completo, así que
// un método puede llamar a los de otros módulos como siempre.
import { supabase } from "../../supabaseClient";
import { developmentSlug, resolveDevelopmentMedia, buildDevelopmentPayload, developmentLinks } from "../../developments";
import { fetchAll, isMissingColumn, isMissingTable, uploadFiles, discardUploads, loadBackendRules } from "./shared.js";
import { ABOUT_PHOTO_KEY, aboutPhotoUrl } from "../../aboutPage";
import { sortTestimonials, saveTestimonialWithFallback } from "../../testimonialMedia";
import { blogFields, blogSlug, isLive, resolvePublication, saveBlogWithFallback } from "../../blogPosts";

export const contentMethods = {
  // `activeOnly` y `limit` (593): el inicio pide solo los que va a pintar.
  async getTestimonials({ activeOnly = false, limit } = {}) {
    let query = supabase.from("testimonials").select("*").order("created_at", { ascending: false });
    if (activeOnly) query = query.eq("active", true);
    if (limit) query = query.limit(limit);
    const { data, error } = await query;
    if (error) throw error;
    return sortTestimonials(data);
  },

  async addTestimonial(data) {
    const { testimonialFields } = await loadBackendRules();
    const payload = testimonialFields(data);
    if (data.photoFile) [payload.photo_url] = await uploadFiles("testimonial-photos", [data.photoFile], []);
    const { data: inserted, error } = await saveTestimonialWithFallback(payload, (row) => supabase.from("testimonials").insert(row).select().single(), isMissingColumn);
    if (error) throw error;
    return inserted;
  },

  async updateTestimonial(id, data) {
    const { testimonialFields } = await loadBackendRules();
    const payload = testimonialFields(data);
    if (data.photoFile) [payload.photo_url] = await uploadFiles("testimonial-photos", [data.photoFile], []);
    else if (data.removePhoto) payload.photo_url = null;
    const { data: updated, error } = await saveTestimonialWithFallback(payload, (row) => supabase.from("testimonials").update(row).eq("id", id).select().single(), isMissingColumn);
    if (error) throw error;
    return updated;
  },

  async toggleTestimonialActive(id, active) {
    const { data, error } = await supabase.from("testimonials").update({ active }).eq("id", id).select().single();
    if (error) throw error;
    return data;
  },

  async deleteTestimonial(id) {
    const { error } = await supabase.from("testimonials").delete().eq("id", id);
    if (error) throw error;
  },

  async getInternalNotes(entityType, entityId) {
    const { data, error } = await supabase
      .from("internal_notes")
      .select("*")
      .eq("entity_type", entityType)
      .eq("entity_id", entityId)
      .order("created_at", { ascending: false });
    if (error) throw error;
    return data || [];
  },

  async addInternalNote({ entityType, entityId, body, mentions = [] }) {
    const { data: sessionData } = await supabase.auth.getSession();
    const payload = {
      entity_type: entityType,
      entity_id: entityId,
      body: body.trim(),
      mentions,
      author_email: sessionData?.session?.user?.email || null,
    };
    const { data: inserted, error } = await supabase.from("internal_notes").insert(payload).select().single();
    if (error) throw error;
    return inserted;
  },

  async deleteInternalNote(id) {
    const { error } = await supabase.from("internal_notes").delete().eq("id", id);
    if (error) throw error;
  },

  async getBlogPosts({ publishedOnly = false, limit } = {}) {
    let query = supabase.from("blog_posts").select("*");
    query = publishedOnly ? query.eq("published", true).order("published_at", { ascending: false }) : query.order("created_at", { ascending: false });
    // Se piden unos de más: el filtro de abajo puede descartar alguno programado si la base no tiene ese SQL.
    if (limit) query = query.limit(limit + 3);
    const { data, error } = await query;
    if (error) throw error;
    // La base ya oculta lo programado (política de lectura, migración 0137); el filtro cubre también una base sin ese SQL.
    const list = publishedOnly ? (data || []).filter((p) => isLive(p)) : data || [];
    return limit ? list.slice(0, limit) : list;
  },

  // 1173: anota que alguien leyó el artículo (sin el SQL 0177 no pasa nada).
  async recordBlogView(slug, visitorId) {
    await supabase.rpc("record_blog_view", { p_slug: slug, p_visitor_id: visitorId });
  },

  async getBlogViewCounts() {
    const { data, error } = await supabase.rpc("blog_view_counts");
    if (error) return [];
    return data || [];
  },

  async getBlogPostBySlug(slug) {
    const { data, error } = await supabase.from("blog_posts").select("*").eq("slug", slug).eq("published", true).maybeSingle();
    if (error) throw error;
    return data && isLive(data) ? data : null;
  },

  async addBlogPost(data) {
    const payload = {
      ...blogFields(data),
      slug: blogSlug(data.slug, data.title),
      ...resolvePublication({ published: data.published, publishAt: data.publishAt }),
    };
    if (data.coverFile) {
      const [url] = await uploadFiles("blog-images", [data.coverFile], []);
      payload.cover_image = url;
    }
    const insert = (row) => supabase.from("blog_posts").insert(row).select().single();
    let { data: inserted, error } = await saveBlogWithFallback(payload, insert, isMissingColumn);
    if (error?.code === "23505") {
      payload.slug = `${payload.slug}-${Math.random().toString(36).slice(2, 6)}`;
      ({ data: inserted, error } = await saveBlogWithFallback(payload, insert, isMissingColumn));
    }
    if (error) throw error;
    return inserted;
  },

  async updateBlogPost(id, data, existing) {
    const payload = {
      ...blogFields(data),
      updated_at: new Date().toISOString(),
    };
    // La dirección se puede editar; si ya es de otro artículo la base lo rechaza (23505).
    if (data.slug !== undefined) payload.slug = blogSlug(data.slug, data.title);
    const publication = resolvePublication({ published: data.published, publishAt: data.publishAt, currentPublishedAt: existing?.published_at });
    payload.published = publication.published;
    if (publication.published) payload.published_at = publication.published_at;
    if (data.coverFile) {
      const [url] = await uploadFiles("blog-images", [data.coverFile], []);
      payload.cover_image = url;
    } else if (data.removeCover) {
      payload.cover_image = null;
    }
    const { data: updated, error } = await saveBlogWithFallback(payload, (row) => supabase.from("blog_posts").update(row).eq("id", id).select().single(), isMissingColumn);
    if (error) throw error.code === "23505" ? new Error("blog:slug_taken") : error;
    return updated;
  },

  async deleteBlogPost(id) {
    const { error } = await supabase.from("blog_posts").delete().eq("id", id);
    if (error) throw error;
  },

  // Desarrollos (torres): ver developments.js. Modelos y departamentos van en
  // columnas jsonb de la fila; las fotos al bucket público property-images.
  async getDevelopments({ publishedOnly = false } = {}) {
    let query = supabase.from("developments").select("*").order("created_at", { ascending: false });
    if (publishedOnly) query = query.eq("published", true);
    const { data, error } = await query;
    // Antes de correr el bloque "Desarrollos" de schema.sql la tabla no existe:
    // el sitio público sigue funcionando, solo sin la sección.
    if (isMissingTable(error)) return [];
    if (error) throw error;
    return data || [];
  },

  async getDevelopmentBySlug(slug) {
    const { data, error } = await supabase.from("developments").select("*").eq("slug", slug).eq("published", true).maybeSingle();
    if (isMissingTable(error)) return null;
    if (error) throw error;
    return data || null;
  },

  async getDevelopmentById(id) {
    const { data, error } = await supabase.from("developments").select("*").eq("id", id).maybeSingle();
    if (error) throw error;
    return data || null;
  },

  async saveDevelopment(data, existing) {
    const uploaded = [];
    let payload;
    try {
      const media = await resolveDevelopmentMedia(data, (files) => uploadFiles("property-images", files, uploaded, "desarrollos/"));
      payload = buildDevelopmentPayload(data, media);
    } catch (err) {
      await discardUploads(uploaded);
      throw err;
    }
    payload.updated_at = new Date().toISOString();
    // Los enlaces solo viajan si hay alguno o si la tabla ya tiene las columnas (para poder borrarlos).
    const links = developmentLinks(data);
    const hasLinks = Object.values(links).some(Boolean);
    if (hasLinks || (existing && "video_url" in existing)) Object.assign(payload, links);
    const write = (row) =>
      existing
        ? supabase.from("developments").update(row).eq("id", existing.id).select().single()
        : supabase.from("developments").insert(row).select().single();
    if (!existing) payload.slug = developmentSlug(payload.name);
    let result = await write(payload);
    if (!existing && result.error?.code === "23505") {
      payload.slug = `${payload.slug}-${Math.random().toString(36).slice(2, 6)}`;
      result = await write(payload);
    }
    if (result.error && isMissingColumn(result.error) && /video_url|tour_url|brochure_url/.test(result.error.message || "")) {
      await discardUploads(uploaded);
      throw new Error("Para guardar el video, el recorrido y el folleto falta correr en Supabase la migración 0173. Deja esos tres campos vacíos para guardar lo demás.");
    }
    // Sin la migración 0159 la tabla aún no tiene `payment_plans`, `reservation_amount` ni `reservation_days`: si el
    // desarrollo trae formas de pago o apartado se avisa (guardarlo sin ellas las perdería); si no, se guarda sin esas columnas.
    if (result.error && isMissingColumn(result.error) && /payment_plans|reservation_(amount|days)/.test(result.error.message || "")) {
      if (payload.payment_plans?.length > 0 || payload.reservation_amount != null || payload.reservation_days != null) {
        await discardUploads(uploaded);
        throw new Error("Para guardar las formas de pago y el apartado falta correr en Supabase el bloque «Formas de pago y apartados de desarrollos» (migración 0159).");
      }
      const { payment_plans: _plans, reservation_amount: _amount, reservation_days: _days, ...withoutPayment } = payload;
      payload = withoutPayment;
      result = await write(payload);
    }
    // Sin la migración 0158 la tabla aún no tiene `kind`, `site_plan`, `maintenance_fee` ni `accepted_credits`. Una torre sin
    // cuota ni créditos se guarda igual (es lo que ya era); si el desarrollo usa algo nuevo (privada, plano, cuota o
    // créditos), guardarlo sin esas columnas lo perdería, así que se avisa en vez de guardarlo mal.
    if (result.error && isMissingColumn(result.error)) {
      const usesNewColumns = payload.kind === "privada" || payload.site_plan || payload.maintenance_fee != null || payload.accepted_credits?.length > 0;
      const usesPayment = payload.payment_plans?.length > 0 || payload.reservation_amount != null || payload.reservation_days != null;
      if (usesNewColumns || usesPayment) {
        await discardUploads(uploaded);
        throw new Error(
          "Para guardar privadas, plano de lotificación, cuota de mantenimiento, créditos aceptados o formas de pago falta correr en Supabase los bloques «Privadas residenciales en desarrollos» (migración 0158) y «Formas de pago y apartados de desarrollos» (migración 0159)."
        );
      }
      const {
        kind: _kind,
        site_plan: _sitePlan,
        maintenance_fee: _fee,
        accepted_credits: _credits,
        payment_plans: _plans,
        reservation_amount: _amount,
        reservation_days: _days,
        ...withoutNewColumns
      } = payload;
      result = await write(withoutNewColumns);
    }
    if (result.error) {
      await discardUploads(uploaded);
      throw result.error;
    }
    return result.data;
  },

  async deleteDevelopment(id) {
    const { error } = await supabase.from("developments").delete().eq("id", id);
    if (error) throw error;
  },

  async setDevelopmentUnitStatus(id, unitNumber, status) {
    const current = await this.getDevelopmentById(id);
    if (!current) throw new Error("Desarrollo no encontrado");
    const units = current.units.map((u) => (u.number === unitNumber ? { ...u, status } : u));
    const { data, error } = await supabase.from("developments").update({ units, updated_at: new Date().toISOString() }).eq("id", id).select().single();
    if (error) throw error;
    return data;
  },

  async getSiteUpdates() {
    const { data, error } = await supabase.from("site_updates").select("*").order("created_at", { ascending: false });
    if (error) throw error;
    return data || [];
  },

  async addSiteUpdate(data) {
    const { siteUpdateFields } = await loadBackendRules();
    const { data: sessionData } = await supabase.auth.getSession();
    const payload = {
      ...siteUpdateFields(data),
      created_by: sessionData?.session?.user?.email || null,
    };
    const { data: inserted, error } = await supabase.from("site_updates").insert(payload).select().single();
    if (error) throw error;
    return inserted;
  },

  async updateSiteUpdate(id, data) {
    const { siteUpdateFields } = await loadBackendRules();
    const payload = { ...siteUpdateFields(data), updated_at: new Date().toISOString() };
    const { data: updated, error } = await supabase.from("site_updates").update(payload).eq("id", id).select().single();
    if (error) throw error;
    return updated;
  },

  async deleteSiteUpdate(id) {
    const { error } = await supabase.from("site_updates").delete().eq("id", id);
    if (error) throw error;
  },

  // Envío puntual de un correo (botón "Enviar por correo" en Visitas/Gastos),
  // vía la Edge Function enviar-correo (Resend). `attachment` es opcional:
  // { filename, contentBase64 }.
  async sendEmail({ to, subject, html, attachment }) {
    const { data, error } = await supabase.functions.invoke("enviar-correo", { body: { to, subject, html, attachment } });
    if (error) throw error;
    return data;
  },

  async submitContactMessage(data) {
    const { error } = await supabase.from("contact_messages").insert(data);
    if (error) {
      // 54429: el servidor frenó el exceso de envíos desde esta conexión (ver «Freno de envíos públicos» en schema.sql).
      if (error.code === "54429") throw Object.assign(new Error(error.message), { code: "rate_limited" });
      throw error;
    }
    return true;
  },

  // 428: correos y teléfonos bloqueados. Un mensaje nuevo de uno de ellos entra como «spam» (lo decide la base, migración 0141).
  async getBlockedContacts() {
    const { data, error } = await supabase.from("blocked_contacts").select("*").order("created_at", { ascending: false });
    if (error) throw error;
    return data || [];
  },

  async blockContact({ kind, value, reason = null }) {
    const { data: sessionData } = await supabase.auth.getSession();
    const row = { kind, value, reason: reason || null, created_by: sessionData?.session?.user?.email || null };
    const { data, error } = await supabase.from("blocked_contacts").upsert(row, { onConflict: "kind,value", ignoreDuplicates: true }).select().maybeSingle();
    if (error) throw error;
    return data;
  },

  async unblockContact(id) {
    const { error } = await supabase.from("blocked_contacts").delete().eq("id", id);
    if (error) throw error;
  },

  // 473: textos editados de las plantillas de respuesta (los que no estén aquí siguen con el texto de siempre).
  async getMessageTemplates() {
    const { data, error } = await supabase.from("message_templates").select("*");
    if (error) throw error;
    return data || [];
  },

  async saveMessageTemplate(key, body) {
    const { data: sessionData } = await supabase.auth.getSession();
    const row = { key, body: String(body).trim(), updated_by: sessionData?.session?.user?.email || null, updated_at: new Date().toISOString() };
    const { data, error } = await supabase.from("message_templates").upsert(row, { onConflict: "key" }).select().single();
    if (error) throw error;
    return data;
  },

  async deleteMessageTemplate(key) {
    const { error } = await supabase.from("message_templates").delete().eq("key", key);
    if (error) throw error;
  },

  // 453: ajustes públicos del sitio (site_settings). Lectura abierta; sin la tabla (migración 0145) o sin red devuelve null y el
  // sitio se queda con sus valores de siempre. `strict` (lo usa el panel): si no se pudo leer, lanza en vez de devolver null, para
  // que guardar no pise lo que había con los valores de fábrica (1149).
  async getSiteSetting(key, { strict = false } = {}) {
    const { data, error } = await supabase.from("site_settings").select("value").eq("key", key).maybeSingle();
    if (error && strict && !isMissingTable(error)) throw error;
    if (error) return null;
    return data?.value ?? null;
  },

  async saveSiteSetting(key, value) {
    const { data: sessionData } = await supabase.auth.getSession();
    const updated_by = sessionData?.session?.user?.email || null;
    const { error } = await supabase.from("site_settings").upsert({ key, value, updated_at: new Date().toISOString(), updated_by }, { onConflict: "key" });
    if (error) throw error;
  },

  // La foto de «Nosotros» (0166): sube la nueva (o la quita, con null) y borra del almacén la que había. Devuelve su dirección.
  async saveAboutPhoto(file) {
    const previous = aboutPhotoUrl(await this.getSiteSetting(ABOUT_PHOTO_KEY));
    const uploaded = [];
    const [url = ""] = file ? await uploadFiles("site-photos", [file], uploaded) : [];
    try {
      await this.saveSiteSetting(ABOUT_PHOTO_KEY, url ? { url } : {});
    } catch (err) {
      await discardUploads(uploaded);
      throw err;
    }
    const oldPath = previous.split("/site-photos/")[1];
    if (oldPath) await discardUploads([{ bucket: "site-photos", path: decodeURIComponent(oldPath) }]);
    return url;
  },

  // 471: hasta cuándo leyó esta persona las Novedades (null si nunca).
  async getSiteUpdatesSeen() {
    const { data: sessionData } = await supabase.auth.getSession();
    const email = sessionData?.session?.user?.email;
    if (!email) return null;
    const { data, error } = await supabase.from("site_updates_seen").select("seen_at").eq("email", email).maybeSingle();
    if (error) throw error;
    return data?.seen_at ?? null;
  },

  async markSiteUpdatesSeen() {
    const { data: sessionData } = await supabase.auth.getSession();
    const email = sessionData?.session?.user?.email;
    if (!email) return null;
    const seen_at = new Date().toISOString();
    const { error } = await supabase.from("site_updates_seen").upsert({ email, seen_at }, { onConflict: "email" });
    if (error) throw error;
    return seen_at;
  },

  // Solo el número (sin bajar los mensajes): lo usa el contador del menú.
  async countNewContactMessages() {
    const count_ = () => supabase.from("contact_messages").select("id", { count: "exact", head: true }).eq("status", "nuevo");
    let { count, error } = await count_().is("deleted_at", null);
    if (error) ({ count, error } = await count_()); // base sin la columna (SQL 0168 sin correr)
    if (error) throw error;
    return count || 0;
  },

  // Tiempo real (Supabase Realtime): avisa de cada cambio en mensajes y prospectos mientras haya sesión. Devuelve cómo cerrarlo.
  subscribeToChanges(onEvent) {
    const channel = supabase.channel("admin-live");
    for (const table of ["contact_messages", "prospectos", "client_intake_links"]) {
      channel.on("postgres_changes", { event: "*", schema: "public", table }, (payload) => onEvent({ table, type: payload.eventType, record: payload.new || null }));
    }
    channel.subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  },

  async getContactMessages(filters = {}) {
    const all = (withTrashFilter) =>
      fetchAll(() => {
        let query = supabase.from("contact_messages").select("*").order("created_at", { ascending: false }).order("id");
        // 986: la papelera solo sale al pedirla.
        if (filters.trashed) query = query.not("deleted_at", "is", null);
        else if (withTrashFilter) query = query.is("deleted_at", null);
        return query;
      });
    try {
      return await all(true);
    } catch (err) {
      if (!isMissingColumn(err)) throw err;
      return filters.trashed ? [] : all(false); // base sin la columna (SQL 0168 sin correr)
    }
  },

  // 983: quién lo atendió, cuándo y qué se hizo (migración 0173; sin ella solo cambia el estado).
  async updateContactMessageStatus(id, status, note) {
    const save = (row) => supabase.from("contact_messages").update(row).eq("id", id).select().single();
    const { data: sessionData } = await supabase.auth.getSession();
    const handled = status === "atendido"
      ? { handled_by: sessionData?.session?.user?.email || null, handled_at: new Date().toISOString(), ...(note === undefined ? {} : { handled_note: note || null }) }
      : status === "nuevo" ? { handled_by: null, handled_at: null, handled_note: null } : {};
    let { data, error } = await save({ status, ...handled });
    if (error && isMissingColumn(error)) ({ data, error } = await save({ status }));
    if (error) throw error;
    return data;
  },

  async trashContactMessage(id) {
    const { error } = await supabase.from("contact_messages").update({ deleted_at: new Date().toISOString() }).eq("id", id).select("id").single();
    if (error) throw error;
  },

  async restoreContactMessage(id) {
    const { error } = await supabase.from("contact_messages").update({ deleted_at: null }).eq("id", id).select("id").single();
    if (error) throw error;
  },

  async deleteContactMessage(id) {
    const { error } = await supabase.from("contact_messages").delete().eq("id", id);
    if (error) throw error;
    return true;
  },
};
