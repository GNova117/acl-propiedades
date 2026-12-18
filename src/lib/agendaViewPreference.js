// Última vista de la Agenda elegida en este dispositivo (calendario, semana, día o lista). Sin nada guardado —o con algo
// que ya no existe— la Agenda abre en el calendario, como siempre.
const KEY = "acl_agenda_view";
export const AGENDA_VIEWS = ["calendar", "week", "day", "list"];

export function loadAgendaView() {
  try {
    const saved = localStorage.getItem(KEY);
    return AGENDA_VIEWS.includes(saved) ? saved : "calendar";
  } catch {
    return "calendar";
  }
}

export function saveAgendaView(view) {
  if (!AGENDA_VIEWS.includes(view)) return;
  try {
    localStorage.setItem(KEY, view);
  } catch {
    /* sin almacenamiento: vale mientras la pantalla siga abierta */
  }
}
