-- ─────────────────────────────────────────────
-- Aviso push cuando una propiedad le encaja a un prospecto (2026-12-01)
--
-- Mi día ya muestra «Propiedades nuevas para tus prospectos», pero hay que abrir el panel para verlo. La Edge Function
-- `prospecto-coincidencias` corre cada hora (solo de 8 am a 8 pm, hora de México) y avisa por push al asesor cuando entra una
-- propiedad nueva —o baja de precio— que le encaja a alguno de sus prospectos abiertos (los criterios de «qué busca» del prospecto;
-- la misma coincidencia de la pantalla Prospectos). Los prospectos sin asesor van a la oficina. Un solo push por asesor con todo lo
-- suyo. `property_match_pushes` recuerda qué novedad ya se avisó para no repetirla.
--
-- La pantalla funciona sin esto: el push solo es el aviso al teléfono; sin la función desplegada, o sin activar las notificaciones
-- en el dispositivo, el asesor ve la lista dentro del panel.
-- ⚠️ ORDEN: desplegar la función `prospecto-coincidencias` (sin verificar JWT, como las demás de cron) ANTES de correr este SQL, y
-- tener ya desplegada la versión actual de `enviar-push` (la que entiende advisorId y office).
-- ⚠️ Requiere la migración 0118 (rol de solo lectura): usa is_read_only_admin().
-- (bloque re-ejecutable: cron.schedule con un nombre que ya existe actualiza ese job)
-- ─────────────────────────────────────────────

create table if not exists property_match_pushes (
  property_id uuid not null references properties(id) on delete cascade,
  kind text not null check (kind in ('new', 'priceDrop')),
  event_at timestamptz not null,
  created_at timestamptz not null default now(),
  primary key (property_id, kind, event_at)
);

-- Solo la usa la función con la service role key (se salta RLS): con RLS activa y sin políticas, nadie más la lee ni la escribe.
alter table property_match_pushes enable row level security;

-- Cada hora en el minuto 15 (la función misma descarta lo que cae fuera de 8 am a 8 pm).
select cron.schedule(
  'prospecto-coincidencias',
  '15 * * * *',
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/prospecto-coincidencias',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'publishable_key'),
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'agenda_cron_secret')
    ),
    body := '{}'::jsonb
  );
  $$
);

-- Rol de «solo lectura» (migración 0118): toda tabla lleva sus tres políticas restrictivas, también esta (aunque solo la toque la
-- función con la service role key, que no pasa por RLS).
drop policy if exists "Solo lectura: no inserta" on property_match_pushes;
create policy "Solo lectura: no inserta" on property_match_pushes as restrictive for insert to authenticated with check (not (select is_read_only_admin()));
drop policy if exists "Solo lectura: no modifica" on property_match_pushes;
create policy "Solo lectura: no modifica" on property_match_pushes as restrictive for update to authenticated using (not (select is_read_only_admin())) with check (not (select is_read_only_admin()));
drop policy if exists "Solo lectura: no borra" on property_match_pushes;
create policy "Solo lectura: no borra" on property_match_pushes as restrictive for delete to authenticated using (not (select is_read_only_admin()));
