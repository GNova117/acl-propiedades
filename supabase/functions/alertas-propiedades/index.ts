// Se ejecuta cada hora (vía pg_cron, ver el bloque "Alertas de propiedades por
// WhatsApp" en schema.sql) y manda los avisos que las personas pidieron en el
// sitio: (a) hay una propiedad nueva que coincide con su búsqueda guardada y
// (b) bajó de precio una propiedad que les interesó. Usa la plantilla de WhatsApp
// "alerta_propiedad" (hay que crearla y aprobarla en Meta Business Manager; el
// texto sugerido está en schema.sql). Solo manda entre 8 am y 8 pm hora de
// México. Corre con la service role key: lee las alertas y las propiedades de
// todos.
//
// La lógica de qué avisar está en funciones puras y exportadas para poder probarlas
// fuera de Deno; el servidor solo arranca dentro de Deno. La coincidencia de
// criterios está duplicada en src/lib/alertMatch.js (el sitio la usa para decir
// "hoy hay N propiedades que coinciden"); las pruebas comparan ambas.

import { escapeHtml, renderEmail } from "../_shared/emailLayout.js";
import { isCronAuthorized } from "../_shared/cronAuth.js";
import { fetchAllRows } from "../_shared/fetchAll.js";
import { DEFAULT_SITE_URL } from "../_shared/visitEmail.js";
import { withRunLog } from "../_shared/jobRun.js";

const GRAPH_VERSION = "v25.0";
const MAX_ITEMS_IN_MESSAGE = 3;
// Tope de avisos que se mandan por corrida (no de alertas que se revisan: con más de 200 alertas activas, las últimas nunca
// recibían nada). Lo que no alcance sale en la siguiente hora.
export const MAX_NOTIFICATIONS_PER_RUN = 200;

export type Alert = {
  id: string;
  kind: "search" | "price" | "available";
  name: string;
  phone: string | null;
  email: string | null;
  contact_method: "whatsapp" | "email";
  criteria: Record<string, unknown> | null;
  property_id: string | null;
  price_at_subscribe: number | null;
  active: boolean;
  unsubscribe_token: string;
  paused_until?: string | null;
  created_at: string;
};

export type Property = {
  id: string;
  title: string;
  zone?: string | null;
  type?: string | null;
  operation_type?: string | null;
  tipo_nave?: string | null;
  price: number;
  price_alert_muted_price?: number | null; // «no avisar» esta baja: solo se avisa si baja de aquí
  area_m2?: number | null;
  bedrooms?: number | null;
  bathrooms?: number | null;
  parking?: number | null;
  amenities?: string[] | null;
  active?: boolean | null;
  status?: string | null;
  created_at: string;
  previous_price?: number | null;
  price_changed_at?: string | null;
};

export type Delivery = { alert_id: string; property_id: string; kind: string; price: number | null };

// «compra» era el nombre de la venta (auditoría 481): las alertas guardadas antes del cambio todavía pueden traerlo.
const normalizeOperation = (v: unknown): unknown => (v === "compra" ? "venta" : v);

