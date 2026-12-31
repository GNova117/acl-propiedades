// Backend de modo demo (localStorage): métodos de «content» (30). Se juntan en localBackend.js; `this` es el objeto completo, así que
// un método puede llamar a los de otros módulos como siempre.
import { sortTestimonials } from "../../testimonialMedia";
import { DEMO_ADMIN } from "../../seedData";
import { messageToProspectFields } from "../../prospects";
import { planPromotion, untouchedProspectOf } from "../../messagePromotion";
import { compressImageFiles } from "../../imageCompression";
import { DEVELOPMENTS_SEED, developmentHoldsSeed } from "../../developmentsSeed";
import { developmentSlug, resolveDevelopmentMedia, buildDevelopmentPayload, developmentLinks } from "../../developments";
import { KEYS, BLOG_POSTS_SEED, readStore, writeStore, FILE_QUOTA_MESSAGE, writeStoreOrThrowFriendly, uid, fileToDataUrl, filesToDataUrls, getSession } from "./shared.js";
import { ABOUT_PHOTO_KEY } from "../../aboutPage";
import { testimonialFields, siteUpdateFields } from "../../backendRules";
import { isBlockedContact, blockTargets } from "../../contactBlocking";
import { blogFields, blogSlug, isLive, resolvePublication } from "../../blogPosts";

