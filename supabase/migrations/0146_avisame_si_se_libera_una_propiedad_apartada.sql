-- ─────────────────────────────────────────────
-- «Avísame si se libera» en una propiedad apartada (2026-12-02)
-- Auditoría 387. Una propiedad apartada ya no ofrecía ninguna alerta (la de precio solo aplica a disponibles): ahora la ficha
-- ofrece «Avísame si se libera» y, en cuanto la propiedad vuelve a estar disponible, la función de alertas manda un solo aviso.
-- · property_alerts.kind acepta 'available' (necesita la propiedad; no lleva precio).
-- · alert_subscribe acepta 'available' solo para propiedades apartadas y activas.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

do $$
declare con record;
begin
  for con in
    select c.conname from pg_constraint c
    where c.conrelid = 'public.property_alerts'::regclass and c.contype = 'c' and pg_get_constraintdef(c.oid) ilike '%kind%' and pg_get_constraintdef(c.oid) ilike '%search%'
      and pg_get_constraintdef(c.oid) not ilike '%property_id%'
  loop
    execute format('alter table property_alerts drop constraint %I', con.conname);
  end loop;
end;
$$;
alter table property_alerts drop constraint if exists property_alerts_kind_check;
alter table property_alerts add constraint property_alerts_kind_check check (kind in ('search', 'price', 'available'));
alter table property_alerts drop constraint if exists property_alerts_available_needs_property;
alter table property_alerts add constraint property_alerts_available_needs_property check (kind <> 'available' or property_id is not null);

create or replace function alert_subscribe(
  p_kind text, p_name text, p_phone text, p_criteria jsonb, p_property_id uuid,
  p_contact_method text default 'whatsapp', p_email text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  digits text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_phone text;
  v_email text;
  v_method text := coalesce(p_contact_method, 'whatsapp');
  p properties;
  crit jsonb := coalesce(p_criteria, '{}'::jsonb);
  existing uuid;
begin
  if p_kind not in ('search', 'price', 'available') then
    return jsonb_build_object('error', 'bad_kind');
  end if;
  if v_method not in ('whatsapp', 'email') then
    return jsonb_build_object('error', 'bad_contact_method');
  end if;
  if coalesce(trim(p_name), '') = '' or length(p_name) > 80 then
    return jsonb_build_object('error', 'name_required');
  end if;

  if v_method = 'whatsapp' then
    if length(digits) = 10 then
      v_phone := '52' || digits;
    elsif length(digits) = 12 and left(digits, 2) = '52' then
      v_phone := digits;
    elsif length(digits) = 13 and left(digits, 3) = '521' then
      v_phone := '52' || right(digits, 10);
    else
      return jsonb_build_object('error', 'bad_phone');
    end if;
  else
    v_email := lower(trim(coalesce(p_email, '')));
    if v_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' or length(v_email) > 180 then
      return jsonb_build_object('error', 'bad_email');
    end if;
  end if;

  if jsonb_typeof(crit) <> 'object' or length(crit::text) > 1500 then
    return jsonb_build_object('error', 'bad_criteria');
  end if;

  if p_kind in ('price', 'available') then
    -- 'price': solo de una propiedad disponible. 'available' («avísame si se libera», 387): solo de una apartada.
    select * into p from properties
      where id = p_property_id and active and status = (case when p_kind = 'price' then 'disponible' else 'apartada' end);
    if not found then
      return jsonb_build_object('error', 'property_unavailable');
    end if;
    crit := '{}'::jsonb;
    select id into existing from property_alerts
      where active and kind = p_kind and contact_method = v_method
        and (case when v_method = 'whatsapp' then phone = v_phone else email = v_email end)
        and property_id = p.id limit 1;
  else
    select id into existing from property_alerts
      where active and kind = 'search' and contact_method = v_method
        and (case when v_method = 'whatsapp' then phone = v_phone else email = v_email end)
        and criteria = crit limit 1;
  end if;

  if existing is not null then
    return jsonb_build_object('ok', true, 'duplicate', true);
  end if;

  if (
    select count(*) from property_alerts
    where active and contact_method = v_method
      and (case when v_method = 'whatsapp' then phone = v_phone else email = v_email end)
  ) >= 5 then
    return jsonb_build_object('error', 'limit');
  end if;

  insert into property_alerts (kind, name, phone, email, contact_method, criteria, property_id, price_at_subscribe)
  values (p_kind, trim(p_name), v_phone, v_email, v_method, crit, case when p_kind in ('price', 'available') then p.id end, case when p_kind = 'price' then p.price end);
  return jsonb_build_object('ok', true);
end;
$$;

revoke execute on function alert_subscribe(text, text, text, jsonb, uuid, text, text) from public;
grant execute on function alert_subscribe(text, text, text, jsonb, uuid, text, text) to anon, authenticated;
