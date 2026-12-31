// 993 y 994: por qué se pierde un prospecto, elegido de una lista corta para que el embudo pueda contarlos («precio», «Precio alto»
// y «muy caro» eran tres motivos distintos). Se guardan en español, como el resto de lo que captura la oficina.
import { promptDialog } from "./toast";

export const LOST_REASONS = ["Precio", "No calificó para el crédito", "Compró o rentó en otro lado", "Ya no contesta", "No encontró lo que busca", "Dejó de buscar", "Otro"];

// Devuelve el motivo elegido, o null si la persona canceló (y entonces no se cambia la etapa).
export function askLostReason(t) {
  return promptDialog(t("prospects.lostReasonAsk"), { choices: LOST_REASONS, defaultValue: LOST_REASONS[0] });
}
