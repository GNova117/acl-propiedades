// Manda notificaciones push del navegador/SO al equipo del panel admin. Se
// dispara por trigger de Postgres (after insert en contact_messages, ver
// schema.sql) con el mismo x-cron-secret que ya protege las demás funciones
// llamadas por evento/cron — no es para el público, nunca se llama desde el
// navegador directo.
//
// `section` (opcional en el body): si viene, solo se manda a quien tenga
// ese apartado (admin_access/admin_roles) — mismo criterio que
// has_admin_section() en SQL, repetido aquí en JS porque esta función usa
// la service role key y no una sesión con auth.email(). Sin `section`, se
// manda a todos los dispositivos registrados.
//
// Dos filtros más, para avisos que no son para todo el equipo:
//  - `advisorId`: solo a los logins vinculados a ese asesor
//    (admin_access.advisor_id). No depende del apartado: el aviso es sobre
//    sus propios prospectos.
//  - `office: true` (junto con `section`): solo a la oficina, o sea quien
//    tiene el apartado pero NO tiene asesor vinculado (el mismo criterio de
//    "ve todo" de my_advisor_id() is null en las políticas).
//
// Preferencias (464): quien silenció este tipo de aviso en «Mis avisos» no lo recibe. El tipo sale de `kind` o de la ruta del aviso
// (ver _shared/notificationPrefs.js); un aviso de tipo desconocido se manda a todos como siempre.
//
// Si un endpoint ya no es válido (404/410 — el navegador se desinstaló, se
// borraron los datos del sitio, etc.) se borra esa suscripción para no
// reintentar en vano en el siguiente aviso.

import webpush from "npm:web-push@3";
import { isCronAuthorized } from "../_shared/cronAuth.js";
import { isQuietHour, pushKindOf, QUIET_ID, withoutMuted, withoutQuiet } from "../_shared/notificationPrefs.js";

type PushSubscriptionRow = { id: string; email: string; endpoint: string; p256dh: string; auth: string };

Deno.serve(async (req) => {
  if (!(await isCronAuthorized(req, "enviar-push"))) {
    return new Response("unauthorized", { status: 401 });
  }

  const vapidPublicKey = Deno.env.get("VAPID_PUBLIC_KEY");
  const vapidPrivateKey = Deno.env.get("VAPID_PRIVATE_KEY");
  const vapidSubject = Deno.env.get("VAPID_SUBJECT");
  if (!vapidPublicKey || !vapidPrivateKey || !vapidSubject) {
    return new Response(JSON.stringify({ error: "VAPID_PUBLIC_KEY/VAPID_PRIVATE_KEY/VAPID_SUBJECT no configurados" }), { status: 500 });
  }
  webpush.setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey);

  const payload = await req.json().catch(() => ({}));
  const title = String(payload.title || "ACL Propiedades");
  const body = String(payload.body || "");
  const url = String(payload.url || "/admin");
  const section = payload.section ? String(payload.section) : null;
  const advisorId = payload.advisorId ? String(payload.advisorId) : null;
  const officeOnly = payload.office === true;
  if (officeOnly && !section) {
    return new Response(JSON.stringify({ error: "office requiere section" }), { status: 400 });
  }

  const { createClient } = await import("jsr:@supabase/supabase-js@2");
  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  let emails: string[] | null = null;
  if (advisorId) {
    const { data: access, error: accessError } = await supabase.from("admin_access").select("email").eq("advisor_id", advisorId);
    if (accessError) return new Response(JSON.stringify({ error: accessError.message }), { status: 500 });
    emails = [...new Set((access || []).map((a: { email: string }) => a.email))];
    if (emails.length === 0) return new Response(JSON.stringify({ sent: 0, note: "ese asesor no tiene login vinculado" }), { headers: { "Content-Type": "application/json" } });
  } else if (section) {
    const { data: roles, error: rolesError } = await supabase.from("admin_roles").select("id").contains("sections", [section]);
    if (rolesError) return new Response(JSON.stringify({ error: rolesError.message }), { status: 500 });
    const roleIds = (roles || []).map((r: { id: string }) => r.id);
    if (roleIds.length === 0) return new Response(JSON.stringify({ sent: 0, note: "ningún rol tiene ese apartado" }), { headers: { "Content-Type": "application/json" } });

    const { data: access, error: accessError } = await supabase.from("admin_access").select("email, advisor_id").in("role_id", roleIds);
    if (accessError) return new Response(JSON.stringify({ error: accessError.message }), { status: 500 });
    const visible = (access || []).filter((a: { advisor_id: string | null }) => !officeOnly || a.advisor_id == null);
    emails = [...new Set(visible.map((a: { email: string }) => a.email))];
    if (emails.length === 0) return new Response(JSON.stringify({ sent: 0, note: officeOnly ? "nadie de la oficina tiene ese apartado" : "nadie tiene ese apartado" }), { headers: { "Content-Type": "application/json" } });
  }

  let query = supabase.from("push_subscriptions").select("id, email, endpoint, p256dh, auth");
  if (emails) query = query.in("email", emails);
  const { data: subs, error: subsError } = await query;
  if (subsError) return new Response(JSON.stringify({ error: subsError.message }), { status: 500 });
  if (!subs || subs.length === 0) return new Response(JSON.stringify({ sent: 0, total: 0 }), { headers: { "Content-Type": "application/json" } });

  // Sin la migración 0151 la tabla no existe: el error se ignora y se manda a todos, como antes.
  const kind = pushKindOf(payload);
  let recipients = subs as PushSubscriptionRow[];
  if (kind) {
    const { data: prefs } = await supabase.from("notification_preferences").select("email, muted").contains("muted", [kind]);
    recipients = withoutMuted(recipients, prefs || [], kind);
    if (recipients.length === 0) return new Response(JSON.stringify({ sent: 0, total: subs.length, note: "todos silenciaron este aviso" }), { headers: { "Content-Type": "application/json" } });
  }

  // 1158: de noche no se le manda a quien pidió silencio (el aviso sigue visible en el panel).
  if (isQuietHour()) {
    const { data: quiet } = await supabase.from("notification_preferences").select("email, muted").contains("muted", [QUIET_ID]);
    recipients = withoutQuiet(recipients, quiet || []);
    if (recipients.length === 0) return new Response(JSON.stringify({ sent: 0, total: subs.length, note: "horario de silencio" }), { headers: { "Content-Type": "application/json" } });
  }

  const payloadJson = JSON.stringify({ title, body, url });
  let sent = 0;
  const errors: Record<string, string> = {};

  for (const sub of recipients) {
    try {
      await webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, payloadJson);
      sent++;
    } catch (err) {
      const statusCode = (err as { statusCode?: number })?.statusCode;
      if (statusCode === 404 || statusCode === 410) {
        await supabase.from("push_subscriptions").delete().eq("id", sub.id);
      }
      errors[sub.endpoint] = err instanceof Error ? err.message : String(err);
    }
  }

  return new Response(JSON.stringify({ sent, total: recipients.length, errors }), { headers: { "Content-Type": "application/json" } });
});
