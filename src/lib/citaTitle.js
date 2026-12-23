// Nueva cita: el título se llena solo con el tipo de cita, la propiedad y la persona («Visita: Casa en Senderos · Ana
// López»), mientras quien agenda no escriba uno propio. Así no hay que inventarlo cada vez y en la Agenda se lee de un
// vistazo qué es y con quién. Sin propiedad ni persona no se propone nada (el título sigue siendo obligatorio).
// Función pura: `t` es la de react-i18next.
export function autoCitaTitle({ kind, propertyTitle, name }, t) {
  const property = String(propertyTitle ?? "").trim();
  const person = String(name ?? "").trim();
  const subject = [property, person].filter(Boolean).join(" · ");
  if (!subject) return "";
  if (!kind || kind === "otro") {
    // «Cita con Ana López» se lee mejor que «Cita: Ana López» (y es lo que ya ponía «Agendar» desde un prospecto).
    if (!property) return t("prospects.schedulePrefill.meeting", { name: person });
    return t("agenda.autoTitle", { kind: t("agenda.autoTitleOther"), subject });
  }
  return t("agenda.autoTitle", { kind: t(`agenda.kind.${kind}`), subject });
}
