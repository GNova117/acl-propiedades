-- ─────────────────────────────────────────────
-- Operaciones compartidas con otras inmobiliarias o asesores externos (2026-12-03)
-- Auditoría 466. Cuando una venta o renta se cierra a medias con alguien de fuera (ellos traen al comprador o ellos tienen la
-- propiedad), queda registrado con quién, cómo se reparte la comisión, cuánto se le debe y si ya se le pagó. Lo ve y maneja el
-- apartado Reportes (el mismo que las ventas).
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

create table if not exists shared_operations (
  id uuid primary key default gen_random_uuid(),
  property_id uuid references properties(id) on delete set null,
  property_label text check (property_label is null or char_length(property_label) <= 160),
  partner_name text not null check (char_length(btrim(partner_name)) between 1 and 120),
  partner_contact text check (partner_contact is null or char_length(partner_contact) <= 160),
  role text not null check (role in ('traen_comprador', 'traen_propiedad')),
  partner_pct numeric not null check (partner_pct > 0 and partner_pct <= 100),
  commission_amount numeric check (commission_amount is null or commission_amount >= 0),
  status text not null default 'en_proceso' check (status in ('en_proceso', 'cerrada', 'pagada', 'cancelada')),
  paid_on date,
  note text check (note is null or char_length(note) <= 500),
  created_by text default auth.email(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Una operación pagada lleva su fecha de pago; las demás no.
  constraint shared_operations_paid_has_date check ((status = 'pagada') = (paid_on is not null)),
  -- Pagar o cerrar exige el monto de la comisión: sin él no hay cuánto repartir.
  constraint shared_operations_closed_has_amount check (status not in ('cerrada', 'pagada') or commission_amount is not null),
  -- Debe decir de qué propiedad se trata: una de las nuestras o, si no, una descripción.
  constraint shared_operations_has_property check (property_id is not null or property_label is not null)
);

create index if not exists shared_operations_status_idx on shared_operations (status, created_at desc);
create index if not exists shared_operations_property_idx on shared_operations (property_id);

alter table shared_operations enable row level security;

drop policy if exists "Rol con apartado reportes maneja operaciones compartidas" on shared_operations;
create policy "Rol con apartado reportes maneja operaciones compartidas" on shared_operations for all
  using (has_admin_section('reportes'))
  with check (has_admin_section('reportes'));

grant select, insert, update, delete on shared_operations to authenticated;
