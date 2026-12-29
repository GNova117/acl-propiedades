// Se ejecuta cada hora (vía pg_cron, migraciones 0057 y 0168) y, a partir de las 6:00 pm
// hora de México, le manda a cada cliente que tiene una cita MAÑANA (ver reminderWindow) un recordatorio por WhatsApp con la
// plantilla "recordatorio_cita_cliente" (hay que crearla y aprobarla en Meta
// Business Manager; el texto sugerido está en schema.sql). A diferencia de
// agenda-recordatorio-30min (que avisa al asesor), este va al cliente. También cubre a quien
// reservó una visita desde el sitio sin ser cliente registrado (usa el nombre y el teléfono que
// dejó al reservar), salvo que ya haya confirmado su asistencia desde su correo o desde
// /visita/<token>: a esa persona no hace falta insistirle.
//
// Igual que las otras funciones de Agenda, "reclama" la cita (marca
// client_reminder_sent_at) ANTES de mandar el mensaje: si algo falla a medio
// envío, el peor caso es un recordatorio que no salió, nunca uno duplicado.
// Corre con la service role key porque lee las citas de TODOS los asesores.
//
// La lógica de armar el mensaje está en funciones puras y exportadas para poder
// probarlas fuera de Deno; el servidor solo arranca dentro de Deno.

import { isCronAuthorized } from "../_shared/cronAuth.js";
import { withRunLog } from "../_shared/jobRun.js";

const GRAPH_VERSION = "v25.0";

type Named = { name: string; phone?: string | null } | null;

export type CitaRow = {
  id: string;
  titulo: string;
  fecha: string; // YYYY-MM-DD
  hora: string | null; // HH:MM:SS
  clients?: Named | Named[];
  advisors?: { name: string } | { name: string }[] | null;
  // Visitas reservadas desde el sitio (agenda_citas.source = 'sitio'): sin cliente ligado.
  contact_name?: string | null;
  contact_phone?: string | null;
};

