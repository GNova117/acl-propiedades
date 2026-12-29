import i18n from "../i18n";
import { notify } from "./toast";

// Para las consultas del panel que no tenían `catch`: si fallaba la red la pantalla se quedaba en «Cargando…» para siempre y sin decir
// nada. Ahora se registra el error y se avisa con un aviso que se va solo.
export function notifyLoadError(err) {
  console.error("No se pudo cargar", err);
  notify(i18n.t("loadError.text"));
}

// Para borrar y otras acciones que antes fallaban en silencio: avisa y devuelve false.
export async function tryAction(action, message) {
  try {
    await action();
    return true;
  } catch (err) {
    console.error("No se pudo completar", err);
    notify(message || i18n.t("common.deleteError"));
    return false;
  }
}

// Se abrió algo que ya no existe (borrado desde otro aparato, enlace viejo): se avisa; quien llama regresa a la lista.
export function notifyMissing() {
  notify(i18n.t("common.notFound"));
}
