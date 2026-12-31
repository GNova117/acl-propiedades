
-- ─────────────────────────────────────────────
-- Utilidad, firmantes, aviso de firma, rentas, lecturas del blog y días cerrados (2026-12-29)
-- Auditoría 1083, 1099, 1105, 1126, 1154 y 1173.
-- Solo agrega columnas, tablas y avisos: nada se borra ni cambia lo ya capturado.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

-- ── Utilidad: quién cambió los números y cuáles eran (1083) ──
create table if not exists liquidacion_history (
  id bigint generated always as identity primary key,
  property_id uuid not null references properties(id) on delete cascade,
  changed_at timestamptz not null default now(),
  changed_by text,
  before jsonb not null
);
create index if not exists idx_liquidacion_history on liquidacion_history (property_id, changed_at desc);
alter table liquidacion_history enable row level security;
drop policy if exists "Rol con apartado liquidaciones ve los cambios" on liquidacion_history;
create policy "Rol con apartado liquidaciones ve los cambios" on liquidacion_history for select using (has_admin_section('liquidaciones'));
revoke insert, update, delete, truncate on liquidacion_history from anon, authenticated;
grant select on liquidacion_history to authenticated;
drop policy if exists "Solo lectura: no inserta" on liquidacion_history;
create policy "Solo lectura: no inserta" on liquidacion_history as restrictive for insert to authenticated with check (not (select is_read_only_admin()));
drop policy if exists "Solo lectura: no modifica" on liquidacion_history;
create policy "Solo lectura: no modifica" on liquidacion_history as restrictive for update to authenticated using (not (select is_read_only_admin())) with check (not (select is_read_only_admin()));
drop policy if exists "Solo lectura: no borra" on liquidacion_history;
create policy "Solo lectura: no borra" on liquidacion_history as restrictive for delete to authenticated using (not (select is_read_only_admin()));

create or replace function liquidacion_keep_history()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  antes jsonb;
begin
  select coalesce(jsonb_object_agg(o.key, o.value), '{}'::jsonb) into antes
  from jsonb_each(to_jsonb(old) - array['updated_at', 'usuario_actualizo']) o
  where (to_jsonb(new) -> o.key) is distinct from o.value;
  if antes <> '{}'::jsonb then
    insert into liquidacion_history (property_id, changed_by, before) values (old.property_id, auth.email(), antes);
  end if;
  return new;
end;
$$;
revoke execute on function liquidacion_keep_history() from public, anon, authenticated;
drop trigger if exists trg_liquidacion_history on liquidaciones;
create trigger trg_liquidacion_history before update on liquidaciones for each row execute function liquidacion_keep_history();

-- ── Firmas: varios firmantes del mismo documento (1099) ──
alter table signing_requests add column if not exists group_id uuid;
grant update (group_id) on signing_requests to authenticated;

-- ── Firmas: aviso al teléfono en cuanto el cliente firma (1105) ──
create or replace function signing_notify_signed()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'firmado' and old.status is distinct from 'firmado' then
    -- El aviso nunca estorba la firma: si algo falla, la firma se guarda igual.
    begin
      perform net.http_post(
        url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/enviar-push',
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'publishable_key'),
          'x-cron-secret', cron_secret_for('enviar-push')
        ),
        body := jsonb_build_object('section', 'documentos_legales', 'title', 'Documento firmado',
                                   'body', left(new.signer_name || ' firmó ' || new.title, 150), 'url', '/admin/firmas')
      );
    exception when others then
      null;
    end;
  end if;
  return new;
end;
$$;
revoke execute on function signing_notify_signed() from public, anon, authenticated;
drop trigger if exists trg_signing_notify_signed on signing_requests;
create trigger trg_signing_notify_signed after update on signing_requests for each row execute function signing_notify_signed();

-- ── Rentas: cuándo vence cada una (1126) ──
alter table ventas add column if not exists lease_end date;

