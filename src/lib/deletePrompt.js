// 888: la confirmación dice qué se va a borrar («¿Eliminar «María López»?»); sin nombre, la frase de siempre.
export function deletePrompt(t, name) {
  const text = String(name || "").replace(/\s+/g, " ").trim();
  if (!text) return t("common.confirmDelete");
  return t("common.confirmDeleteNamed", { name: text.length > 60 ? `${text.slice(0, 57)}…` : text });
}
