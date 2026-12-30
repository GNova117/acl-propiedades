// 901: para elegir a alguien nuevo solo salen los asesores activos; el que ya estaba puesto se sigue viendo aunque esté de baja.
export const selectableAdvisors = (advisors, ...keep) => {
  const kept = keep.flat().filter(Boolean).map(String);
  return (advisors || []).filter((a) => a.active !== false || kept.includes(String(a.id)));
};