const num = (v: unknown): number | null => {
  if (v === "" || v == null) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

export const isAvailable = (p: Property): boolean => p.active !== false && (p.status ?? "disponible") === "disponible";

// La zona como en el listado (622): lo escrito a mano («senderos», «Torreón») vale por parte del nombre y sin acentos; una colonia
// de la lista («Torreón - Las Villas») se compara completa.
const foldZone = (value: unknown) => String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
export function zoneMatches(want: unknown, have: unknown): boolean {
  const w = foldZone(want);
  if (!w) return true;
  const h = foldZone(have);
  return w.includes(" - ") ? h === w : h.includes(w);
}

// ¿La propiedad cumple los filtros de la búsqueda guardada? Criterios vacíos = todo.
export function matchesCriteria(p: Property, raw: Record<string, unknown> | null): boolean {
  const c = raw || {};
  const eq = (want: unknown, have: unknown) => !want || String(want) === String(have ?? "");
  if (!eq(c.type, p.type) || !eq(normalizeOperation(c.operation_type), normalizeOperation(p.operation_type)) || !eq(c.tipo_nave, p.tipo_nave) || !zoneMatches(c.zone, p.zone)) return false;
  const price = Number(p.price) || 0;
  const minPrice = num(c.min_price);
  const maxPrice = num(c.max_price);
  if (minPrice != null && price < minPrice) return false;
  if (maxPrice != null && price > maxPrice) return false;
  const area = Number(p.area_m2) || 0;
  const minArea = num(c.min_area);
  const maxArea = num(c.max_area);
  if (minArea != null && area < minArea) return false;
  if (maxArea != null && area > maxArea) return false;
  const atLeast = (want: unknown, have: unknown) => {
    const w = num(want);
    return w == null || (Number(have) || 0) >= w;
  };
  if (!atLeast(c.min_bedrooms, p.bedrooms) || !atLeast(c.min_bathrooms, p.bathrooms) || !atLeast(c.min_parking, p.parking)) return false;
  const wanted = Array.isArray(c.amenities) ? (c.amenities as string[]) : [];
  if (wanted.length > 0) {
    const have = new Set(p.amenities || []);
    if (!wanted.every((a) => have.has(a))) return false;
  }
  return true;
}

// Hora en México (0-23) y horario en que se puede avisar (8 am a 8 pm).
export function mexicoHour(now = new Date()): number {
  return Number(new Intl.DateTimeFormat("en-US", { hour: "2-digit", hour12: false, timeZone: "America/Mexico_City" }).format(now)) % 24;
}
export const isQuietHour = (now = new Date()): boolean => {
  const h = mexicoHour(now);
  return h < 8 || h >= 20;
};

const money = (v: number) => new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN", maximumFractionDigits: 0 }).format(v);
// 821: en una renta la cifra sola parece precio de venta.
const priceText = (p: Property, value: number = Number(p.price)) => `${money(value)}${normalizeOperation(p.operation_type) === "renta" ? " al mes" : ""}`;
const oneLine = (s: string) => s.replace(/\s+/g, " ").trim();

// 816: los filtros de la búsqueda en la dirección del listado (mismos nombres que usa /propiedades).
const LIST_PARAMS: Record<string, string> = {
  type: "tipo", operation_type: "operacion", tipo_nave: "navetipo", zone: "zona", min_price: "min", max_price: "max", min_area: "minm2",
  max_area: "maxm2", min_bedrooms: "recamaras", min_bathrooms: "banos", min_parking: "estacionamiento",
};
export function searchPath(criteria: Record<string, unknown> | null): string {
  const c = criteria || {};
  const params = new URLSearchParams();
  for (const [key, name] of Object.entries(LIST_PARAMS)) {
    const value = key === "operation_type" ? normalizeOperation(c[key]) : c[key];
    if (value !== undefined && value !== null && value !== "") params.set(name, String(value));
  }
  if (Array.isArray(c.amenities) && c.amenities.length) params.set("amenidades", c.amenities.join(","));
  const search = params.toString();
  return search ? `/propiedades?${search}` : "/propiedades";
}

// 820: una casa que ya estaba y, al bajar de precio después de la suscripción, ENTRA en el presupuesto.
const droppedIntoBudget = (p: Property, criteria: Record<string, unknown> | null, since: number): boolean => {
  const max = num(criteria?.max_price);
  return max != null && p.previous_price != null && Number(p.previous_price) > max && Date.parse(p.price_changed_at || "") >= since;
};

export type Notification = {
  alert: Alert;
  kind: "search" | "price" | "available";
  propertyIds: string[]; // todo lo que se marca como avisado
  prices: Record<string, number>; // precio avisado por propiedad (para 'price')
  aviso: string;
  link: string;
};

// Qué avisar ahora. Sin efectos: recibe alertas, propiedades y lo ya enviado.
export function planNotifications({
  alerts,
  properties,
  deliveries,
  siteUrl = DEFAULT_SITE_URL,
}: {
  alerts: Alert[];
  properties: Property[];
  deliveries: Delivery[];
  siteUrl?: string;
}): Notification[] {
  const byId = new Map(properties.map((p) => [p.id, p]));
  const sent = new Map<string, Delivery[]>();
  for (const d of deliveries) {
    const key = `${d.alert_id}|${d.property_id}|${d.kind}`;
    sent.set(key, [...(sent.get(key) || []), d]);
  }
  const out: Notification[] = [];

  for (const alert of alerts.filter((a) => a.active && !(a.paused_until && Date.parse(a.paused_until) > Date.now()))) {
    if (out.length >= MAX_NOTIFICATIONS_PER_RUN) break;
    if (alert.kind === "price") {
      const p = alert.property_id ? byId.get(alert.property_id) : undefined;
      if (!p || !isAvailable(p)) continue;
      const previous = (sent.get(`${alert.id}|${p.id}|price`) || []).map((d) => Number(d.price)).filter((n) => Number.isFinite(n));
      const baseline = Math.min(Number(alert.price_at_subscribe ?? Infinity), ...previous);
      const price = Number(p.price);
      if (!(price < baseline)) continue;
      // El asesor marcó «no avisar» al bajar el precio: solo se avisa una baja posterior a esa.
      if (p.price_alert_muted_price != null && price >= Number(p.price_alert_muted_price)) continue;
      out.push({
        alert,
        kind: "price",
        propertyIds: [p.id],
        prices: { [p.id]: price },
        aviso: oneLine(`la propiedad ${p.title} bajó de precio: ahora ${priceText(p, price)} (antes ${priceText(p, baseline)}).`),
        link: `${siteUrl}/propiedades/${p.id}`,
      });
      continue;
    }

    // «Avísame si se libera» (387): la propiedad que estaba apartada vuelve a estar disponible (la lista solo trae disponibles). Un
    // solo aviso por alerta.
    if (alert.kind === "available") {
      const p = alert.property_id ? byId.get(alert.property_id) : undefined;
      if (!p || !isAvailable(p) || sent.has(`${alert.id}|${p.id}|available`)) continue;
      out.push({
        alert,
        kind: "available",
        propertyIds: [p.id],
        prices: {},
        aviso: oneLine(`la propiedad ${p.title} ya está disponible otra vez (${priceText(p)}).`),
        link: `${siteUrl}/propiedades/${p.id}`,
      });
      continue;
    }

    // Búsqueda guardada: propiedades disponibles publicadas DESPUÉS de suscribirse,
    // que coinciden y de las que aún no se le avisó.
    const since = Date.parse(alert.created_at);
    const matches = properties
      .filter((p) => isAvailable(p) && (Date.parse(p.created_at) >= since || droppedIntoBudget(p, alert.criteria, since)) && matchesCriteria(p, alert.criteria) && !sent.has(`${alert.id}|${p.id}|search`))
      .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
    if (matches.length === 0) continue;
    const shown = matches.slice(0, MAX_ITEMS_IN_MESSAGE).map((p) => oneLine(`${p.title}${p.zone ? ` (${p.zone})` : ""} — ${priceText(p)}`));
    const extra = matches.length - shown.length;
    const list = extra > 0 ? `${shown.join(" · ")} · y ${extra} más` : shown.join(" · ");
    out.push({
      alert,
      kind: "search",
      propertyIds: matches.map((p) => p.id),
      prices: {},
      aviso: matches.length === 1 ? `hay una propiedad nueva que coincide con tu búsqueda: ${list}.` : `hay ${matches.length} propiedades nuevas que coinciden con tu búsqueda: ${list}.`,
      link: matches.length === 1 ? `${siteUrl}/propiedades/${matches[0].id}` : `${siteUrl}${searchPath(alert.criteria)}`,
    });
  }
  return out;
}

export function buildPayload(n: Notification, siteUrl = DEFAULT_SITE_URL) {
  const first = n.alert.name.trim().split(/\s+/)[0] || n.alert.name;
  return {
    messaging_product: "whatsapp",
    to: n.alert.phone,
    type: "template",
    template: {
      name: "alerta_propiedad",
      language: { code: "es_MX" },
      components: [
        {
          type: "body",
          parameters: [
            { type: "text", parameter_name: "nombre", text: first },
            { type: "text", parameter_name: "aviso", text: n.aviso },
            { type: "text", parameter_name: "enlace", text: n.link },
            { type: "text", parameter_name: "enlace_baja", text: `${siteUrl}/alertas/baja/${n.alert.unsubscribe_token}` },
          ],
        },
      ],
    },
  };
}

// A diferencia de WhatsApp (plantilla fija, aprobada por Meta de antemano),
// un correo no necesita aprobación — el texto va directo aquí.
export function buildEmailContent(n: Notification, siteUrl = DEFAULT_SITE_URL): { subject: string; html: string } {
  const first = n.alert.name.trim().split(/\s+/)[0] || n.alert.name;
  const unsubUrl = `${siteUrl}/alertas/baja/${n.alert.unsubscribe_token}`;
  const subject =
    n.kind === "price" ? "Bajó de precio una propiedad que te interesó" : n.kind === "available" ? "Se liberó una propiedad que te interesó" : "Hay novedades en tu búsqueda de propiedades";
  const html = renderEmail({
    preheader: subject,
    heading: subject,
    greeting: `Hola ${first},`,
    // El aviso lleva el título de la propiedad (texto capturado en el panel): se escapa antes de ir en el HTML.
    lines: [`Te escribimos de ACL Propiedades porque ${escapeHtml(n.aviso)}`],
    buttons: [{ href: n.link, label: "Ver en el sitio", primary: true }],
    footerHtml: `Si ya no quieres recibir estos avisos, <a href="${escapeHtml(unsubUrl)}" style="color:#1565c0">date de baja aquí</a>.`,
  });
  return { subject, html };
}

async function sendEmail(to: string, subject: string, html: string) {
  const apiKey = Deno.env.get("RESEND_API_KEY")!;
  const from = Deno.env.get("RESEND_FROM") || "ACL Propiedades <avisos@aclpropiedades.com>";
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to, subject, html }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Resend: ${JSON.stringify(body)}`);
  return body;
}

async function handler(req: Request): Promise<Response> {
  if (!(await isCronAuthorized(req, "alertas-propiedades"))) {
    return new Response("unauthorized", { status: 401 });
  }
  if (isQuietHour()) {
    return new Response(JSON.stringify({ skipped: "fuera de horario (8 am a 8 pm, hora de México)" }), { headers: { "Content-Type": "application/json" } });
  }

  const { createClient } = await import("jsr:@supabase/supabase-js@2");
  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const whatsappToken = Deno.env.get("WHATSAPP_TOKEN")!;
  const phoneNumberId = Deno.env.get("WHATSAPP_PHONE_NUMBER_ID")!;
  const siteUrl = Deno.env.get("SITE_URL") || DEFAULT_SITE_URL;

  // Las tres listas completas, por páginas. Si alguna falla no se manda nada en esta corrida: sin la lista de lo ya enviado
  // (o con solo las primeras 1000 filas) se repetirían avisos que la persona ya recibió.
  let alerts: Alert[];
  let properties: Property[];
  let deliveries: Delivery[];
  try {
    alerts = await fetchAllRows(() => supabase.from("property_alerts").select("*").eq("active", true).order("created_at").order("id"));
    if (alerts.length > 0) {
      [properties, deliveries] = await Promise.all([
        fetchAllRows(() => supabase.from("properties").select("*").eq("active", true).eq("status", "disponible").order("id")),
        fetchAllRows(() => supabase.from("property_alert_deliveries").select("alert_id, property_id, kind, price").order("id")),
      ]);
    } else {
      properties = [];
      deliveries = [];
    }
  } catch (err) {
    return new Response(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }), { status: 500, headers: { "Content-Type": "application/json" } });
  }
  if (alerts.length === 0) return new Response(JSON.stringify({ results: {} }), { headers: { "Content-Type": "application/json" } });

  const plan = planNotifications({ alerts, properties, deliveries, siteUrl });
  const results: Record<string, string> = {};

  for (const n of plan) {
    // Reclama: registra el aviso ANTES de enviar. Si el envío falla, se borra para
    // reintentar en la siguiente hora; si la función se cae a medio camino, el peor
    // caso es un aviso que no salió, nunca uno duplicado.
    const rows = n.propertyIds.map((property_id) => ({ alert_id: n.alert.id, property_id, kind: n.kind, price: n.prices[property_id] ?? null }));
    const { error: claimError } = await supabase.from("property_alert_deliveries").insert(rows);
    if (claimError) {
      results[n.alert.id] = `no se pudo reclamar: ${claimError.message}`;
      continue;
    }
    try {
      if (n.alert.contact_method === "email") {
        const { subject, html } = buildEmailContent(n, siteUrl);
        await sendEmail(n.alert.email!, subject, html);
      } else {
        const res = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${phoneNumberId}/messages`, {
          method: "POST",
          headers: { Authorization: `Bearer ${whatsappToken}`, "Content-Type": "application/json" },
          body: JSON.stringify(buildPayload(n, siteUrl)),
        });
        const body = await res.json();
        if (!res.ok) throw new Error(`WhatsApp: ${JSON.stringify(body)}`);
      }
      await supabase.from("property_alerts").update({ last_notified_at: new Date().toISOString() }).eq("id", n.alert.id);
      // Aparte: sin la migración 0174 estas columnas no existen y el aviso de arriba no debe perderse.
      await supabase.from("property_alerts").update({ last_send_at: new Date().toISOString(), last_send_error: null }).eq("id", n.alert.id);
      results[n.alert.id] = "enviado";
    } catch (err) {
      await supabase.from("property_alert_deliveries").delete().eq("alert_id", n.alert.id).in("property_id", n.propertyIds).eq("kind", n.kind);
      const message = err instanceof Error ? err.message : String(err);
      await supabase.from("property_alerts").update({ last_send_at: new Date().toISOString(), last_send_error: message.slice(0, 300) }).eq("id", n.alert.id);
      results[n.alert.id] = `error: ${message}`;
    }
  }

  return new Response(JSON.stringify({ avisos: plan.length, results }), { headers: { "Content-Type": "application/json" } });
}

// Solo dentro de Deno (en las pruebas se importan las funciones puras y no se arranca el servidor).
// deno-lint-ignore no-explicit-any
if (typeof (globalThis as any).Deno !== "undefined") {
  // deno-lint-ignore no-explicit-any
  (globalThis as any).Deno.serve(withRunLog("alertas-propiedades", handler));
}