-- ── Blog: cuántas personas leyeron cada artículo (1173) ──
create table if not exists blog_post_views (
  post_id uuid not null references blog_posts(id) on delete cascade,
  visitor_id uuid not null,
  viewed_on date not null default current_date,
  primary key (post_id, visitor_id, viewed_on)
);
alter table blog_post_views enable row level security;
drop policy if exists "Rol con apartado blog ve las lecturas" on blog_post_views;
create policy "Rol con apartado blog ve las lecturas" on blog_post_views for select using (has_admin_section('blog'));
revoke insert, update, delete, truncate on blog_post_views from anon, authenticated;
grant select on blog_post_views to authenticated;
drop policy if exists "Solo lectura: no inserta" on blog_post_views;
create policy "Solo lectura: no inserta" on blog_post_views as restrictive for insert to authenticated with check (not (select is_read_only_admin()));
drop policy if exists "Solo lectura: no modifica" on blog_post_views;
create policy "Solo lectura: no modifica" on blog_post_views as restrictive for update to authenticated using (not (select is_read_only_admin())) with check (not (select is_read_only_admin()));
drop policy if exists "Solo lectura: no borra" on blog_post_views;
create policy "Solo lectura: no borra" on blog_post_views as restrictive for delete to authenticated using (not (select is_read_only_admin()));

create or replace function record_blog_view(p_slug text, p_visitor_id uuid)
returns void
language sql
volatile
security definer
set search_path = public
as $$
  -- La visita del propio equipo no cuenta.
  insert into blog_post_views (post_id, visitor_id)
  select id, p_visitor_id from blog_posts
  where slug = p_slug and published and p_visitor_id is not null and coalesce(auth.role(), 'anon') <> 'authenticated'
  on conflict do nothing;
$$;
revoke all on function record_blog_view(text, uuid) from public;
grant execute on function record_blog_view(text, uuid) to anon, authenticated;

create or replace function blog_view_counts()
returns table (post_id uuid, readers bigint)
language sql
stable
security definer
set search_path = public
as $$
  select v.post_id, count(distinct v.visitor_id) from blog_post_views v where has_admin_section('blog') group by v.post_id;
$$;
revoke all on function blog_view_counts() from public, anon;
grant execute on function blog_view_counts() to authenticated;

-- ── Visitas: sin horarios en los días cerrados de la oficina (1154) ──
create or replace function visit_free_slots(p_advisor_id uuid, p_from date, p_to date, p_exclude_cita uuid default null)
returns table (fecha date, hora time)
language plpgsql
security definer
set search_path = public
as $$
declare
  s advisor_visit_settings;
  now_mx timestamp := (now() at time zone 'America/Mexico_City');
  earliest timestamp;
  slot_len interval;
  i int;
  d date;
  w record;
  slot_start timestamp;
begin
  select * into s from advisor_visit_settings where advisor_id = p_advisor_id;
  if not found or not s.enabled then return; end if;

  earliest := now_mx + make_interval(hours => s.min_notice_hours);
  slot_len := make_interval(mins => s.slot_minutes);
  p_from := greatest(p_from, now_mx::date);
  p_to := least(p_to, now_mx::date + s.horizon_days);

  for i in 0 .. (p_to - p_from) loop
    d := p_from + i;
    if exists (select 1 from advisor_time_off o where o.advisor_id = p_advisor_id and d between o.fecha_inicio and o.fecha_fin) then
      continue;
    end if;
    -- 1154: días cerrados para toda la oficina (Sitio → datos del negocio).
    if exists (select 1 from site_settings st where st.key = 'office' and coalesce(st.value -> 'closed', '[]'::jsonb) ? to_char(d, 'YYYY-MM-DD')) then
      continue;
    end if;

    for w in
      select a.start_time, a.end_time from advisor_availability a
      where a.advisor_id = p_advisor_id and a.weekday = extract(dow from d)::int
      order by a.start_time
    loop
      slot_start := d + w.start_time;
      while slot_start + slot_len <= d + w.end_time loop
        if slot_start >= earliest and not exists (
          select 1 from agenda_citas c
          where c.advisor_id = p_advisor_id
            and c.fecha = d
            and c.hora is not null
            and c.status <> 'cancelada'
            and (p_exclude_cita is null or c.id <> p_exclude_cita)
            and (d + c.hora) < slot_start + slot_len
            and (d + c.hora) + make_interval(mins => c.duracion_min) > slot_start
        ) then
          fecha := d;
          hora := slot_start::time;
          return next;
        end if;
        slot_start := slot_start + slot_len;
      end loop;
    end loop;
  end loop;
end;
$$;

revoke all on function visit_free_slots(uuid, date, date, uuid) from public;