export const contentMethods = {
  async getTestimonials({ activeOnly = false, limit } = {}) {
    const testimonials = readStore(KEYS.testimonials, []);
    const list = sortTestimonials(testimonials.filter((t) => !activeOnly || t.active));
    return limit ? list.slice(0, limit) : list;
  },

  async addTestimonial(data) {
    const testimonials = readStore(KEYS.testimonials, []);
    const record = {
      id: uid("testimonial"),
      ...testimonialFields(data),
      photo_url: data.photoFile ? await fileToDataUrl(data.photoFile) : null,
      active: true,
      created_at: new Date().toISOString(),
    };
    testimonials.push(record);
    writeStore(KEYS.testimonials, testimonials);
    return record;
  },

  async updateTestimonial(id, data) {
    const testimonials = readStore(KEYS.testimonials, []);
    const idx = testimonials.findIndex((t) => t.id === id);
    if (idx === -1) throw new Error("Testimonio no encontrado");
    testimonials[idx] = {
      ...testimonials[idx],
      ...testimonialFields(data),
      photo_url: data.photoFile ? await fileToDataUrl(data.photoFile) : data.removePhoto ? null : testimonials[idx].photo_url ?? null,
    };
    writeStore(KEYS.testimonials, testimonials);
    return testimonials[idx];
  },

  async toggleTestimonialActive(id, active) {
    const testimonials = readStore(KEYS.testimonials, []);
    const idx = testimonials.findIndex((t) => t.id === id);
    if (idx === -1) throw new Error("Testimonio no encontrado");
    testimonials[idx] = { ...testimonials[idx], active };
    writeStore(KEYS.testimonials, testimonials);
    return testimonials[idx];
  },

  async deleteTestimonial(id) {
    const testimonials = readStore(KEYS.testimonials, []);
    writeStore(KEYS.testimonials, testimonials.filter((t) => t.id !== id));
  },

  async getInternalNotes(entityType, entityId) {
    const notes = readStore(KEYS.internalNotes, []);
    return notes
      .filter((n) => n.entity_type === entityType && n.entity_id === entityId)
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  },

  async addInternalNote({ entityType, entityId, body, mentions = [] }) {
    const notes = readStore(KEYS.internalNotes, []);
    const record = {
      id: uid("note"),
      entity_type: entityType,
      entity_id: entityId,
      body: body.trim(),
      mentions,
      author_email: getSession()?.user?.email || DEMO_ADMIN.email,
      created_at: new Date().toISOString(),
    };
    notes.push(record);
    writeStore(KEYS.internalNotes, notes);
    return record;
  },

  async deleteInternalNote(id) {
    const notes = readStore(KEYS.internalNotes, []);
    writeStore(KEYS.internalNotes, notes.filter((n) => n.id !== id));
  },

  async getBlogPosts({ publishedOnly = false, limit } = {}) {
    const posts = readStore(KEYS.blogPosts, BLOG_POSTS_SEED);
    // En el sitio solo se ve lo publicado cuya fecha ya llegó (418: publicación programada).
    const filtered = publishedOnly ? posts.filter((p) => isLive(p)) : posts;
    const sorted = filtered.slice().sort((a, b) => {
      const da = publishedOnly ? a.published_at : a.created_at;
      const db_ = publishedOnly ? b.published_at : b.created_at;
      return new Date(db_) - new Date(da);
    });
    return limit ? sorted.slice(0, limit) : sorted;
  },

  async recordBlogView() {},
  async getBlogViewCounts() {
    return []; // el modo demo no cuenta lecturas
  },

  async getBlogPostBySlug(slug) {
    const posts = readStore(KEYS.blogPosts, BLOG_POSTS_SEED);
    return posts.find((p) => p.slug === slug && isLive(p)) || null;
  },

  async addBlogPost(data) {
    const posts = readStore(KEYS.blogPosts, BLOG_POSTS_SEED);
    let slug = blogSlug(data.slug, data.title);
    if (posts.some((p) => p.slug === slug)) slug = `${slug}-${Math.random().toString(36).slice(2, 6)}`;
    const now = new Date().toISOString();
    const record = {
      id: uid("blog"),
      ...blogFields(data),
      slug,
      cover_image: data.coverFile ? await fileToDataUrl(data.coverFile) : null,
      ...resolvePublication({ published: data.published, publishAt: data.publishAt }),
      created_at: now,
      updated_at: now,
    };
    posts.push(record);
    writeStore(KEYS.blogPosts, posts);
    return record;
  },

  async updateBlogPost(id, data, existing) {
    const posts = readStore(KEYS.blogPosts, BLOG_POSTS_SEED);
    const idx = posts.findIndex((p) => p.id === id);
    if (idx === -1) throw new Error("Artículo no encontrado");
    const current = posts[idx];
    // La dirección se puede editar; no puede ser la de otro artículo.
    const slug = data.slug !== undefined ? blogSlug(data.slug, data.title) : current.slug;
    if (posts.some((p) => p.id !== id && p.slug === slug)) throw new Error("blog:slug_taken");
    posts[idx] = {
      ...current,
      ...blogFields(data),
      slug,
      ...resolvePublication({ published: data.published, publishAt: data.publishAt, currentPublishedAt: current.published_at ?? existing?.published_at }),
      cover_image: data.coverFile ? await fileToDataUrl(data.coverFile) : data.removeCover ? null : current.cover_image,
      updated_at: new Date().toISOString(),
    };
    writeStore(KEYS.blogPosts, posts);
    return posts[idx];
  },

  async deleteBlogPost(id) {
    const posts = readStore(KEYS.blogPosts, BLOG_POSTS_SEED);
    writeStore(KEYS.blogPosts, posts.filter((p) => p.id !== id));
  },

  // Desarrollos (torres): ver developments.js. En modo demo viven completos
  // (modelos y departamentos incluidos) en un solo registro de localStorage.
  async getDevelopments({ publishedOnly = false } = {}) {
    const developments = readStore(KEYS.developments, DEVELOPMENTS_SEED);
    const filtered = publishedOnly ? developments.filter((d) => d.published) : developments;
    return filtered.slice().sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  },

  async getDevelopmentBySlug(slug) {
    const developments = readStore(KEYS.developments, DEVELOPMENTS_SEED);
    return developments.find((d) => d.slug === slug && d.published) || null;
  },

  async getDevelopmentById(id) {
    const developments = readStore(KEYS.developments, DEVELOPMENTS_SEED);
    return developments.find((d) => d.id === id) || null;
  },

  async saveDevelopment(data, existing) {
    const developments = readStore(KEYS.developments, DEVELOPMENTS_SEED);
    const media = await resolveDevelopmentMedia(data, async (files) => filesToDataUrls(await compressImageFiles(files)));
    const payload = { ...buildDevelopmentPayload(data, media), ...developmentLinks(data) };
    const now = new Date().toISOString();
    if (existing) {
      const idx = developments.findIndex((d) => d.id === existing.id);
      if (idx === -1) throw new Error("Desarrollo no encontrado");
      developments[idx] = { ...developments[idx], ...payload, updated_at: now };
      writeStoreOrThrowFriendly(KEYS.developments, developments, FILE_QUOTA_MESSAGE);
      return developments[idx];
    }
    let slug = developmentSlug(payload.name);
    if (developments.some((d) => d.slug === slug)) slug = `${slug}-${Math.random().toString(36).slice(2, 6)}`;
    const record = { id: uid("dev"), slug, ...payload, created_at: now, updated_at: now };
    developments.push(record);
    writeStoreOrThrowFriendly(KEYS.developments, developments, FILE_QUOTA_MESSAGE);
    return record;
  },

  async deleteDevelopment(id) {
    const developments = readStore(KEYS.developments, DEVELOPMENTS_SEED);
    writeStore(KEYS.developments, developments.filter((d) => d.id !== id));
    // Con el desarrollo se van sus apartados (en Supabase, `on delete cascade`).
    writeStore(KEYS.developmentHolds, readStore(KEYS.developmentHolds, developmentHoldsSeed()).filter((h) => h.development_id !== id));
  },

  async setDevelopmentUnitStatus(id, unitNumber, status) {
    const developments = readStore(KEYS.developments, DEVELOPMENTS_SEED);
    const idx = developments.findIndex((d) => d.id === id);
    if (idx === -1) throw new Error("Desarrollo no encontrado");
    developments[idx] = {
      ...developments[idx],
      units: developments[idx].units.map((u) => (u.number === unitNumber ? { ...u, status } : u)),
      updated_at: new Date().toISOString(),
    };
    writeStore(KEYS.developments, developments);
    return developments[idx];
  },

  async getSiteUpdates() {
    const updates = readStore(KEYS.siteUpdates, []);
    return updates.slice().sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  },

  async addSiteUpdate(data) {
    const updates = readStore(KEYS.siteUpdates, []);
    const now = new Date().toISOString();
    const record = {
      id: uid("update"),
      ...siteUpdateFields(data),
      created_by: DEMO_ADMIN.email,
      created_at: now,
      updated_at: now,
    };
    updates.push(record);
    writeStore(KEYS.siteUpdates, updates);
    return record;
  },

  async updateSiteUpdate(id, data) {
    const updates = readStore(KEYS.siteUpdates, []);
    const idx = updates.findIndex((u) => u.id === id);
    if (idx === -1) throw new Error("Entrada no encontrada");
    updates[idx] = {
      ...updates[idx],
      ...siteUpdateFields(data),
      updated_at: new Date().toISOString(),
    };
    writeStore(KEYS.siteUpdates, updates);
    return updates[idx];
  },

  async deleteSiteUpdate(id) {
    const updates = readStore(KEYS.siteUpdates, []);
    writeStore(KEYS.siteUpdates, updates.filter((u) => u.id !== id));
  },

  // Modo demo no tiene backend de correo real (eso solo existe con Supabase
  // + la Edge Function enviar-correo) — simula el envío para que el botón se
  // pueda probar sin tronar.
  async sendEmail({ to }) {
    await new Promise((resolve) => setTimeout(resolve, 400));
    return { ok: true, demo: true, to };
  },

  async submitContactMessage(data) {
    const messages = readStore(KEYS.messages, []);
    // 428: un mensaje de un contacto bloqueado entra como spam y se cuenta el intento (igual que el trigger de la base).
    const blocked = readStore(KEYS.blockedContacts, []);
    const spam = isBlockedContact(data, blocked);
    if (spam) {
      const targets = blockTargets(data);
      writeStore(KEYS.blockedContacts, blocked.map((b) => (targets.some((t) => t.kind === b.kind && t.value === b.value) ? { ...b, hits: (b.hits || 0) + 1, last_hit_at: new Date().toISOString() } : b)));
    }
    const message = { id: uid("msg"), ...data, status: spam ? "spam" : "nuevo", created_at: new Date().toISOString() };
    messages.push(message);
    writeStore(KEYS.messages, messages);
    // Igual que el trigger de la base: lo que escriben en la tarjeta de un asesor le llega ya como prospecto suyo.
    if (!spam && message.channel === "asesor" && message.advisor_id) {
      await this.addProspect(messageToProspectFields(message, null));
    } else {
      await this._promoteMessage(message);
    }
    return true;
  },

  // El mensaje de un interesado se vuelve prospecto solo (o se suma al que ya tenía abierto), igual que el trigger de la migración 0179.
  async _promoteMessage(message) {
    if (message.prospecto_id) return;
    const [prospects, advisors, properties, timeOff] = await Promise.all([this.getProspects(), this.getAdvisors(), this.getProperties({}), this.getAllAdvisorTimeOff()]);
    const plan = planPromotion(message, { prospects, advisors, properties, timeOff, alerts: readStore(KEYS.alerts, []) });
    if (!plan) return;
    let prospectId;
    if (plan.create) {
      const { created_by, ...fields } = plan.create;
      prospectId = (await this.addProspect(fields)).id;
      // Directo, sin updateProspect: no cuenta como una edición (ver untouchedProspectOf).
      writeStore(KEYS.prospects, readStore(KEYS.prospects, []).map((p) => (p.id === prospectId ? { ...p, created_by, updated_at: p.created_at } : p)));
    } else {
      prospectId = plan.update.id;
      await this.updateProspect(prospectId, plan.update.fields);
    }
    writeStore(KEYS.messages, readStore(KEYS.messages, []).map((m) => (m.id === message.id ? { ...m, prospecto_id: prospectId } : m)));
  },

  async getBlockedContacts() {
    return readStore(KEYS.blockedContacts, []).slice().sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  },

  // Bloquea un correo o teléfono ya normalizado (ver lib/contactBlocking.js). Bloquear dos veces lo mismo no repite la fila.
  async blockContact({ kind, value, reason = null }) {
    const items = readStore(KEYS.blockedContacts, []);
    const existing = items.find((b) => b.kind === kind && b.value === value);
    if (existing) return existing;
    const record = { id: uid("blocked"), kind, value, reason: reason || null, hits: 0, last_hit_at: null, created_by: DEMO_ADMIN.email, created_at: new Date().toISOString() };
    writeStore(KEYS.blockedContacts, [record, ...items]);
    return record;
  },

  async unblockContact(id) {
    writeStore(KEYS.blockedContacts, readStore(KEYS.blockedContacts, []).filter((b) => b.id !== id));
  },

  // 473: textos editados de las plantillas de respuesta (los que no estén aquí siguen con el texto de siempre).
  async getMessageTemplates() {
    return readStore(KEYS.messageTemplates, []);
  },

  async saveMessageTemplate(key, body) {
    const items = readStore(KEYS.messageTemplates, []).filter((r) => r.key !== key);
    const record = { key, body: String(body).trim(), updated_by: DEMO_ADMIN.email, updated_at: new Date().toISOString() };
    writeStore(KEYS.messageTemplates, [...items, record]);
    return record;
  },

  async deleteMessageTemplate(key) {
    writeStore(KEYS.messageTemplates, readStore(KEYS.messageTemplates, []).filter((r) => r.key !== key));
  },

  // 453: ajustes públicos del sitio (en el modo demo, localStorage).
  async getSiteSetting(key) {
    return readStore(KEYS.siteSettings, {})[key] ?? null;
  },

  async saveSiteSetting(key, value) {
    writeStore(KEYS.siteSettings, { ...readStore(KEYS.siteSettings, {}), [key]: value });
  },

  async saveAboutPhoto(file) {
    const url = file ? await fileToDataUrl(file) : "";
    writeStoreOrThrowFriendly(KEYS.siteSettings, { ...readStore(KEYS.siteSettings, {}), [ABOUT_PHOTO_KEY]: url ? { url } : {} }, FILE_QUOTA_MESSAGE);
    return url;
  },

  // 471: hasta cuándo leyó esta persona las Novedades (null si nunca).
  async getSiteUpdatesSeen() {
    return readStore(KEYS.siteUpdatesSeen, null)?.seen_at ?? null;
  },

  async markSiteUpdatesSeen() {
    const seen_at = new Date().toISOString();
    writeStore(KEYS.siteUpdatesSeen, { seen_at });
    return seen_at;
  },

  async countNewContactMessages() {
    return readStore(KEYS.messages, []).filter((m) => !m.deleted_at && (m.status || "nuevo") === "nuevo").length;
  },

  // Tiempo real (demo): no hay servidor, pero lo que otra pestaña del mismo navegador guarda (evento «storage») o esta misma
  // pestaña (evento propio de writeStore) se reparte igual, para poder ver el comportamiento sin Supabase.
  subscribeToChanges(onEvent) {
    const tableOf = { [KEYS.messages]: "contact_messages", [KEYS.prospects]: "prospectos", [KEYS.clientIntakeLinks]: "client_intake_links" };
    const fromStorage = (e) => tableOf[e.key] && onEvent({ table: tableOf[e.key], type: "CHANGE", record: null });
    const fromSelf = (e) => tableOf[e.detail?.key] && onEvent({ table: tableOf[e.detail.key], type: "CHANGE", record: null });
    window.addEventListener("storage", fromStorage);
    window.addEventListener("acl-local-change", fromSelf);
    return () => {
      window.removeEventListener("storage", fromStorage);
      window.removeEventListener("acl-local-change", fromSelf);
    };
  },

  async getContactMessages(filters = {}) {
    const messages = readStore(KEYS.messages, []);
    return messages.filter((m) => Boolean(m.deleted_at) === Boolean(filters.trashed)).sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  },

  async updateContactMessageStatus(id, status, note) {
    const messages = readStore(KEYS.messages, []);
    const idx = messages.findIndex((m) => m.id === id);
    if (idx === -1) throw new Error("Mensaje no encontrado");
    const previous = messages[idx].status;
    const handled = status === "atendido"
      ? { handled_by: getSession()?.user?.email || DEMO_ADMIN.email, handled_at: new Date().toISOString(), ...(note === undefined ? {} : { handled_note: note || null }) }
      : status === "nuevo" ? { handled_by: null, handled_at: null, handled_note: null } : {};
    messages[idx] = { ...messages[idx], status, ...handled };
    writeStore(KEYS.messages, messages);
    // Marcarlo como spam quita el prospecto que creó (si nadie lo ha tocado); «No es spam» lo vuelve a crear.
    if (status === "spam" && previous !== "spam") {
      const untouched = untouchedProspectOf(messages[idx], {
        prospects: readStore(KEYS.prospects, []),
        messages,
        contacts: readStore(KEYS.prospectContacts, []),
        citas: readStore(KEYS.agendaCitas, []),
        selections: readStore(KEYS.selections, []),
      });
      if (untouched) {
        await this.deleteProspect(untouched.id);
        messages[idx] = { ...messages[idx], prospecto_id: null };
        writeStore(KEYS.messages, messages);
      }
    } else if (previous === "spam" && status !== "spam") {
      await this._promoteMessage(messages[idx]);
    }
    return messages[idx];
  },

  async trashContactMessage(id) {
    writeStore(KEYS.messages, readStore(KEYS.messages, []).map((m) => (m.id === id ? { ...m, deleted_at: new Date().toISOString() } : m)));
  },

  async restoreContactMessage(id) {
    writeStore(KEYS.messages, readStore(KEYS.messages, []).map((m) => (m.id === id ? { ...m, deleted_at: null } : m)));
  },

  async deleteContactMessage(id) {
    const messages = readStore(KEYS.messages, []);
    writeStore(KEYS.messages, messages.filter((m) => m.id !== id));
    return true;
  },
};
