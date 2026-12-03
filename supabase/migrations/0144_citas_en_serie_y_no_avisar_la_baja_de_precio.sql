-- ─────────────────────────────────────────────
-- Citas en serie y «no avisar» una baja de precio (2026-12-02)
-- Auditoría 434 y «no avisar al bajar el precio».
-- · `agenda_citas.serie_id`: las citas creadas con «Repetir» (cada semana, cada 2 semanas, cada mes) comparten este id, para ver
--   «cita 3 de 8» y cancelar esta y las siguientes de un jalón. Cada cita sigue siendo una cita normal e independiente (se mueve, se
--   cierra o se borra sola). Las citas que ya existían quedan sin serie.
-- · `properties.price_alert_muted_price`: al bajar el precio y marcar «no avisar», se guarda aquí el precio nuevo; la función de alertas
--   no avisa mientras el precio no baje de ahí. Si el precio sube, se limpia solo (la siguiente baja sí se avisa).
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

alter table agenda_citas add column if not exists serie_id uuid;
create index if not exists idx_agenda_citas_serie on agenda_citas(serie_id) where serie_id is not null;

alter table properties add column if not exists price_alert_muted_price numeric;
alter table properties drop constraint if exists properties_price_alert_muted_price_check;
alter table properties add constraint properties_price_alert_muted_price_check check (price_alert_muted_price is null or price_alert_muted_price >= 0);

-- Mismo trigger de la rebaja (0097) y, además, al subir el precio se borra el «no avisar».
create or replace function set_price_drop() returns trigger
language plpgsql
as $$
begin
  if new.price is distinct from old.price then
    if new.price < old.price then
      new.previous_price := old.price;
    else
      new.previous_price := null;
      new.price_alert_muted_price := null;
    end if;
    new.price_changed_at := now();
  end if;
  return new;
end;
$$;
