// Operaciones compartidas con otras inmobiliarias o asesores externos (auditoría 466, migración 0152). Funciones puras: las usan
// la pantalla y el modo demo, que replica las reglas de la tabla.

export const SHARED_ROLES = ["traen_comprador", "traen_propiedad"];
export const SHARED_STATUSES = ["en_proceso", "cerrada", "pagada", "cancelada"];

const num = (value) => {
  if (value === "" || value == null) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : NaN;
};
const clean = (value) => String(value ?? "").trim();

// Lo que le toca a la otra parte: su porcentaje de la comisión total (a pesos enteros). null si aún no hay monto.
export function partnerAmount(op) {
  const total = num(op?.commission_amount);
  const pct = num(op?.partner_pct);
  if (total == null || Number.isNaN(total) || pct == null || Number.isNaN(pct)) return null;
  return Math.round((total * pct) / 100);
}

// Lo que se queda la inmobiliaria.
export function ourAmount(op) {
  const total = num(op?.commission_amount);
  const theirs = partnerAmount(op);
  return total == null || Number.isNaN(total) || theirs == null ? null : Math.round(total) - theirs;
}

// Errores por campo (códigos que la pantalla traduce); {} = válido. `today` para no aceptar un pago a futuro.
export function validateSharedOperation(form, today = new Date().toLocaleDateString("en-CA")) {
  const errors = {};
  if (!clean(form.partner_name)) errors.partner_name = "required";
  else if (clean(form.partner_name).length > 120) errors.partner_name = "too_long";
  if (!SHARED_ROLES.includes(form.role)) errors.role = "required";
  const pct = num(form.partner_pct);
  if (pct == null || Number.isNaN(pct)) errors.partner_pct = "required";
  else if (pct <= 0 || pct > 100) errors.partner_pct = "range";
  if (!form.property_id && !clean(form.property_label)) errors.property = "required";
  if (clean(form.property_label).length > 160) errors.property = "too_long";
  const amount = num(form.commission_amount);
  if (Number.isNaN(amount) || (amount != null && amount < 0)) errors.commission_amount = "invalid";
  const status = form.status || "en_proceso";
  if (!SHARED_STATUSES.includes(status)) errors.status = "invalid";
  if ((status === "cerrada" || status === "pagada") && amount == null && !errors.commission_amount) errors.commission_amount = "needed";
  if (status === "pagada") {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(clean(form.paid_on))) errors.paid_on = "required";
    else if (clean(form.paid_on) > today) errors.paid_on = "future";
  }
  if (clean(form.note).length > 500) errors.note = "too_long";
  if (clean(form.partner_contact).length > 160) errors.partner_contact = "too_long";
  return errors;
}

// Lo que se guarda (lo que no aplica al estado se limpia: la fecha de pago solo si está pagada).
export function sharedOperationFields(form) {
  const status = SHARED_STATUSES.includes(form.status) ? form.status : "en_proceso";
  const amount = num(form.commission_amount);
  return {
    property_id: form.property_id || null,
    property_label: clean(form.property_label) || null,
    partner_name: clean(form.partner_name),
    partner_contact: clean(form.partner_contact) || null,
    role: form.role,
    partner_pct: Number(form.partner_pct),
    commission_amount: amount == null || Number.isNaN(amount) ? null : amount,
    status,
    paid_on: status === "pagada" ? clean(form.paid_on) : null,
    note: clean(form.note) || null,
    // 1145: la venta registrada a la que pertenece.
    ...(form.venta_id !== undefined ? { venta_id: form.venta_id || null } : {}),
  };
}

// Resumen: lo que se le debe a otros (cerradas sin pagar), lo ya pagado, lo que está en proceso y cuántas son. Las canceladas no cuentan.
export function summarizeShared(rows) {
  const out = { owed: 0, paid: 0, inProgress: 0, count: 0, closedWithoutAmount: 0 };
  for (const op of rows || []) {
    if (op.status === "cancelada") continue;
    out.count += 1;
    const theirs = partnerAmount(op);
    if (op.status === "pagada") out.paid += theirs || 0;
    else if (op.status === "cerrada") out.owed += theirs || 0;
    else out.inProgress += 1;
  }
  return out;
}

// «Mover» de estado desde la lista: a qué estados se puede pasar sin abrir el formulario.
export function nextStatuses(status) {
  if (status === "en_proceso") return ["cerrada", "cancelada"];
  if (status === "cerrada") return ["pagada", "cancelada"];
  if (status === "cancelada") return ["en_proceso"];
  return [];
}
