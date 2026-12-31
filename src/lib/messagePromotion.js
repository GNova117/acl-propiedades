// Cada mensaje del sitio se vuelve prospecto solo. En Supabase lo hace un trigger (promote_contact_message, migración 0175); aquí están
// las mismas reglas para el modo demo, y la lista de canales que usan los dos.
import { absentAdvisorIds, todayISO } from "./absences";
import { planAssignments } from "./assignAdvisor";
import { isSpam, normalizeEmail, normalizePhone } from "./contactBlocking";
import { isOpenStage, messageToProspectFields } from "./prospects";

// Los que son de un interesado. Las visitas y la tarjeta del asesor ya crean su prospecto; un canal nuevo no entra hasta agregarse aquí
// y en message_becomes_prospect().
export const PROSPECT_CHANNELS = ["formulario", "solicitud", "whatsapp", "simulador", "estimacion", "comparador", "guia", "alerta"];

export const becomesProspect = (message) =>
  !isSpam(message) && PROSPECT_CHANNELS.includes(message.channel || "formulario") && Boolean(normalizePhone(message.phone) || normalizeEmail(message.email));

// El prospecto abierto más reciente con ese teléfono (últimos 10 dígitos) o correo.
export function findOpenProspect(message, prospects) {
  const phone = normalizePhone(message.phone);
  const email = normalizeEmail(message.email);
  return (
    (prospects || [])
      .filter((p) => isOpenStage(p.stage) && ((phone && normalizePhone(p.phone) === phone) || (email && normalizeEmail(p.email) === email)))
      .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))[0] || null
  );
}

/**
 * Qué hacer con un mensaje: { create: campos } | { update: { id, fields } } | null (no aplica).
 * `alerts`: las alertas guardadas, para copiar «qué busca» de quien pidió avisos.
 */
export function planPromotion(message, { prospects = [], advisors = [], properties = [], timeOff = [], alerts = [], now = new Date() } = {}) {
  if (!becomesProspect(message)) return null;
  const today = todayISO(now);
  const pick = (propertyId) => {
    const draft = { id: "nuevo", stage: "nuevo", advisor_id: null, property_id: propertyId || null, created_at: now.toISOString() };
    const plan = planAssignments([...prospects.filter((p) => p.advisor_id), draft], { advisors, properties, absentIds: absentAdvisorIds(timeOff, today), now });
    return plan.find((entry) => entry.prospect.id === draft.id)?.advisor.id || null;
  };

  const existing = findOpenProspect(message, prospects);
  if (existing) {
    const owner = advisors.find((a) => a.id === existing.advisor_id);
    const line = `Volvió a escribir el ${today.split("-").reverse().join("/")}: ${String(message.message || "").slice(0, 1000)}`;
    return {
      update: {
        id: existing.id,
        fields: {
          advisor_id: owner && owner.active !== false ? owner.id : pick(existing.property_id || message.property_id) || existing.advisor_id || null,
          phone: existing.phone || message.phone || null,
          email: existing.email || message.email || null,
          property_id: existing.property_id || message.property_id || null,
          next_followup_at: existing.next_followup_at && existing.next_followup_at < today ? existing.next_followup_at : today,
          notes: [existing.notes, line].filter(Boolean).join("\n"),
        },
      },
    };
  }

  const criteria =
    message.channel === "alerta"
      ? alerts
          .filter((a) => a.kind === "search" && a.active && Object.keys(a.criteria || {}).length > 0 && findOpenProspect(message, [{ ...a, stage: "nuevo" }]))
          .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))[0]?.criteria
      : null;
  return { create: { ...messageToProspectFields(message, null), advisor_id: pick(message.property_id), ...(criteria ? { search_criteria: criteria } : {}), created_by: "sitio" } };
}

// Al marcar un mensaje como spam se quita el prospecto que creó, solo si nadie lo ha tocado.
export function untouchedProspectOf(message, { prospects = [], messages = [], contacts = [], citas = [], selections = [] } = {}) {
  const p = prospects.find((item) => item.message_id === message.id && item.created_by === "sitio");
  if (!p || p.stage !== "nuevo" || p.last_contact_at || p.next_followup_at || p.client_id) return null;
  if (p.updated_at !== p.created_at) return null; // alguien lo editó (notas, etiquetas, asesor…)
  if (messages.some((m) => m.id !== message.id && m.prospecto_id === p.id)) return null;
  return [contacts, citas, selections].some((rows) => rows.some((r) => r.prospecto_id === p.id)) ? null : p;
}
