// «5 de enero», en hora de México: para decir en un mensaje cuándo vence un enlace. "" si no hay fecha.
export function whatsappDate(value) {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("es-MX", { day: "numeric", month: "long", timeZone: "America/Mexico_City" });
}
