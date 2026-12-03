-- ─────────────────────────────────────────────
-- Preferencias de avisos por usuario del panel (2026-12-03)
-- Auditoría 464. Cada persona del equipo elige qué avisos quiere recibir. Se guardan solo los que SILENCIA (`muted`): quien nunca
-- entra a la pantalla sigue recibiendo todo, como hasta hoy. Las funciones de avisos (enviar-push y los dos resúmenes diarios
-- de WhatsApp) leen esta tabla con la service role y se saltan a quien silenció ese aviso.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

create table if not exists notification_preferences (
  email text primary key,
  muted text[] not null default '{}',
  updated_at timestamptz not null default now(),
  constraint notification_preferences_email_lower check (email = lower(email)),
  constraint notification_preferences_muted_size check (cardinality(muted) <= 20)
);

alter table notification_preferences enable row level security;

drop policy if exists "Cada quien ve sus preferencias de avisos" on notification_preferences;
create policy "Cada quien ve sus preferencias de avisos" on notification_preferences for select
  using (email = lower(auth.email()));

drop policy if exists "Cada quien crea sus preferencias de avisos" on notification_preferences;
create policy "Cada quien crea sus preferencias de avisos" on notification_preferences for insert
  with check (email = lower(auth.email()));

drop policy if exists "Cada quien actualiza sus preferencias de avisos" on notification_preferences;
create policy "Cada quien actualiza sus preferencias de avisos" on notification_preferences for update
  using (email = lower(auth.email())) with check (email = lower(auth.email()));

drop policy if exists "Cada quien borra sus preferencias de avisos" on notification_preferences;
create policy "Cada quien borra sus preferencias de avisos" on notification_preferences for delete
  using (email = lower(auth.email()));

grant select, insert, update, delete on notification_preferences to authenticated;