export function tomorrowInMexico(now = new Date()): string {
  const today = now.toLocaleDateString("en-CA", { timeZone: "America/Mexico_City" });
  const d = new Date(`${today}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

// Teléfono a formato de WhatsApp Cloud API (52 + 10 dígitos). null si no se puede.
export function normalizePhone(raw: string | null | undefined): string | null {
  const digits = String(raw ?? "").replace(/\D/g, "");
  if (digits.length === 10) return `52${digits}`;
  if (digits.length === 12 && digits.startsWith("52")) return digits;
  if (digits.length === 13 && digits.startsWith("521")) return `52${digits.slice(3)}`;
  return null;
}

const dayOf = (iso: string, days: number) => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

// La función corre cada hora (migración 0168). Qué toca según la hora de México:
// · de 18:00 a 20:59, las citas de MAÑANA (también las que se crearon después de las 6);
// · de 8:00 a 11:59, las citas de HOY creadas desde las 6 de ayer hasta las 8 de hoy, que se quedaron sin recordatorio;
// · el resto del día no se manda nada (nadie quiere un WhatsApp de madrugada).
export function reminderWindow(now = new Date()) {
  const hour = Number(now.toLocaleTimeString("en-GB", { timeZone: "America/Mexico_City", hourCycle: "h23", hour: "2-digit" }).slice(0, 2));
  const today = now.toLocaleDateString("en-CA", { timeZone: "America/Mexico_City" });
  if (hour >= 18 && hour < 21) return { fecha: tomorrowInMexico(now), day: "mañana" as const };
  // México no cambia de horario: UTC-6 todo el año.
  if (hour >= 8 && hour < 12) {
    return { fecha: today, day: "hoy" as const, createdFrom: `${dayOf(today, -1)}T18:00:00-06:00`, createdTo: `${today}T08:00:00-06:00` };
  }
  return null;
}

// "mañana sábado 26 de septiembre a las 11:00" (o sin hora si la cita no la tiene).
export function formatWhen(fecha: string, hora: string | null, relative: "hoy" | "mañana" = "mañana"): string {
  const day = new Date(`${fecha}T12:00:00Z`).toLocaleDateString("es-MX", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
  if (!hora) return `${relative} ${day}`;
  // 1040: la hora como se dice aquí: «a las 4:00 p. m.».
  const [h, m] = hora.slice(0, 5).split(":").map(Number);
  const hour12 = h % 12 || 12;
  return `${relative} ${day} a ${hour12 === 1 ? "la" : "las"} ${hour12}:${String(m).padStart(2, "0")} ${h < 12 ? "a. m." : "p. m."}`;
}

const one = <T>(v: T | T[] | null | undefined): T | null => (Array.isArray(v) ? v[0] ?? null : v ?? null);

// Un envío por cita con cliente (o con datos de contacto de quien reservó) con teléfono válido.
export function buildReminders(citas: CitaRow[], relative: "hoy" | "mañana" = "mañana") {
  const reminders: { citaId: string; to: string; params: { nombre_cliente: string; titulo_cita: string; fecha_hora: string; nombre_asesor: string } }[] = [];
  const skipped: Record<string, string> = {};
  for (const cita of citas) {
    const linked = one(cita.clients);
    const client: { name: string; phone?: string | null } | null = linked ?? (cita.contact_name || cita.contact_phone ? { name: cita.contact_name ?? "", phone: cita.contact_phone } : null);
    if (!client) {
      skipped[cita.id] = "sin cliente asignado";
      continue;
    }
    const to = normalizePhone(client.phone);
    if (!to) {
      skipped[cita.id] = "cliente sin teléfono válido";
      continue;
    }
    reminders.push({
      citaId: cita.id,
      to,
      params: {
        nombre_cliente: client.name.trim().split(/\s+/)[0] || client.name || "cliente",
        titulo_cita: cita.titulo,
        fecha_hora: formatWhen(cita.fecha, cita.hora, relative),
        nombre_asesor: one(cita.advisors)?.name || "tu asesor de ACL Propiedades",
      },
    });
  }
  return { reminders, skipped };
}

export function buildPayload(reminder: ReturnType<typeof buildReminders>["reminders"][number]) {
  return {
    messaging_product: "whatsapp",
    to: reminder.to,
    type: "template",
    template: {
      name: "recordatorio_cita_cliente",
      language: { code: "es_MX" },
      components: [
        {
          type: "body",
          parameters: Object.entries(reminder.params).map(([parameter_name, text]) => ({ type: "text", parameter_name, text })),
        },
      ],
    },
  };
}

async function handler(req: Request): Promise<Response> {
  if (!(await isCronAuthorized(req, "agenda-recordatorio-cliente"))) {
    return new Response("unauthorized", { status: 401 });
  }

  const { createClient } = await import("jsr:@supabase/supabase-js@2");
  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const whatsappToken = Deno.env.get("WHATSAPP_TOKEN");
  const phoneNumberId = Deno.env.get("WHATSAPP_PHONE_NUMBER_ID");
  // Sin las credenciales de WhatsApp se responde «no configurado» (antes tronaba sin un mensaje claro).
  if (!whatsappToken || !phoneNumberId) {
    return new Response(JSON.stringify({ ok: false, error: "whatsapp_not_configured" }), { status: 200, headers: { "Content-Type": "application/json" } });
  }

  const due = reminderWindow();
  if (!due) {
    return new Response(JSON.stringify({ ok: true, skipped: "fuera de horario" }), { headers: { "Content-Type": "application/json" } });
  }
  const { fecha } = due;

  let query = supabase
    .from("agenda_citas")
    .select("id, titulo, fecha, hora, contact_name, contact_phone, clients(name, phone), advisors(name)")
    .eq("fecha", fecha)
    .neq("status", "cancelada") // citas canceladas por el cliente (ver book_visit / cancel_booking)
    .neq("status", "solicitada") // una solicitud sin asesor aún no está confirmada: no se le recuerda una visita que no existe
    .is("client_reminder_sent_at", null)
    .is("client_confirmed_at", null) // quien ya confirmó su asistencia no necesita el recordatorio
    // Con cliente ligado, o reservada desde el sitio (sin cliente, pero con el teléfono que dejó).
    .or("client_id.not.is.null,contact_phone.not.is.null");
  if (due.day === "hoy") query = query.gte("created_at", due.createdFrom).lt("created_at", due.createdTo);

  const { data: citas, error } = await query;

  if (error) {
    return new Response(JSON.stringify({ error: error.message }), { status: 500 });
  }

  const { reminders, skipped } = buildReminders((citas || []) as CitaRow[], due.day);
  const results: Record<string, string> = { ...skipped };

  for (const reminder of reminders) {
    // Reclama la cita antes de enviar: si otra corrida ya la marcó, se omite.
    const { data: claimed } = await supabase
      .from("agenda_citas")
      .update({ client_reminder_sent_at: new Date().toISOString() })
      .eq("id", reminder.citaId)
      .is("client_reminder_sent_at", null)
      .select()
      .maybeSingle();
    if (!claimed) {
      results[reminder.citaId] = "ya reclamada por otra corrida, se omite";
      continue;
    }

    try {
      const res = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${phoneNumberId}/messages`, {
        method: "POST",
        headers: { Authorization: `Bearer ${whatsappToken}`, "Content-Type": "application/json" },
        body: JSON.stringify(buildPayload(reminder)),
      });
      const body = await res.json();
      results[reminder.citaId] = res.ok ? "enviado" : `error WhatsApp: ${JSON.stringify(body)}`;
    } catch (err) {
      results[reminder.citaId] = `error de red: ${err instanceof Error ? err.message : String(err)}`;
    }
  }

  return new Response(JSON.stringify({ fecha, results }), { headers: { "Content-Type": "application/json" } });
}

// Solo dentro de Deno (en las pruebas se importan las funciones puras y no se arranca el servidor).
// deno-lint-ignore no-explicit-any
if (typeof (globalThis as any).Deno !== "undefined") {
  // deno-lint-ignore no-explicit-any
  (globalThis as any).Deno.serve(withRunLog("agenda-recordatorio-cliente", handler));
}
