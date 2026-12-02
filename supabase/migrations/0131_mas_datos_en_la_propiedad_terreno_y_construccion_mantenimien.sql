
-- ─────────────────────────────────────────────
-- Más datos en la propiedad (2026-12-02)
-- Auditoría 338, 339, 341–344, 377, 385 y 386. Todo es opcional (nulo = «no capturado»), así que ninguna propiedad existente cambia:
-- · 341 terreno y construcción por separado (`area_m2` sigue siendo la superficie principal con la que se filtra y se ordena);
-- · 342 cuota de mantenimiento mensual (MXN) y 385 «privada / fraccionamiento cerrado»;
-- · 343 datos de terreno: frente, fondo, uso de suelo, topografía;
-- · 344 créditos que acepta (infonavit, fovissste, bancario, contado);
-- · 377 naves: potencia (kVA), distancia a carretera y a aduana, parque industrial;
-- · 386 departamentos: piso, elevador, cajones asignados;
-- · 338 rentas: depósito, mascotas, amueblado, plazo mínimo y fecha de disponibilidad;
-- · 339 `price_per_m2`: precio por m² calculado por la base (construcción en casa y departamento, terreno en terreno, `area_m2`
--   si falta), para poder ordenar «menor precio por m²» sin traer todo el catálogo.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

alter table properties add column if not exists land_m2 numeric check (land_m2 is null or land_m2 > 0);
alter table properties add column if not exists built_m2 numeric check (built_m2 is null or built_m2 > 0);
alter table properties add column if not exists maintenance_fee numeric check (maintenance_fee is null or maintenance_fee >= 0);
alter table properties add column if not exists gated_community boolean not null default false;
alter table properties add column if not exists lot_front_m numeric check (lot_front_m is null or lot_front_m > 0);
alter table properties add column if not exists lot_depth_m numeric check (lot_depth_m is null or lot_depth_m > 0);
alter table properties add column if not exists zoning text;
alter table properties add column if not exists topography text;
alter table properties add column if not exists credit_types text[] not null default '{}';
alter table properties add column if not exists power_kva numeric check (power_kva is null or power_kva > 0);
alter table properties add column if not exists highway_distance_km numeric check (highway_distance_km is null or highway_distance_km >= 0);
alter table properties add column if not exists customs_distance_km numeric check (customs_distance_km is null or customs_distance_km >= 0);
alter table properties add column if not exists industrial_park text;
alter table properties add column if not exists floor_number int check (floor_number is null or floor_number between -5 and 150);
alter table properties add column if not exists has_elevator boolean;
alter table properties add column if not exists parking_assignment text;
alter table properties add column if not exists rent_deposit numeric check (rent_deposit is null or rent_deposit >= 0);
alter table properties add column if not exists pets_allowed boolean;
alter table properties add column if not exists furnished boolean;
alter table properties add column if not exists min_lease_months int check (min_lease_months is null or min_lease_months between 1 and 120);
alter table properties add column if not exists available_from date;

-- Solo estos créditos (el filtro y las etiquetas de la ficha dependen de que no entre otra cosa).
alter table properties drop constraint if exists properties_credit_types_check;
alter table properties add constraint properties_credit_types_check
  check (credit_types <@ array['infonavit', 'fovissste', 'bancario', 'contado']::text[]);

-- Precio por m²: la base lo calcula y nadie lo escribe. La superficie es la de terreno en un terreno y la de construcción en lo demás;
-- si falta, la superficie principal.
alter table properties add column if not exists price_per_m2 numeric
  generated always as (
    case when coalesce(case when type = 'terreno' then land_m2 else built_m2 end, area_m2) > 0
      then round(price / coalesce(case when type = 'terreno' then land_m2 else built_m2 end, area_m2), 2)
    end
  ) stored;

create index if not exists idx_properties_price_per_m2 on properties (price_per_m2) where active;
create index if not exists idx_properties_gated on properties (gated_community) where gated_community and active;

-- Una columna calculada todavía no trae su valor nuevo dentro de un disparador BEFORE: sin esto, `properties_touch_updated_at` (0130)
-- vería «cambió» en cada UPDATE aunque nada hubiera cambiado. `price_per_m2` sale de otras columnas, así que no cuenta como cambio propio.
create or replace function properties_touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  if to_jsonb(new) - 'updated_at' - 'price_per_m2' is distinct from to_jsonb(old) - 'updated_at' - 'price_per_m2' then
    new.updated_at := now();
  end if;
  return new;
end;
$$;
