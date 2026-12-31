// 1064: estado, fechas y contratista de una remodelación (migración 0173).
export const REMODEL_STATUSES = ["por_iniciar", "en_obra", "pausado", "terminado"];
export const REMODEL_STAGES = ["antes", "durante", "despues"];

export const remodelTracking = (data) => ({
  status: data.status || null,
  start_date: data.start_date || null,
  end_date: data.end_date || null,
  contractor: data.contractor?.trim() || null,
});
