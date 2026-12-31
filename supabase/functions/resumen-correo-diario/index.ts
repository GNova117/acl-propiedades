// Resumen diario por correo (auditoría 1159). La dispara pg_cron a las 8:00 a. m. de México (ver schema.sql) y le escribe a quien
// lo encendió en «Mis avisos»: cuántos mensajes, prospectos y registros entraron en las últimas 24 horas (según los apartados de su
// rol) y sus seguimientos y citas de hoy. Sin RESEND_API_KEY no hace nada y lo dice en la respuesta. Lógica en digest.js.

import { isCronAuthorized } from "../_shared/cronAuth.js";
import { withRunLog } from "../_shared/jobRun.js";
import { sendResendEmail } from "../_shared/resend.js";
import { countsFor, digestEmail, wantsDigest } from "./digest.js";

const OPEN_STAGES = ["nuevo", "contactado", "interesado", "negociacion"];

async function handler(req: Request): Promise<Response> {
  if (!(await isCronAuthorized(req, "resumen-correo-diario"))) return new Response("unauthorized", { status: 401 });
  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
  const apiKey = Deno.env.get("RESEND_API_KEY");
  if (!apiKey) return json(200, { ok: false, skipped: "falta RESEND_API_KEY" });

  const { createClient } = await import("jsr:@supabase/supabase-js@2");
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  const { data: prefs, error } = await db.from("notification_preferences").select("email, muted").contains("muted", ["email_digest"]);
  if (error) return json(500, { error: error.message });
  const emails = wantsDigest(prefs || []);
  if (emails.length === 0) return json(200, { results: {} });

  const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Mexico_City" });
  const [access, messages, prospects, intakes, followUps, appointments] = await Promise.all([
    db.from("admin_access").select("email, advisor_id, admin_roles(sections)"),
    db.from("contact_messages").select("id").gte("created_at", since).is("deleted_at", null),
    db.from("prospectos").select("id").gte("created_at", since),
    db.from("client_intake_links").select("id").gte("submitted_at", since),
    db.from("prospectos").select("advisor_id").in("stage", OPEN_STAGES).lte("next_followup_at", today),
    db.from("agenda_citas").select("advisor_id").eq("fecha", today).neq("status", "cancelada"),
  ]);
  const failed = [access, messages, prospects, intakes, followUps, appointments].find((r) => r.error);
  if (failed) return json(500, { error: failed.error!.message });
  const rows = { messages: messages.data || [], prospects: prospects.data || [], intakes: intakes.data || [], followUps: followUps.data || [], appointments: appointments.data || [] };

  const results: Record<string, string> = {};
  let n = 0;
  for (const person of access.data || []) {
    const email = String(person.email || "").toLowerCase();
    if (!emails.includes(email)) continue;
    // La clave de los resultados no lleva el correo: la respuesta puede quedar en registros.
    const key = `persona_${++n}`;
    const role = Array.isArray(person.admin_roles) ? person.admin_roles[0] : person.admin_roles;
    const counts = countsFor({ sections: role?.sections || [], advisorId: person.advisor_id }, rows);
    if (counts.length === 0) {
      results[key] = "sin novedades";
      continue;
    }
    try {
      await sendResendEmail({ apiKey, from: Deno.env.get("RESEND_FROM"), to: email, ...digestEmail(counts, Deno.env.get("SITE_URL") || "https://www.acl-propiedades.com") });
      results[key] = "enviado";
    } catch (err) {
      results[key] = `error: ${err instanceof Error ? err.message : String(err)}`;
    }
  }
  return json(200, { results });
}

// deno-lint-ignore no-explicit-any
if (typeof (globalThis as any).Deno !== "undefined") {
  // deno-lint-ignore no-explicit-any
  (globalThis as any).Deno.serve(withRunLog("resumen-correo-diario", handler));
}
