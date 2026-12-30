
-- ─────────────────────────────────────────────
-- Ver y pausar una alerta desde su enlace de baja (2026-12-29)
-- La página de baja dice cuál alerta es y permite pausarla 30 días. Solo responde a quien tiene el token del enlace; no entrega
-- nombre ni teléfono. ⚠️ Antes de pausar alertas, volver a publicar la función «alertas-propiedades» (la que respeta la pausa).
-- (bloque re-ejecutable)
-- ─────────────────────────────────────────────

alter table property_alerts add column if not exists paused_until timestamptz;

create or replace function alert_describe(p_token text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object('kind', a.kind, 'criteria', a.criteria, 'property', p.title, 'active', a.active, 'paused_until', a.paused_until)
  from property_alerts a
  left join properties p on p.id = a.property_id and p.active = true
  where a.unsubscribe_token = p_token;
$$;

create or replace function alert_pause(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare until_date timestamptz := now() + interval '30 days';
begin
  update property_alerts set paused_until = until_date where unsubscribe_token = p_token and active = true;
  if not found then return jsonb_build_object('ok', false); end if;
  return jsonb_build_object('ok', true, 'paused_until', until_date);
end;
$$;

revoke all on function alert_describe(text) from public;
revoke all on function alert_pause(text) from public;
grant execute on function alert_describe(text) to anon, authenticated;
grant execute on function alert_pause(text) to anon, authenticated;
