// 731: al enviar con datos faltantes, la pantalla baja al primer campo marcado.
export function focusFirstError(form) {
  if (!form) return;
  requestAnimationFrame(() => {
    const field = form.querySelector('[aria-invalid="true"]');
    if (!field) return;
    field.scrollIntoView({ block: "center" });
    field.focus({ preventScroll: true });
  });
}
