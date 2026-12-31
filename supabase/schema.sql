-- ACL Propiedades — Supabase schema
-- Run this in the Supabase SQL editor (Project > SQL Editor > New query).

create extension if not exists "pgcrypto";

-- ─────────────────────────────────────────────
-- Tables
-- ─────────────────────────────────────────────

create table if not exists zones (
  id uuid primary key default gen_random_uuid(),
  name text unique not null,
  price_per_m2 numeric not null default 0,
  updated_at timestamptz not null default now()
);

create table if not exists advisors (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  photo_url text,
  phone text,
  email text,
  whatsapp text,
  bio text,
  active boolean not null default true,
  show_in_team boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists properties (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  type text not null check (type in ('casa', 'departamento', 'nave_industrial')),
  description text,
  price numeric not null,
  area_m2 numeric not null,
  bedrooms int,
  bathrooms numeric,
  parking int,
  zone text not null,
  address text not null,
  lat double precision not null,
  lng double precision not null,
  status text not null default 'disponible' check (status in ('disponible', 'apartada', 'vendida')),
  images text[] not null default '{}',
  main_image text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists property_advisors (
  property_id uuid references properties(id) on delete cascade,
  advisor_id uuid references advisors(id) on delete cascade,
  primary key (property_id, advisor_id)
);

create table if not exists contact_messages (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null,
  phone text,
  message text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_properties_type on properties(type);
create index if not exists idx_properties_zone on properties(zone);
create index if not exists idx_properties_active on properties(active);

-- ─────────────────────────────────────────────
-- Row Level Security
-- ─────────────────────────────────────────────

alter table zones enable row level security;
alter table advisors enable row level security;
alter table properties enable row level security;
alter table property_advisors enable row level security;
alter table contact_messages enable row level security;

-- Public (anon) read access
create policy "Public can read zones" on zones for select using (true);
create policy "Public can read active advisors" on advisors for select using (true);
create policy "Public can read active properties" on properties for select using (true);
create policy "Public can read property_advisors" on property_advisors for select using (true);

-- Public can submit contact messages, but not read them back
create policy "Public can insert contact messages" on contact_messages for insert with check (true);

-- Authenticated admin: full read/write on everything
create policy "Authenticated manage zones" on zones for all using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
create policy "Authenticated manage advisors" on advisors for all using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
create policy "Authenticated manage properties" on properties for all using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
create policy "Authenticated manage property_advisors" on property_advisors for all using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
create policy "Authenticated read contact messages" on contact_messages for select using (auth.role() = 'authenticated');

-- ─────────────────────────────────────────────
-- Storage buckets for property & advisor images
-- ─────────────────────────────────────────────

insert into storage.buckets (id, name, public)
values ('property-images', 'property-images', true)
on conflict (id) do nothing;

insert into storage.buckets (id, name, public)
values ('advisor-photos', 'advisor-photos', true)
on conflict (id) do nothing;

create policy "Public can view property images" on storage.objects
  for select using (bucket_id = 'property-images');

create policy "Authenticated can upload property images" on storage.objects
  for insert with check (bucket_id = 'property-images' and auth.role() = 'authenticated');

create policy "Authenticated can delete property images" on storage.objects
  for delete using (bucket_id = 'property-images' and auth.role() = 'authenticated');

create policy "Public can view advisor photos" on storage.objects
  for select using (bucket_id = 'advisor-photos');

create policy "Authenticated can upload advisor photos" on storage.objects
  for insert with check (bucket_id = 'advisor-photos' and auth.role() = 'authenticated');

create policy "Authenticated can delete advisor photos" on storage.objects
  for delete using (bucket_id = 'advisor-photos' and auth.role() = 'authenticated');

insert into storage.buckets (id, name, public)
values ('blog-images', 'blog-images', true)
on conflict (id) do nothing;

create policy "Public can view blog images" on storage.objects
  for select using (bucket_id = 'blog-images');

create policy "Authenticated can upload blog images" on storage.objects
  for insert with check (bucket_id = 'blog-images' and auth.role() = 'authenticated');

create policy "Authenticated can delete blog images" on storage.objects
  for delete using (bucket_id = 'blog-images' and auth.role() = 'authenticated');

-- ─────────────────────────────────────────────
-- Módulos: clientes, documentos, remodelación
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL
-- Editor de un proyecto Supabase que ya corrió el resto de este archivo)
-- ─────────────────────────────────────────────

create table if not exists clients (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  type text not null check (type in ('comprador', 'vendedor', 'ambos')),
  email text,
  phone text,
  notes text,
  profile jsonb not null default '{}',  -- { buyer: {...}, seller: {...} }
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists client_documents (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references clients(id) on delete cascade,
  doc_type text not null check (doc_type in ('ine', 'curp', 'cedula_fiscal', 'acta_nacimiento')),
  file_path text not null,                       -- ruta en el bucket privado, no URL pública
  quality_metrics jsonb not null default '{}',    -- {sharpness, brightness, edgeDensity}
  captured_at timestamptz not null default now()
);

create table if not exists remodel_projects (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  client_id uuid references clients(id) on delete set null,  -- opcional
  area_m2 numeric not null,
  notes text,
  materials jsonb not null default '[]',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_client_documents_client on client_documents(client_id);
create index if not exists idx_remodel_projects_client on remodel_projects(client_id);

alter table clients enable row level security;
alter table client_documents enable row level security;
alter table remodel_projects enable row level security;

-- 100% interno: sin política de lectura pública (a diferencia de properties/advisors/zones)
drop policy if exists "Authenticated manage clients" on clients;
create policy "Authenticated manage clients" on clients for all
  using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');

drop policy if exists "Authenticated manage client_documents" on client_documents;
create policy "Authenticated manage client_documents" on client_documents for all
  using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');

drop policy if exists "Authenticated manage remodel_projects" on remodel_projects;
create policy "Authenticated manage remodel_projects" on remodel_projects for all
  using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');

-- Bucket PRIVADO (a diferencia de property-images/advisor-photos): documentos de identidad
insert into storage.buckets (id, name, public)
values ('client-documents', 'client-documents', false)
on conflict (id) do nothing;

drop policy if exists "Authenticated can view client documents" on storage.objects;
create policy "Authenticated can view client documents" on storage.objects
  for select using (bucket_id = 'client-documents' and auth.role() = 'authenticated');

drop policy if exists "Authenticated can upload client documents" on storage.objects;
create policy "Authenticated can upload client documents" on storage.objects
  for insert with check (bucket_id = 'client-documents' and auth.role() = 'authenticated');

drop policy if exists "Authenticated can delete client documents" on storage.objects;
create policy "Authenticated can delete client documents" on storage.objects
  for delete using (bucket_id = 'client-documents' and auth.role() = 'authenticated');

-- ─────────────────────────────────────────────
-- Catálogo de materiales (lista de precios reutilizable)
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

create table if not exists materials_catalog (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  category text,
  unit text,
  unit_price_internal numeric,
  unit_price_external numeric,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table materials_catalog enable row level security;

drop policy if exists "Authenticated manage materials_catalog" on materials_catalog;
create policy "Authenticated manage materials_catalog" on materials_catalog for all
  using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');

-- Estándar de consumo por material (opcional): cuánto material se necesita
-- por m² de piso, m² de muro, o m³ de volumen de un espacio. Vacío hasta que
-- el negocio defina sus propias referencias — no se inventan cifras aquí.
alter table materials_catalog add column if not exists consumption_rate numeric;
alter table materials_catalog add column if not exists consumption_basis text;

-- Espacios (cuartos/paredes) de un proyecto de remodelación: largo/ancho/alto
-- por espacio, usados para el mini render y las sugerencias de consumo.
alter table remodel_projects add column if not exists spaces jsonb not null default '[]';

-- ─────────────────────────────────────────────
-- Perfilamiento del vendedor (uno por inmueble; un cliente puede tener varios)
-- Contiene datos personales sensibles (RFC, CURP, identificación): tabla
-- 100% interna, sin lectura pública.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

create table if not exists perfilamientos (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references clients(id) on delete cascade,

  -- Sección 1: datos generales del vendedor
  nombre_completo text not null,
  fecha_nacimiento date not null,
  estado_civil text check (estado_civil in ('Soltero', 'Casado', 'Divorciado', 'Viudo', 'Unión libre')),
  domicilio text not null,
  correo text check (correo is null or correo ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  telefono text check (telefono is null or telefono ~ '^[0-9]{10}$'),
  rfc text check (rfc is null or rfc ~ '^[A-ZÑ&]{4}[0-9]{6}[A-Z0-9]{3}$'),
  curp text check (curp is null or curp ~ '^[A-Z]{4}[0-9]{6}[HM][A-Z]{5}[A-Z0-9]{2}$'),
  identificacion_oficial text,

  -- Sección 2: datos generales del inmueble
  ubicacion text not null,
  tipo_inmueble text check (tipo_inmueble in ('Casa habitación', 'Departamento', 'Terreno', 'Local comercial', 'Bodega', 'Otro')),
  caracteristicas text,
  superficie_terreno numeric,
  superficie_construccion numeric,
  uso_suelo text,
  antiguedad integer,
  forma_adquisicion text check (forma_adquisicion in ('Infonavit', 'Fovissste', 'Crédito bancario', 'Compraventa', 'Herencia', 'Donación', 'Otro')),
  gravamenes text check (gravamenes in ('Libre de gravamen', 'Con gravamen')),
  gravamenes_detalle text,
  registro_partida text,
  registro_libro text,
  registro_seccion text,
  registro_fecha_inscripcion date,

  usuario_creo text,
  fecha_creacion timestamptz not null default now(),
  fecha_modificacion timestamptz not null default now()
);

create index if not exists idx_perfilamientos_cliente on perfilamientos(cliente_id);

alter table perfilamientos enable row level security;

drop policy if exists "Authenticated manage perfilamientos" on perfilamientos;
create policy "Authenticated manage perfilamientos" on perfilamientos for all
  using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');

-- ─────────────────────────────────────────────
-- Perfilamiento del comprador (uno o varios por cliente)
-- Contiene datos personales sensibles (NSS, CURP, RFC) y, a petición
-- explícita del negocio, la contraseña del portal de crédito del comprador
-- (INFONAVIT/FOVISSSTE/banco) en texto plano — riesgo aceptado, ver README.
-- Tabla 100% interna, sin lectura pública.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

create table if not exists perfilamientos_comprador (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references clients(id) on delete cascade,

  nombre text not null,
  nss text check (nss is null or nss ~ '^[0-9]{11}$'),
  telefono text check (telefono is null or telefono ~ '^[0-9]{10}$'),
  contrasena_portal text,
  fecha_nacimiento date not null,
  estado_civil text check (estado_civil in ('Soltero', 'Casado', 'Divorciado', 'Viudo', 'Unión libre')),
  domicilio text not null,
  correo text check (correo is null or correo ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  curp text check (curp is null or curp ~ '^[A-Z]{4}[0-9]{6}[HM][A-Z]{5}[A-Z0-9]{2}$'),
  rfc text check (rfc is null or rfc ~ '^[A-ZÑ&]{4}[0-9]{6}[A-Z0-9]{3}$'),
  registro_patronal text,
  tel_empresa text,
  razon_social text,
  referencia1_nombre text,
  referencia1_telefono text,
  referencia2_nombre text,
  referencia2_telefono text,

  usuario_creo text,
  fecha_creacion timestamptz not null default now(),
  fecha_modificacion timestamptz not null default now()
);

create index if not exists idx_perfilamientos_comprador_cliente on perfilamientos_comprador(cliente_id);

alter table perfilamientos_comprador enable row level security;

drop policy if exists "Authenticated manage perfilamientos_comprador" on perfilamientos_comprador;
create policy "Authenticated manage perfilamientos_comprador" on perfilamientos_comprador for all
  using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');

-- Nuevo documento capturable para el expediente del comprador: pago de
-- avalúo. Se busca y reemplaza el constraint existente por su definición
-- real (no por nombre adivinado), para no fallar si Postgres le puso un
-- nombre distinto al esperado.
do $$
declare
  con record;
begin
  for con in
    select conname from pg_constraint
    where conrelid = 'client_documents'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%doc_type%'
  loop
    execute format('alter table client_documents drop constraint %I', con.conname);
  end loop;
end $$;

alter table client_documents add constraint client_documents_doc_type_check
  check (doc_type in ('ine', 'curp', 'cedula_fiscal', 'acta_nacimiento', 'pago_avaluo'));

-- ─────────────────────────────────────────────
-- Liquidaciones (finanzas internas por vivienda: costo, devolución,
-- inversión, comisiones y utilidad de la sociedad). Módulo 100%
-- confidencial: a diferencia de TODAS las demás tablas de este archivo
-- (restringidas a "cualquier autenticado"), esta se restringe por RLS a
-- solo los dos correos de los socios — ni siquiera un futuro login de
-- asesor podría leerla, aunque tuviera sesión válida.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

create table if not exists liquidaciones (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references properties(id) on delete cascade,

  costo_total numeric not null default 0,
  devolucion_vendedor numeric not null default 0,
  inversion_remodelacion numeric not null default 0,
  inversion_servicios numeric not null default 0,
  captador_id uuid references advisors(id) on delete set null,
  vendedor_id uuid references advisors(id) on delete set null,

  -- Tasas capturables por liquidación (no fijas en el código): el negocio
  -- pidió poder ir ajustando el modelo mientras lo validan.
  tasa_comision_captacion numeric not null default 40,
  tasa_comision_venta numeric not null default 30,
  tasa_gastos_admin numeric not null default 10,

  usuario_actualizo text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  unique (property_id) -- una liquidación por vivienda
);

create index if not exists idx_liquidaciones_property on liquidaciones(property_id);

alter table liquidaciones enable row level security;

drop policy if exists "Solo socios manejan liquidaciones" on liquidaciones;
create policy "Solo socios manejan liquidaciones" on liquidaciones for all
  using (auth.email() in ('inmobiliaria@aclpropiedades.com', 'mh@aclpropiedades.com'))
  with check (auth.email() in ('inmobiliaria@aclpropiedades.com', 'mh@aclpropiedades.com'));

-- ─────────────────────────────────────────────
-- Integración Propiedades → Remodelaciones → Liquidación: el precio de la
-- propiedad y el total de materiales del proyecto de remodelación vinculado
-- dejan de capturarse a mano en Liquidación; se leen en vivo desde su
-- módulo de origen. Esta sección liga cada propiedad a un único proyecto de
-- remodelación (creado automáticamente al dar de alta la casa) y retira las
-- dos columnas de liquidaciones que ahora son siempre derivadas, nunca
-- capturadas ni guardadas.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

alter table remodel_projects add column if not exists property_id uuid references properties(id) on delete cascade;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'remodel_projects'::regclass and conname = 'remodel_projects_property_id_key'
  ) then
    alter table remodel_projects add constraint remodel_projects_property_id_key unique (property_id);
  end if;
end $$;

create index if not exists idx_remodel_projects_property on remodel_projects(property_id);

-- Backfill: liga cada propiedad que todavía no tenga proyecto de
-- remodelación (todas las creadas antes de esta integración) con uno nuevo.
-- Idempotente: no vuelve a insertar para propiedades que ya quedaron ligadas.
insert into remodel_projects (name, property_id, area_m2)
select p.title, p.id, p.area_m2
from properties p
where not exists (select 1 from remodel_projects r where r.property_id = p.id);

-- costo_total e inversion_remodelacion ya no se capturan ni se guardan: se
-- calculan en vivo desde properties.price y desde el proyecto de
-- remodelación vinculado (ver src/lib/liquidacion.js).
alter table liquidaciones drop column if exists costo_total;
alter table liquidaciones drop column if exists inversion_remodelacion;

-- ─────────────────────────────────────────────
-- Nuevo documento capturable para el expediente del cliente: contrato.
-- Mismo patrón que pago_avaluo — se busca y reemplaza el constraint
-- existente por su definición real, no por nombre adivinado.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

do $$
declare
  con record;
begin
  for con in
    select conname from pg_constraint
    where conrelid = 'client_documents'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%doc_type%'
  loop
    execute format('alter table client_documents drop constraint %I', con.conname);
  end loop;
end $$;

alter table client_documents add constraint client_documents_doc_type_check
  check (doc_type in ('ine', 'curp', 'cedula_fiscal', 'acta_nacimiento', 'pago_avaluo', 'contrato'));

-- ─────────────────────────────────────────────
-- Nuevo tipo de propiedad (terreno) y tipo de operación (venta/compra).
-- Casas y departamentos siguen en el listado general "/propiedades";
-- naves industriales y terrenos pasan a tener su propio apartado en el
-- sitio público (ver src/lib/format.js propertyListPath). El tipo de
-- operación es un filtro nuevo: "venta" (lo normal) vs "compra" (solicitud
-- de un comprador).
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

do $$
declare
  con record;
begin
  for con in
    select conname from pg_constraint
    where conrelid = 'properties'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%type%'
      and pg_get_constraintdef(oid) ilike '%casa%'
  loop
    execute format('alter table properties drop constraint %I', con.conname);
  end loop;
end $$;

alter table properties add constraint properties_type_check
  check (type in ('casa', 'departamento', 'nave_industrial', 'terreno'));

alter table properties add column if not exists operation_type text not null default 'venta';

alter table properties drop constraint if exists properties_operation_type_check;
alter table properties add constraint properties_operation_type_check
  check (operation_type in ('venta', 'compra'));

-- ─────────────────────────────────────────────
-- Tipos de propiedad administrables (como zonas): el admin puede agregar
-- nuevos tipos desde /admin/zonas ("Tipos de propiedad") sin tocar código.
-- `properties.type` deja de estar limitado a un enum fijo — pasa a ser
-- texto libre, igual que `properties.zone` ya lo era respecto a `zones`.
--
-- También se corrige la operación: ya no es "venta" (agencia vende) vs.
-- "compra" (solicitud de comprador) — ahora es "compra" (disponible para
-- comprar) vs. "renta" (disponible para rentar). Solo aplica en el
-- apartado general "/propiedades"; Naves Industriales y Terrenos no
-- muestran este filtro por ahora.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

create table if not exists property_types (
  id uuid primary key default gen_random_uuid(),
  key text unique not null,
  label text not null,
  created_at timestamptz not null default now()
);

alter table property_types enable row level security;

drop policy if exists "Public can read property_types" on property_types;
create policy "Public can read property_types" on property_types for select using (true);

drop policy if exists "Authenticated manage property_types" on property_types;
create policy "Authenticated manage property_types" on property_types for all
  using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');

insert into property_types (key, label) values
  ('casa', 'Casa'),
  ('departamento', 'Departamento'),
  ('nave_industrial', 'Nave Industrial'),
  ('terreno', 'Terreno')
on conflict (key) do nothing;

do $$
declare
  con record;
begin
  for con in
    select conname from pg_constraint
    where conrelid = 'properties'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%type%'
      and pg_get_constraintdef(oid) ilike '%casa%'
  loop
    execute format('alter table properties drop constraint %I', con.conname);
  end loop;
end $$;

update properties set operation_type = 'compra' where operation_type = 'venta';

alter table properties drop constraint if exists properties_operation_type_check;
alter table properties add constraint properties_operation_type_check
  check (operation_type in ('compra', 'renta'));

alter table properties alter column operation_type set default 'compra';

-- ─────────────────────────────────────────────
-- Liquidaciones: "Costo total de liquidación" deja de tomarse en automático
-- del precio de la propiedad y vuelve a ser captura manual (el precio de
-- Propiedades ahora solo se muestra como referencia informativa aparte,
-- "Precio de la propiedad", que no alimenta el cálculo). "Inversión — pago
-- de servicios" deja de capturarse como monto — ahora es un porcentaje
-- (tasa_pago_servicios) sobre la inversión en remodelación, calculado en
-- vivo (no se guarda el monto derivado, mismo criterio que las demás tasas
-- de esta tabla).
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

alter table liquidaciones add column if not exists costo_total numeric not null default 0;
alter table liquidaciones add column if not exists tasa_pago_servicios numeric not null default 10;
alter table liquidaciones drop column if exists inversion_servicios;

-- ─────────────────────────────────────────────
-- Liquidaciones: "Costo total de liquidación" deja de capturarse a mano de
-- nuevo — el usuario probó el campo manual en producción y pidió revertirlo:
-- el Resumen debe calcular siempre directo desde el precio vigente de la
-- propiedad (properties.price), sin un número aparte que se pueda
-- desincronizar. Se quita la columna por completo; el campo "Precio de la
-- propiedad" (solo lectura) es ahora la única fuente.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

alter table liquidaciones drop column if exists costo_total;

-- ─────────────────────────────────────────────
-- Liquidaciones: "Costo total de liquidación" e "Inversión — pago de
-- servicios" vuelven a ser captura manual — se quita la interpolación
-- automática de ambos. "Precio de la propiedad" se conserva como campo de
-- solo lectura aparte, ahora también visible como línea de referencia en
-- el RESUMEN, sin alimentar el cálculo.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

alter table liquidaciones add column if not exists costo_total numeric not null default 0;
alter table liquidaciones add column if not exists inversion_servicios numeric not null default 0;

-- ─────────────────────────────────────────────
-- Tres apartados nuevos capturables en el expediente de documentos del
-- cliente: carta de deslindamiento, aviso de privacidad, carta de derechos.
-- Mismo patrón que pago_avaluo/contrato — se busca y reemplaza el
-- constraint existente por su definición real, no por nombre adivinado.
-- Sin límite de imágenes por tipo, igual que los 6 tipos ya existentes:
-- client_documents ya es una fila por imagen, así que varias capturas del
-- mismo doc_type para el mismo cliente ya funcionan sin cambios adicionales.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

do $$
declare
  con record;
begin
  for con in
    select conname from pg_constraint
    where conrelid = 'client_documents'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%doc_type%'
  loop
    execute format('alter table client_documents drop constraint %I', con.conname);
  end loop;
end $$;

alter table client_documents add constraint client_documents_doc_type_check
  check (doc_type in ('ine', 'curp', 'cedula_fiscal', 'acta_nacimiento', 'pago_avaluo', 'contrato', 'carta_deslindamiento', 'aviso_privacidad', 'carta_derechos'));
alter table liquidaciones drop column if exists tasa_pago_servicios;

-- ─────────────────────────────────────────────
-- Sistema de roles y accesos del panel admin. Reemplaza la lista fija de 2
-- correos en src/lib/partners.js + la política RLS hardcodeada de
-- liquidaciones por un sistema general: `admin_roles` define nombre + qué
-- apartados otorga cada rol (editable desde /admin/roles sin tocar código
-- ni volver a correr SQL); `admin_access` asigna un rol a cada correo.
--
-- Solo quien tenga el apartado 'roles' puede crear/editar/borrar roles y
-- accesos — el mismo has_admin_section('roles') que oculta el menú también
-- es lo único que la base de datos exige para escribir aquí, así que un
-- rol nuevo al que se le dé 'roles' funciona de verdad, no solo se le
-- muestra el botón. `security definer` permite consultar admin_access/
-- admin_roles desde las políticas de esas mismas tablas sin recursión.
--
-- Nivel de protección elegido: Liquidaciones (ya era así) y Clientes (PII
-- real: INE/CURP/contraseña de portal) pasan a bloqueo real por rol a nivel
-- de base de datos. El resto de apartados (Propiedades, Asesores, Zonas,
-- Remodelaciones, Materiales, Crédito Infonavit) se siguen leyendo con
-- "cualquier autenticado" en RLS — el bloqueo por rol para esos vive solo en
-- el menú y las rutas del front, igual que ya funcionaba para casi todo el
-- sitio antes de este cambio.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

create table if not exists admin_roles (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  name text not null,
  sections text[] not null default '{}',
  created_at timestamptz not null default now()
);

create table if not exists admin_access (
  id uuid primary key default gen_random_uuid(),
  email text unique not null,
  role_id uuid not null references admin_roles(id) on delete restrict,
  created_at timestamptz not null default now()
);

create or replace function has_admin_section(section text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from admin_access aa
    join admin_roles ar on ar.id = aa.role_id
    where aa.email = auth.email()
      and section = any(ar.sections)
  );
$$;

alter table admin_roles enable row level security;
alter table admin_access enable row level security;

drop policy if exists "Authenticated read admin_roles" on admin_roles;
create policy "Authenticated read admin_roles" on admin_roles for select
  using (auth.role() = 'authenticated');

drop policy if exists "Solo admin crea admin_roles" on admin_roles;
create policy "Solo admin crea admin_roles" on admin_roles for insert
  with check (has_admin_section('roles'));

drop policy if exists "Solo admin actualiza admin_roles" on admin_roles;
create policy "Solo admin actualiza admin_roles" on admin_roles for update
  using (has_admin_section('roles')) with check (has_admin_section('roles'));

drop policy if exists "Solo admin borra admin_roles" on admin_roles;
create policy "Solo admin borra admin_roles" on admin_roles for delete
  using (has_admin_section('roles'));

drop policy if exists "Authenticated read admin_access" on admin_access;
create policy "Authenticated read admin_access" on admin_access for select
  using (auth.role() = 'authenticated');

drop policy if exists "Solo admin crea admin_access" on admin_access;
create policy "Solo admin crea admin_access" on admin_access for insert
  with check (has_admin_section('roles'));

drop policy if exists "Solo admin actualiza admin_access" on admin_access;
create policy "Solo admin actualiza admin_access" on admin_access for update
  using (has_admin_section('roles')) with check (has_admin_section('roles'));

drop policy if exists "Solo admin borra admin_access" on admin_access;
create policy "Solo admin borra admin_access" on admin_access for delete
  using (has_admin_section('roles'));

-- Roles iniciales pedidos por el negocio. sections usa las mismas claves que
-- SECTION_KEYS en src/lib/accessControl.js — un apartado nuevo se agrega ahí
-- y se le da a los roles que corresponda desde /admin/roles, no hace falta
-- volver a tocar este bloque.
insert into admin_roles (slug, name, sections)
values
  ('admin', 'Administrador', array['propiedades','asesores','zonas','clientes','remodelaciones','materiales','credito_infonavit','liquidaciones','roles']),
  ('asesores', 'Asesores', array['propiedades','clientes']),
  ('remodelaciones', 'Remodelaciones', array['remodelaciones','propiedades'])
on conflict (slug) do nothing;

insert into admin_access (email, role_id)
select seed.email, (select id from admin_roles where slug = 'admin')
from (values ('inmobiliaria@aclpropiedades.com'), ('mh@aclpropiedades.com')) as seed(email)
on conflict (email) do nothing;

-- Liquidaciones deja de depender de la lista fija de 2 correos en el código
-- — ahora es un apartado más del sistema de roles (solo 'admin' lo incluye
-- por ahora, pero se le puede dar a otro rol desde /admin/roles).
drop policy if exists "Solo socios manejan liquidaciones" on liquidaciones;
create policy "Rol con apartado liquidaciones maneja liquidaciones" on liquidaciones for all
  using (has_admin_section('liquidaciones'))
  with check (has_admin_section('liquidaciones'));

-- Clientes contiene PII real — pasa de "cualquier autenticado" a bloqueo
-- real por rol, igual que Liquidaciones.
drop policy if exists "Authenticated manage clients" on clients;
create policy "Rol con apartado clientes maneja clients" on clients for all
  using (has_admin_section('clientes')) with check (has_admin_section('clientes'));

drop policy if exists "Authenticated manage client_documents" on client_documents;
create policy "Rol con apartado clientes maneja client_documents" on client_documents for all
  using (has_admin_section('clientes')) with check (has_admin_section('clientes'));

drop policy if exists "Authenticated manage perfilamientos" on perfilamientos;
create policy "Rol con apartado clientes maneja perfilamientos" on perfilamientos for all
  using (has_admin_section('clientes')) with check (has_admin_section('clientes'));

drop policy if exists "Authenticated manage perfilamientos_comprador" on perfilamientos_comprador;
create policy "Rol con apartado clientes maneja perfilamientos_comprador" on perfilamientos_comprador for all
  using (has_admin_section('clientes')) with check (has_admin_section('clientes'));

drop policy if exists "Authenticated can view client documents" on storage.objects;
create policy "Rol con apartado clientes ve documentos" on storage.objects
  for select using (bucket_id = 'client-documents' and has_admin_section('clientes'));

drop policy if exists "Authenticated can upload client documents" on storage.objects;
create policy "Rol con apartado clientes sube documentos" on storage.objects
  for insert with check (bucket_id = 'client-documents' and has_admin_section('clientes'));

-- Especificaciones mínimas de publicidad inmobiliaria (NOM-247-SE-2021,
-- numeral 5): colindancias, instalaciones de servicios, acabados y
-- sistema constructivo. Opcionales — se capturan desde el formulario de
-- Propiedades y solo se muestran en la ficha pública si están llenas.
alter table properties add column if not exists colindancias text;
alter table properties add column if not exists servicios text;
alter table properties add column if not exists acabados text;
alter table properties add column if not exists sistema_constructivo text;

-- Especificaciones propias de Naves Industriales — Naves Industriales pasa
-- a tener su propio apartado en el admin (separado de Propiedades), con
-- estos campos extra además de los genéricos (área, precio, estacionamientos,
-- etc.) que ya comparte con casa/departamento/terreno. Todo opcional.
alter table properties add column if not exists techumbre text;
alter table properties add column if not exists condicion_propiedad text;
alter table properties add column if not exists estatus_construccion text;
alter table properties add column if not exists altura_libre numeric;
alter table properties add column if not exists anio_construccion int;
alter table properties add column if not exists area_minima_divisible numeric;
alter table properties add column if not exists area_oficina numeric;
alter table properties add column if not exists luz_natural_pct numeric;
alter table properties add column if not exists sistema_contra_incendios text;
alter table properties add column if not exists tipo_seguridad text;
alter table properties add column if not exists andenes_carga int;
alter table properties add column if not exists rampas_vehiculares int;
alter table properties add column if not exists mantenimiento_pct numeric;

drop policy if exists "Authenticated can delete client documents" on storage.objects;
create policy "Rol con apartado clientes borra documentos" on storage.objects
  for delete using (bucket_id = 'client-documents' and has_admin_section('clientes'));

-- ─────────────────────────────────────────────
-- Bitácora de progreso de remodelación: fotos de avance de obra y de
-- recibos, "tipo notas" — botón "Progreso" en /admin/remodelaciones.
-- Mismo patrón que client_documents (una fila por foto, sin límite por
-- tipo), pero con nota de texto opcional y sin el flujo de validación de
-- calidad de cámara (son fotos de sitio/recibos, no documentos de
-- identidad). Mismo nivel de seguridad que remodel_projects
-- (authenticated, no has_admin_section) — remodelaciones no está entre los
-- apartados con enforcement real en DB, y esta tabla es hija de esa.
-- ─────────────────────────────────────────────

create table if not exists remodel_progress_entries (
  id uuid primary key default gen_random_uuid(),
  remodel_project_id uuid not null references remodel_projects(id) on delete cascade,
  entry_type text not null check (entry_type in ('avance', 'recibo')),
  file_path text not null,
  note text,
  created_at timestamptz not null default now()
);

create index if not exists idx_remodel_progress_project on remodel_progress_entries(remodel_project_id);

alter table remodel_progress_entries enable row level security;

drop policy if exists "Authenticated manage remodel_progress_entries" on remodel_progress_entries;
create policy "Authenticated manage remodel_progress_entries" on remodel_progress_entries for all
  using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');

-- Bucket PRIVADO (a diferencia de property-images/advisor-photos)
insert into storage.buckets (id, name, public)
values ('remodel-progress', 'remodel-progress', false)
on conflict (id) do nothing;

drop policy if exists "Authenticated can view remodel progress photos" on storage.objects;
create policy "Authenticated can view remodel progress photos" on storage.objects
  for select using (bucket_id = 'remodel-progress' and auth.role() = 'authenticated');

drop policy if exists "Authenticated can upload remodel progress photos" on storage.objects;
create policy "Authenticated can upload remodel progress photos" on storage.objects
  for insert with check (bucket_id = 'remodel-progress' and auth.role() = 'authenticated');

drop policy if exists "Authenticated can delete remodel progress photos" on storage.objects;
create policy "Authenticated can delete remodel progress photos" on storage.objects
  for delete using (bucket_id = 'remodel-progress' and auth.role() = 'authenticated');

-- Naves Industriales pasa a tener su propio apartado ("naves_industriales")
-- en el sistema de roles, separado de "propiedades" — hasta ahora
-- compartían la misma llave, así que no se podían otorgar por separado
-- (el checkbox de Naves Industriales no aparecía en /admin/roles). No hay
-- cambio de RLS: la tabla properties sigue en auth.role() = 'authenticated'
-- para ambos apartados, igual que antes — esto es solo gating de UI/rutas.
-- Para no dejar a nadie sin el acceso que ya tenía, cualquier rol que hoy
-- incluya "propiedades" recibe también "naves_industriales" automáticamente;
-- de ahí en adelante se pueden otorgar por separado desde /admin/roles.
update admin_roles
set sections = array_append(sections, 'naves_industriales')
where 'propiedades' = any(sections) and not ('naves_industriales' = any(sections));

-- ─────────────────────────────────────────────
-- Videos de propiedad: se suben como archivo desde el admin (igual que las
-- fotos), varios por propiedad. Bucket separado de property-images porque
-- los videos pesan mucho más — aquí sí se fija un límite de tamaño y de
-- tipo de archivo a nivel de bucket, algo que property-images/advisor-photos
-- nunca tuvieron.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

alter table properties add column if not exists videos text[] not null default '{}';

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('property-videos', 'property-videos', true, 104857600, array['video/mp4', 'video/webm', 'video/ogg', 'video/quicktime'])
on conflict (id) do update set file_size_limit = 104857600, allowed_mime_types = array['video/mp4', 'video/webm', 'video/ogg', 'video/quicktime'];

drop policy if exists "Public can view property videos" on storage.objects;
create policy "Public can view property videos" on storage.objects
  for select using (bucket_id = 'property-videos');

drop policy if exists "Authenticated can upload property videos" on storage.objects;
create policy "Authenticated can upload property videos" on storage.objects
  for insert with check (bucket_id = 'property-videos' and auth.role() = 'authenticated');

drop policy if exists "Authenticated can delete property videos" on storage.objects;
create policy "Authenticated can delete property videos" on storage.objects
  for delete using (bucket_id = 'property-videos' and auth.role() = 'authenticated');

-- ─────────────────────────────────────────────
-- Tipo de nave industrial (A / B) — solo aplica a properties.type =
-- 'nave_industrial', pero se deja como columna libre (sin check
-- constraint contra el tipo) para no tener que tocar SQL otra vez si el
-- negocio agrega una clasificación C/D más adelante; la UI ya solo
-- ofrece A/B por ahora.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

alter table properties add column if not exists tipo_nave text;

-- ─────────────────────────────────────────────
-- Catálogo de mano de obra: apartado nuevo dentro de Materiales, separado
-- de materials_catalog porque no es un material físico con doble precio
-- (propio/externo) — es un concepto de trabajo con un solo precio por
-- unidad (m², ml, pieza, etc., capturado libremente en `unidad`).
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

create table if not exists labor_catalog (
  id uuid primary key default gen_random_uuid(),
  concepto text not null,
  unidad text,
  precio_unitario numeric,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table labor_catalog enable row level security;

drop policy if exists "Authenticated manage labor_catalog" on labor_catalog;
create policy "Authenticated manage labor_catalog" on labor_catalog for all
  using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');

-- ─────────────────────────────────────────────
-- Nuevo apartado "documentos_legales" (descargar Aviso de Privacidad y
-- Carta de Derechos en PDF membretado). No hay tabla nueva ni cambio de
-- RLS que hacer — el contenido sale de i18n, no de la base de datos — así
-- que aquí solo se le da el apartado al rol 'admin' por default; el
-- negocio puede dárselo a otro rol desde /admin/roles si hace falta.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

update admin_roles
set sections = array_append(sections, 'documentos_legales')
where slug = 'admin' and not ('documentos_legales' = any(sections));

-- ─────────────────────────────────────────────
-- Los tipos de propiedad (property_types) ahora se pueden activar/
-- desactivar desde /admin/zonas — un tipo inactivo se oculta del menú
-- (si tiene apartado propio, como Naves Industriales/Terrenos), se
-- muestra como "Próximamente" en el inicio, y su página dedicada
-- muestra el mismo aviso en vez del listado vacío. También se le puede
-- poner una imagen propia (se usa en las tarjetas de categoría del
-- inicio y, para Naves Industriales, en el panel del selector de arriba
-- del todo) — se sube al bucket property-images que ya existe, no hace
-- falta un bucket nuevo.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

alter table property_types add column if not exists active boolean not null default true;
alter table property_types add column if not exists image_url text;

-- ─────────────────────────────────────────────
-- Agenda por asesor: cada asesor ve solo sus propias citas; un correo con
-- el apartado 'agenda' pero SIN asesor vinculado (admin_access.advisor_id
-- null) ve las de todos — así "administración" no es un rol especial, es
-- simplemente un acceso al que no se le vinculó ningún asesor. Vincular un
-- correo a un asesor se hace desde /admin/roles (nueva columna "Asesor" en
-- la tabla de accesos).
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

alter table admin_access add column if not exists advisor_id uuid references advisors(id) on delete set null;

create table if not exists agenda_citas (
  id uuid primary key default gen_random_uuid(),
  advisor_id uuid not null references advisors(id) on delete cascade,
  client_id uuid references clients(id) on delete set null,
  titulo text not null,
  fecha date not null,
  hora time,
  actividades text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists agenda_expedientes (
  id uuid primary key default gen_random_uuid(),
  cita_id uuid not null references agenda_citas(id) on delete cascade,
  file_path text not null,
  file_name text,
  created_at timestamptz not null default now()
);

create index if not exists idx_agenda_citas_advisor on agenda_citas(advisor_id);
create index if not exists idx_agenda_citas_fecha on agenda_citas(fecha);
create index if not exists idx_agenda_expedientes_cita on agenda_expedientes(cita_id);

alter table agenda_citas enable row level security;
alter table agenda_expedientes enable row level security;

-- security definer, mismo motivo que has_admin_section: consultar
-- admin_access desde las políticas de agenda_citas sin recursión.
create or replace function my_advisor_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select advisor_id from admin_access where email = auth.email();
$$;

drop policy if exists "Ver citas propias o todas con agenda" on agenda_citas;
create policy "Ver citas propias o todas con agenda" on agenda_citas for select
  using (has_admin_section('agenda') and (my_advisor_id() is null or my_advisor_id() = advisor_id));

drop policy if exists "Crear citas propias o todas con agenda" on agenda_citas;
create policy "Crear citas propias o todas con agenda" on agenda_citas for insert
  with check (has_admin_section('agenda') and (my_advisor_id() is null or my_advisor_id() = advisor_id));

drop policy if exists "Editar citas propias o todas con agenda" on agenda_citas;
create policy "Editar citas propias o todas con agenda" on agenda_citas for update
  using (has_admin_section('agenda') and (my_advisor_id() is null or my_advisor_id() = advisor_id))
  with check (has_admin_section('agenda') and (my_advisor_id() is null or my_advisor_id() = advisor_id));

drop policy if exists "Borrar citas propias o todas con agenda" on agenda_citas;
create policy "Borrar citas propias o todas con agenda" on agenda_citas for delete
  using (has_admin_section('agenda') and (my_advisor_id() is null or my_advisor_id() = advisor_id));

drop policy if exists "Gestionar expedientes de citas propias o todas" on agenda_expedientes;
create policy "Gestionar expedientes de citas propias o todas" on agenda_expedientes for all
  using (
    has_admin_section('agenda') and exists (
      select 1 from agenda_citas c
      where c.id = agenda_expedientes.cita_id
        and (my_advisor_id() is null or my_advisor_id() = c.advisor_id)
    )
  )
  with check (
    has_admin_section('agenda') and exists (
      select 1 from agenda_citas c
      where c.id = agenda_expedientes.cita_id
        and (my_advisor_id() is null or my_advisor_id() = c.advisor_id)
    )
  );

-- Bucket PRIVADO, mismo patrón que client-documents/remodel-progress. Sin
-- aislamiento por asesor a nivel de Storage (igual que client-documents):
-- cualquier correo con el apartado 'agenda' puede leer/subir cualquier
-- objeto del bucket — el aislamiento real de "solo mis citas" vive en las
-- políticas de agenda_citas/agenda_expedientes de arriba, no aquí.
insert into storage.buckets (id, name, public)
values ('agenda-expedientes', 'agenda-expedientes', false)
on conflict (id) do nothing;

drop policy if exists "Rol con apartado agenda ve expedientes" on storage.objects;
create policy "Rol con apartado agenda ve expedientes" on storage.objects
  for select using (bucket_id = 'agenda-expedientes' and has_admin_section('agenda'));

drop policy if exists "Rol con apartado agenda sube expedientes" on storage.objects;
create policy "Rol con apartado agenda sube expedientes" on storage.objects
  for insert with check (bucket_id = 'agenda-expedientes' and has_admin_section('agenda'));

drop policy if exists "Rol con apartado agenda borra expedientes" on storage.objects;
create policy "Rol con apartado agenda borra expedientes" on storage.objects
  for delete using (bucket_id = 'agenda-expedientes' and has_admin_section('agenda'));

update admin_roles
set sections = array_append(sections, 'agenda')
where slug in ('admin', 'asesores') and not ('agenda' = any(sections));

-- ─────────────────────────────────────────────
-- Buscador de propiedades: amenidades administrables, filtro de
-- recámaras/baños/estacionamiento (las columnas ya existían, solo faltaba
-- conectarlas), orden de resultados, y código corto de referencia
-- (ACL-1001, ACL-1002, ...) para compartir/buscar sin exponer el UUID.
-- amenities_catalog usa el mismo shape que property_types (id/key/label/
-- active) — se administra desde /admin/zonas, apartado "zonas" (no se
-- crea un apartado nuevo solo para esto).
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

create table if not exists amenities_catalog (
  id uuid primary key default gen_random_uuid(),
  key text unique not null,
  label text not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

alter table amenities_catalog enable row level security;

drop policy if exists "Public can read amenities_catalog" on amenities_catalog;
create policy "Public can read amenities_catalog" on amenities_catalog for select using (true);

-- Mismo nivel que property_types/zones (authenticated, no has_admin_section):
-- "zonas" nunca pasó al bloqueo real por rol, solo property_types y agenda
-- lo tienen — amenidades vive en esa misma página, mismo criterio.
drop policy if exists "Authenticated manage amenities_catalog" on amenities_catalog;
create policy "Authenticated manage amenities_catalog" on amenities_catalog for all
  using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');

insert into amenities_catalog (key, label) values
  ('alberca', 'Alberca'),
  ('seguridad_24h', 'Seguridad 24h'),
  ('acepta_mascotas', 'Acepta mascotas'),
  ('amueblado', 'Amueblado'),
  ('estacionamiento_techado', 'Estacionamiento techado'),
  ('area_comun', 'Área común / jardín'),
  ('aire_acondicionado', 'Aire acondicionado'),
  ('bodega', 'Bodega')
on conflict (key) do nothing;

alter table properties add column if not exists amenities text[] not null default '{}';
create index if not exists idx_properties_amenities on properties using gin(amenities);

alter table properties add column if not exists updated_at timestamptz not null default now();

create sequence if not exists properties_code_seq start 1001;

alter table properties add column if not exists code text;

create or replace function set_property_code()
returns trigger
language plpgsql
as $$
begin
  if new.code is null then
    new.code := 'ACL-' || nextval('properties_code_seq');
  end if;
  return new;
end;
$$;

drop trigger if exists trg_set_property_code on properties;
create trigger trg_set_property_code
before insert on properties
for each row execute function set_property_code();

-- Backfill de filas existentes sin código (no-op en una base ya migrada).
update properties set code = 'ACL-' || nextval('properties_code_seq') where code is null;

alter table properties alter column code set not null;
create unique index if not exists idx_properties_code on properties(code);

-- ─────────────────────────────────────────────
-- Avisos de agenda por WhatsApp: resumen matutino (7am hora de México) y
-- recordatorio 30 min antes de cada cita, vía dos Edge Functions
-- (supabase/functions/agenda-resumen-diario, agenda-recordatorio-30min)
-- disparadas por pg_cron. Las credenciales reales (URL del proyecto,
-- llave pública, y el secreto que autoriza al cron a llamar las
-- funciones) NO van en este archivo — este repo es público en GitHub. Se
-- guardan aparte en Supabase Vault con un bloque que Claude te entrega
-- fuera de este archivo, para correr una sola vez.
-- (bloque re-ejecutable: cron.schedule con un nombre que ya existe
-- actualiza ese job en vez de duplicarlo)
-- ─────────────────────────────────────────────

create extension if not exists pg_cron;
create extension if not exists pg_net;

alter table agenda_citas add column if not exists reminder_sent_at timestamptz;

create table if not exists agenda_resumenes_enviados (
  advisor_id uuid not null references advisors(id) on delete cascade,
  fecha date not null,
  created_at timestamptz not null default now(),
  primary key (advisor_id, fecha)
);

alter table agenda_resumenes_enviados enable row level security;

drop policy if exists "Rol con apartado agenda lee resumenes enviados" on agenda_resumenes_enviados;
create policy "Rol con apartado agenda lee resumenes enviados" on agenda_resumenes_enviados for select
  using (has_admin_section('agenda'));

select cron.schedule(
  'agenda-resumen-diario',
  '0 13 * * *', -- 7:00am hora de México (UTC-6 fijo, sin horario de verano)
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/agenda-resumen-diario',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'publishable_key'),
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'agenda_cron_secret')
    ),
    body := '{}'::jsonb
  );
  $$
);

select cron.schedule(
  'agenda-recordatorio-30min',
  '*/5 * * * *',
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/agenda-recordatorio-30min',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'publishable_key'),
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'agenda_cron_secret')
    ),
    body := '{}'::jsonb
  );
  $$
);

-- ─────────────────────────────────────────────
-- Bandeja de "Mensajes de contacto" en el admin (/admin/mensajes). Hasta
-- ahora contact_messages solo se podía insertar (público) y leer
-- (cualquier autenticado) — no había forma de marcarlos como atendidos ni
-- borrarlos. Se agrega un estado simple (nuevo/atendido, no un historial)
-- y las políticas de update/delete que faltaban, al mismo nivel de
-- confianza que ya tenía el select ('authenticated', sin has_admin_section
-- — mismo criterio que Propiedades/Zonas: no hay RFC/CURP/dinero aquí,
-- solo nombre/correo/teléfono/mensaje de quien llenó el formulario público).
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

alter table contact_messages add column if not exists status text not null default 'nuevo';

drop policy if exists "Authenticated update contact messages" on contact_messages;
create policy "Authenticated update contact messages" on contact_messages for update
  using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');

drop policy if exists "Authenticated delete contact messages" on contact_messages;
create policy "Authenticated delete contact messages" on contact_messages for delete
  using (auth.role() = 'authenticated');

update admin_roles
set sections = array_append(sections, 'mensajes')
where slug = 'admin' and not ('mensajes' = any(sections));

-- ─────────────────────────────────────────────
-- Aviso por WhatsApp cuando llega un mensaje de contacto nuevo. A
-- diferencia de los avisos de Agenda (pg_cron, corren en una ventana de
-- tiempo), este es por evento: un trigger after insert en
-- contact_messages llama a la función mensaje-contacto-whatsapp una sola
-- vez por mensaje, sin necesidad de reclamo/dedup. security definer para
-- que corra con los permisos del dueño de la función (no los del rol
-- 'anon' que hizo el insert público) al leer vault.decrypted_secrets —
-- mismo motivo por el que has_admin_section()/my_advisor_id() son
-- security definer. Reusa el mismo secreto compartido que ya protege las
-- funciones de Agenda (vault 'agenda_cron_secret' ↔ función CRON_SECRET) —
-- no hace falta un secreto nuevo para esto.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

create or replace function notify_new_contact_message() returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/mensaje-contacto-whatsapp',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'publishable_key'),
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'agenda_cron_secret')
    ),
    body := jsonb_build_object('name', new.name, 'phone', new.phone, 'message', new.message)
  );
  return new;
end;
$$;

drop trigger if exists trg_notify_new_contact_message on contact_messages;
create trigger trg_notify_new_contact_message
after insert on contact_messages
for each row execute function notify_new_contact_message();

-- ─────────────────────────────────────────────
-- Testimonios administrables (/admin/testimonios) + sección de confianza
-- en el inicio ("Lo que dicen nuestros clientes"). A diferencia de
-- zonas/tipos de propiedad/amenidades (que son taxonomía de propiedades y
-- comparten el apartado "zonas"), esto es contenido de marketing —
-- distinto lo suficiente como para tener su propio apartado, mismo
-- criterio que se usó para "documentos_legales". Mismo nivel de RLS que
-- amenities_catalog: público puede leer todo (el filtro de "activo" para
-- el sitio público se hace en el cliente, no en RLS), autenticado
-- administra todo.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

create table if not exists testimonials (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  role text,
  quote text not null,
  rating integer not null default 5 check (rating between 1 and 5),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

alter table testimonials enable row level security;

drop policy if exists "Public can read testimonials" on testimonials;
create policy "Public can read testimonials" on testimonials for select using (true);

drop policy if exists "Authenticated manage testimonials" on testimonials;
create policy "Authenticated manage testimonials" on testimonials for all
  using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');

update admin_roles
set sections = array_append(sections, 'testimonios')
where slug = 'admin' and not ('testimonios' = any(sections));

-- ─────────────────────────────────────────────
-- Historial de cambios de precio/estatus por propiedad (botón "Historial"
-- en /admin/propiedades y /admin/naves-industriales). Se registra con un
-- trigger after update en properties, no desde el código del admin — así
-- queda capturado sin importar qué pantalla hizo el cambio, y no se puede
-- omitir por accidente. security definer + auth.email() por el mismo
-- motivo que has_admin_section()/my_advisor_id(): adentro del trigger
-- necesita insertar en property_changes aunque quien hizo el update no
-- tenga permiso de insert ahí directamente (no hay política de insert
-- para 'authenticated' a propósito, así el historial no se puede editar
-- ni borrar desde la app, solo lo escribe el trigger).
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

create table if not exists property_changes (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references properties(id) on delete cascade,
  changed_by text,
  field text not null,
  old_value text,
  new_value text,
  created_at timestamptz not null default now()
);

create index if not exists idx_property_changes_property on property_changes(property_id);

alter table property_changes enable row level security;

drop policy if exists "Authenticated read property_changes" on property_changes;
create policy "Authenticated read property_changes" on property_changes for select
  using (auth.role() = 'authenticated');

create or replace function log_property_changes() returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  actor text := auth.email();
begin
  if new.price is distinct from old.price then
    insert into property_changes (property_id, changed_by, field, old_value, new_value)
    values (new.id, actor, 'price', old.price::text, new.price::text);
  end if;
  if new.status is distinct from old.status then
    insert into property_changes (property_id, changed_by, field, old_value, new_value)
    values (new.id, actor, 'status', old.status, new.status);
  end if;
  return new;
end;
$$;

drop trigger if exists trg_log_property_changes on properties;
create trigger trg_log_property_changes
after update on properties
for each row execute function log_property_changes();

-- ─────────────────────────────────────────────
-- Asesor "oculto" del listado público de /nosotros (2026-09-14)
-- Algunos registros de `advisors` (ej. "ACL Propiedades") existen solo
-- como contacto de respaldo para propiedades sin un agente asignado, no
-- como un integrante real del equipo — antes aparecían igual en la
-- tarjeta de /nosotros. `show_in_team` deja seguir usándolos como asesor
-- de una propiedad sin tocar nada más; solo controla si salen listados
-- en la página pública. Default true para no ocultar a nadie que ya
-- estaba visible.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

alter table advisors add column if not exists show_in_team boolean not null default true;

-- ─────────────────────────────────────────────
-- Expediente conjunto para 2 clientes (2026-09-14)
-- Caso real: una pareja que junta su crédito INFONAVIT y aplica como
-- 2 acreditados — cada quien sigue siendo su propio registro en
-- `clients` (su propio perfilamiento, sus propios documentos, cada uno
-- con su propia clave de portal), pero se necesita verlos juntos en
-- una sola pantalla en vez de brincar entre dos fichas separadas.
-- `client_links` es una tabla de relación simple (un par por fila, no
-- se fusiona ningún dato) — mismo nivel de RLS que `clients` porque
-- expone qué 2 personas están vinculadas, que es información sensible
-- del mismo tipo que el resto del expediente del cliente.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

create table if not exists client_links (
  id uuid primary key default gen_random_uuid(),
  client_a_id uuid not null references clients(id) on delete cascade,
  client_b_id uuid not null references clients(id) on delete cascade,
  label text,
  created_at timestamptz not null default now(),
  check (client_a_id <> client_b_id)
);

create index if not exists idx_client_links_a on client_links(client_a_id);
create index if not exists idx_client_links_b on client_links(client_b_id);

alter table client_links enable row level security;

drop policy if exists "Rol con apartado clientes maneja client_links" on client_links;
create policy "Rol con apartado clientes maneja client_links" on client_links for all
  using (has_admin_section('clientes')) with check (has_admin_section('clientes'));

-- ─────────────────────────────────────────────
-- Documentos del expediente para avalúos (2026-09-15)
-- El avalúo se entrega con un expediente armado: del comprador la
-- solicitud de avalúo + identificación, y del vendedor los documentos del
-- inmueble (escrituras, predial, agua, luz) + su identificación. Los
-- 5 tipos nuevos son: solicitud_avaluo, escrituras, predial, agua, luz.
-- El RFC NO es un tipo nuevo: es `cedula_fiscal`, que ya existía (la
-- cédula de identificación fiscal es el documento del RFC) y solo cambia
-- su etiqueta en la interfaz.
-- Mismo patrón que pago_avaluo/contrato — se busca y reemplaza el
-- constraint existente por su definición real, no por nombre adivinado.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

do $$
declare
  con record;
begin
  for con in
    select conname from pg_constraint
    where conrelid = 'client_documents'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%doc_type%'
  loop
    execute format('alter table client_documents drop constraint %I', con.conname);
  end loop;
end $$;

alter table client_documents add constraint client_documents_doc_type_check
  check (doc_type in ('ine', 'curp', 'cedula_fiscal', 'acta_nacimiento', 'pago_avaluo', 'contrato', 'carta_deslindamiento', 'aviso_privacidad', 'carta_derechos', 'solicitud_avaluo', 'escrituras', 'predial', 'agua', 'luz'));

-- ─────────────────────────────────────────────
-- Cada solicitud del sitio llega al asesor de esa propiedad
-- (2026-09-17). Hasta ahora un contact_message no sabía de qué propiedad
-- venía: el título iba dentro del texto y el aviso por WhatsApp llegaba
-- siempre a los mismos números de oficina. Se agrega property_id (lo
-- llenan la tarjeta "¿Te interesa esta propiedad?" y "Agendar visita" de
-- la ficha pública; los mensajes del formulario de Contacto lo dejan en
-- null a propósito, son generales).
--
-- El asesor NO se copia en una columna: se deriva de property_advisors al
-- momento de leer/avisar. Si mañana se reasigna la propiedad, el mensaje
-- viejo apunta a quien la lleva hoy, que es a quien hay que buscar para
-- darle seguimiento. `on delete set null` conserva el mensaje aunque se
-- borre la propiedad (perder el dato de contacto de un interesado sería
-- peor que perder el vínculo).
--
-- Quién VE qué no cambia: cualquier correo con el apartado 'mensajes'
-- sigue viendo la bandeja completa (decisión explícita del negocio) — la
-- columna "Propiedad / asesor" y el filtro por asesor de /admin/mensajes
-- son de UI, no de RLS. Si algún día se quiere aislar de verdad por
-- asesor, el patrón a copiar es el de agenda_citas (my_advisor_id()).
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

alter table contact_messages add column if not exists property_id uuid references properties(id) on delete set null;

create index if not exists idx_contact_messages_property on contact_messages(property_id);

-- Mismo trigger de siempre, pero ahora resuelve los teléfonos de los
-- asesores de la propiedad y se los pasa a la función en el body. Se hace
-- aquí (y no dentro de la Edge Function) porque el trigger ya está en la
-- base con permisos para leerlo, y así la función sigue sin consultar
-- Supabase. Prefiere el WhatsApp del asesor sobre su teléfono normal,
-- ignora asesores inactivos y a los que no tienen ningún número.
create or replace function notify_new_contact_message() returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  advisor_phones jsonb := '[]'::jsonb;
begin
  if new.property_id is not null then
    select coalesce(jsonb_agg(numero), '[]'::jsonb) into advisor_phones
    from (
      select coalesce(nullif(btrim(a.whatsapp), ''), nullif(btrim(a.phone), '')) as numero
      from property_advisors pa
      join advisors a on a.id = pa.advisor_id
      where pa.property_id = new.property_id
        and a.active
    ) s
    where numero is not null;
  end if;

  perform net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/mensaje-contacto-whatsapp',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'publishable_key'),
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'agenda_cron_secret')
    ),
    body := jsonb_build_object(
      'name', new.name,
      'phone', new.phone,
      'message', new.message,
      'advisorPhones', advisor_phones
    )
  );
  return new;
end;
$$;

-- ─────────────────────────────────────────────
-- Datos del expediente pegados al cliente (2026-09-17)
-- Al comprador se le piden NSS, contraseña del portal de crédito y 2
-- referencias personales (nombre, teléfono, correo y dirección); al
-- vendedor, el número de crédito con el que paga el inmueble que vende.
-- Estos datos ya se capturaban en el perfilamiento y se siguen capturando
-- ahí: a petición explícita del negocio se piden en los dos lados, cada
-- pantalla con su propia copia. En `clients` viven para que el expediente
-- para avalúos pueda imprimir la hoja de datos sin depender de que exista
-- un perfilamiento. La contraseña queda en texto plano igual que en
-- perfilamientos_comprador — mismo riesgo aceptado, ver README.
-- Además se completan las referencias del perfilamiento del comprador
-- (antes solo nombre y teléfono) y se agrega el número de crédito al
-- perfilamiento del vendedor.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

alter table clients add column if not exists nss text;
alter table clients add column if not exists contrasena_portal text;
alter table clients add column if not exists numero_credito text;
alter table clients add column if not exists referencia1_nombre text;
alter table clients add column if not exists referencia1_telefono text;
alter table clients add column if not exists referencia1_correo text;
alter table clients add column if not exists referencia1_direccion text;
alter table clients add column if not exists referencia2_nombre text;
alter table clients add column if not exists referencia2_telefono text;
alter table clients add column if not exists referencia2_correo text;
alter table clients add column if not exists referencia2_direccion text;

alter table perfilamientos_comprador add column if not exists referencia1_correo text;
alter table perfilamientos_comprador add column if not exists referencia1_direccion text;
alter table perfilamientos_comprador add column if not exists referencia2_correo text;
alter table perfilamientos_comprador add column if not exists referencia2_direccion text;

alter table perfilamientos add column if not exists numero_credito text;

-- ─────────────────────────────────────────────
-- Datos de la empresa del comprador en el cliente (2026-09-17)
-- El trámite de crédito pide comprobar la relación laboral: razón social,
-- registro patronal y número de la empresa. Ya se capturaban en el
-- perfilamiento del comprador (mismas llaves) y ahora también van pegados
-- al cliente, para que la hoja de datos del expediente para avalúos los
-- imprima sin depender de que exista un perfilamiento.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

alter table clients add column if not exists razon_social text;
alter table clients add column if not exists registro_patronal text;
alter table clients add column if not exists tel_empresa text;

-- ─────────────────────────────────────────────
-- Cuenta bancaria del vendedor (2026-09-17)
-- Documento nuevo capturable solo en el expediente del vendedor: el estado
-- de cuenta/carátula donde se le deposita el pago de la operación. No entra
-- en el PDF del expediente para avalúos (ese orden lo define el valuador y
-- la cuenta es para el cobro, no para el avalúo), pero se puede ver y
-- descargar como cualquier otro documento del cliente.
-- Mismo patrón que los tipos anteriores — se busca y reemplaza el constraint
-- existente por su definición real, no por nombre adivinado.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

do $$
declare
  con record;
begin
  for con in
    select conname from pg_constraint
    where conrelid = 'client_documents'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%doc_type%'
  loop
    execute format('alter table client_documents drop constraint %I', con.conname);
  end loop;
end $$;

alter table client_documents add constraint client_documents_doc_type_check
  check (doc_type in ('ine', 'curp', 'cedula_fiscal', 'acta_nacimiento', 'pago_avaluo', 'contrato', 'carta_deslindamiento', 'aviso_privacidad', 'carta_derechos', 'solicitud_avaluo', 'escrituras', 'predial', 'agua', 'luz', 'cuenta_bancaria'));

-- ─────────────────────────────────────────────
-- Ventas y reportes (2026-09-18) — uso interno, NO público
-- `ventas` registra quién vendió cada propiedad y en qué fecha (una por
-- propiedad). Vive en su propia tabla y NO como columnas de `properties` a
-- propósito: `properties` es legible por cualquiera con la anon key (el sitio
-- público la consulta directo), y quién vendió/cuándo es dato interno del
-- negocio. Se protege igual que Clientes/Liquidaciones: RLS con
-- has_admin_section('reportes'), no solo ocultando el menú.
-- Las ganancias NO se guardan aquí: se calculan al vuelo con las
-- liquidaciones existentes (mismo cálculo que la pantalla de Utilidad).
-- La casa que ya estaba marcada "vendida" antes de esto no trae registro:
-- aparece en "Pendientes de registrar" dentro de /admin/reportes.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

create table if not exists ventas (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references properties(id) on delete cascade,
  advisor_id uuid references advisors(id) on delete set null,
  fecha_venta date not null,
  usuario_registro text,
  created_at timestamptz not null default now(),
  unique (property_id) -- una venta por propiedad
);

create index if not exists idx_ventas_advisor on ventas(advisor_id);
create index if not exists idx_ventas_fecha on ventas(fecha_venta);

alter table ventas enable row level security;

drop policy if exists "Rol con apartado reportes maneja ventas" on ventas;
create policy "Rol con apartado reportes maneja ventas" on ventas for all
  using (has_admin_section('reportes'))
  with check (has_admin_section('reportes'));

update admin_roles
set sections = array_append(sections, 'reportes')
where slug = 'admin' and not ('reportes' = any(sections));

-- ─────────────────────────────────────────────
-- Bitácora y gastos por propiedad (2026-09-18) — uso interno, NO público
-- `property_log`: una fila por entrada de la bitácora de una casa — una
-- `nota` (evento, sin dinero) o un `gasto` (fecha, categoría, concepto,
-- monto y, idealmente, un comprobante adjunto: foto o PDF de un ticket,
-- recibo o factura). Solo los gastos suman.
-- `property_budgets`: presupuesto propio de cada casa (un monto), contra el
-- que se compara TODO lo gastado. Va en su tabla y no como columna de
-- `properties` porque `properties` es legible con la anon key (el sitio
-- público la consulta directo) y el presupuesto es dato interno.
-- Los comprobantes van a un bucket PRIVADO (`property-log-files`): traen
-- números de cuenta y domicilio; se ven solo con URL firmada.
-- Todo se protege con has_admin_section('bitacora') — RLS en las tablas y en
-- el bucket, no solo ocultando el menú. Los gastos también los lee la
-- pantalla de Utilidad (línea "Gastos con comprobante"): quien tenga
-- 'liquidaciones' pero no 'bitacora' recibe 0 filas y su Utilidad simplemente
-- no los resta.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

create table if not exists property_log (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references properties(id) on delete cascade,
  kind text not null check (kind in ('nota', 'gasto')),
  entry_date date not null,
  categoria text, -- libre a propósito (predial, agua, luz, gas, mantenimiento, remodelacion, tramites, otro...): agregar una no requiere SQL
  concepto text,
  descripcion text,
  monto numeric check (monto is null or monto >= 0),
  file_path text,
  file_name text,
  file_type text,
  created_by text,
  created_at timestamptz not null default now(),
  -- un gasto siempre trae monto > 0, categoría y concepto; una nota, su texto
  check (kind <> 'gasto' or (monto is not null and monto > 0 and concepto is not null and categoria is not null)),
  check (kind <> 'nota' or descripcion is not null)
);

create index if not exists idx_property_log_property on property_log(property_id, entry_date);

alter table property_log enable row level security;

drop policy if exists "Rol con apartado bitacora maneja property_log" on property_log;
create policy "Rol con apartado bitacora maneja property_log" on property_log for all
  using (has_admin_section('bitacora'))
  with check (has_admin_section('bitacora'));

create table if not exists property_budgets (
  property_id uuid primary key references properties(id) on delete cascade,
  monto numeric not null default 0 check (monto >= 0),
  usuario_actualizo text,
  updated_at timestamptz not null default now()
);

alter table property_budgets enable row level security;

drop policy if exists "Rol con apartado bitacora maneja property_budgets" on property_budgets;
create policy "Rol con apartado bitacora maneja property_budgets" on property_budgets for all
  using (has_admin_section('bitacora'))
  with check (has_admin_section('bitacora'));

-- 20 MB por archivo (Storage en plan Free aplica hasta 50 MB de verdad; un
-- ticket o recibo no necesita más) y solo fotos o PDF.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'property-log-files', 'property-log-files', false, 20971520,
  array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'application/pdf']
)
on conflict (id) do update set
  public = false,
  file_size_limit = 20971520,
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'application/pdf'];

drop policy if exists "Rol con apartado bitacora ve comprobantes" on storage.objects;
create policy "Rol con apartado bitacora ve comprobantes" on storage.objects
  for select using (bucket_id = 'property-log-files' and has_admin_section('bitacora'));

drop policy if exists "Rol con apartado bitacora sube comprobantes" on storage.objects;
create policy "Rol con apartado bitacora sube comprobantes" on storage.objects
  for insert with check (bucket_id = 'property-log-files' and has_admin_section('bitacora'));

drop policy if exists "Rol con apartado bitacora borra comprobantes" on storage.objects;
create policy "Rol con apartado bitacora borra comprobantes" on storage.objects
  for delete using (bucket_id = 'property-log-files' and has_admin_section('bitacora'));

update admin_roles
set sections = array_append(sections, 'bitacora')
where slug = 'admin' and not ('bitacora' = any(sections));

-- ─────────────────────────────────────────────
-- Valuación por zona (2026-09-21) — uso interno (/admin/valuacion)
-- Cada zona pasa a tener dos precios por m²: `price_per_m2` (que ya existía y
-- se usa como precio de CONSTRUCCIÓN) y `land_price_per_m2` (TERRENO, nuevo).
-- Arranca en 0: la pantalla avisa "esta zona no tiene precio de terreno" en
-- lugar de inventar un valor; se captura desde /admin/zonas.
-- OJO: `zones` tiene lectura pública (el sitio la consulta con la anon key), así
-- que este precio queda legible igual que `price_per_m2`, aunque ninguna página
-- pública lo muestre. Si algún día debe ser privado, va en una tabla aparte con
-- RLS has_admin_section('valuacion').
-- El apartado no tiene tabla propia (no guarda valuaciones, solo calcula): lo
-- único que requiere es darle el permiso al rol Administrador.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

alter table zones add column if not exists land_price_per_m2 numeric not null default 0;

update admin_roles
set sections = array_append(sections, 'valuacion')
where slug = 'admin' and not ('valuacion' = any(sections));

-- ─────────────────────────────────────────────
-- Construcción (2026-09-22) — mediciones, plano 2D/3D, presupuesto y valuación
-- de obra (/admin/construccion). Apartado nuevo e independiente de
-- Remodelaciones (remodel_projects/materials_catalog/labor_catalog) — no
-- comparte datos con ese módulo, a propósito (decisión explícita al migrar
-- desde el prototipo standalone app-construccion).
-- Todos los ids los genera el cliente con crypto.randomUUID() antes de
-- insertar, nunca se leen de vuelta tras un insert.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

create table if not exists construccion_proyectos (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  cliente text,
  direccion text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists construccion_habitaciones (
  id uuid primary key default gen_random_uuid(),
  proyecto_id uuid not null references construccion_proyectos(id) on delete cascade,
  nombre text not null,
  tipo text,
  tipo_piso text,
  tipo_pared text,
  tipo_techo text
);

-- Polilínea de un muro: puntos = [{x, z}, {x, z}] en metros.
create table if not exists construccion_muros (
  id uuid primary key default gen_random_uuid(),
  habitacion_id uuid not null references construccion_habitaciones(id) on delete cascade,
  puntos jsonb not null,
  altura numeric not null default 2.5,
  espesor numeric not null default 0.15,
  orden int not null default 0
);

create table if not exists construccion_aberturas (
  id uuid primary key default gen_random_uuid(),
  muro_id uuid not null references construccion_muros(id) on delete cascade,
  tipo text not null check (tipo in ('puerta', 'ventana')),
  offset_m numeric not null,
  ancho numeric not null,
  alto numeric not null,
  alto_desde_piso numeric not null default 0
);

-- Catálogo global de Construcción — independiente de materials_catalog (Remodelaciones) a propósito.
-- id es texto (no uuid): el catálogo por defecto usa slugs legibles ("block", "cemento"…).
create table if not exists construccion_catalogo_materiales (
  id text primary key,
  nombre text not null,
  unidad text not null,
  fuente text not null check (fuente in ('area_muro', 'area_piso', 'perimetro')),
  factor numeric not null,
  precio_unitario numeric not null default 0,
  updated_at timestamptz not null default now()
);

create index if not exists idx_construccion_habitaciones_proyecto on construccion_habitaciones(proyecto_id);
create index if not exists idx_construccion_muros_habitacion on construccion_muros(habitacion_id);
create index if not exists idx_construccion_aberturas_muro on construccion_aberturas(muro_id);

alter table construccion_proyectos enable row level security;
alter table construccion_habitaciones enable row level security;
alter table construccion_muros enable row level security;
alter table construccion_aberturas enable row level security;
alter table construccion_catalogo_materiales enable row level security;

drop policy if exists "Authenticated manage construccion_proyectos" on construccion_proyectos;
create policy "Authenticated manage construccion_proyectos" on construccion_proyectos for all
  using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');

drop policy if exists "Authenticated manage construccion_habitaciones" on construccion_habitaciones;
create policy "Authenticated manage construccion_habitaciones" on construccion_habitaciones for all
  using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');

drop policy if exists "Authenticated manage construccion_muros" on construccion_muros;
create policy "Authenticated manage construccion_muros" on construccion_muros for all
  using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');

drop policy if exists "Authenticated manage construccion_aberturas" on construccion_aberturas;
create policy "Authenticated manage construccion_aberturas" on construccion_aberturas for all
  using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');

drop policy if exists "Authenticated manage construccion_catalogo_materiales" on construccion_catalogo_materiales;
create policy "Authenticated manage construccion_catalogo_materiales" on construccion_catalogo_materiales for all
  using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');

update admin_roles
set sections = array_append(sections, 'construccion')
where slug = 'admin' and not ('construccion' = any(sections));

-- ─────────────────────────────────────────────
-- Visitas e informe para el vendedor (2026-09-23) — registro interno +
-- enlace privado de solo lectura (/informe/<token>)
-- `property_visits`: una fila por recorrido de un prospecto a una propiedad
-- (fecha y hora, asesor, interés, motivos de objeción, comentarios). Cada
-- asesor ve y edita solo SUS visitas; un correo con el apartado 'visitas' pero
-- SIN asesor vinculado (admin_access.advisor_id null) ve las de todos — el
-- mismo patrón de "propias o todas" de agenda_citas (my_advisor_id()).
-- `prospect_name` e `internal_notes` son SOLO internos: el informe del
-- vendedor nunca los recibe, y eso lo garantiza la base de datos, no el front:
-- el informe sale de visit_report() / visit_report_by_token(), que arman el
-- JSON con una lista cerrada de campos (fecha, interés, motivos, comentario)
-- y nada más — ni el nombre del prospecto, ni el asesor, ni las notas internas.
-- `property_report_links`: el enlace secreto de cada propiedad. Quien lo tenga
-- ve el informe SIN iniciar sesión (solo ese informe: las tablas siguen
-- cerradas); regenerar el token invalida el enlace anterior y borrar la fila
-- lo desactiva. El token es un uuid sin guiones (122 bits aleatorios).
-- `_visit_report_payload` es interna: se le quita EXECUTE a anon/authenticated
-- porque, sin token ni permiso, cualquiera podría pedir el informe de
-- cualquier propiedad solo con su id.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

create table if not exists property_visits (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references properties(id) on delete cascade,
  advisor_id uuid references advisors(id) on delete set null,
  visited_at timestamptz not null,
  prospect_name text, -- interno: nunca sale en el informe del vendedor
  interest text not null check (interest in ('muy_interesado', 'interesado', 'oferta_realizada', 'descartado')),
  reasons text[] not null default '{}', -- ubicacion, precio, espacios, conservacion, distribucion: libre a propósito (agregar una categoría no requiere SQL)
  comments text, -- lo ve el vendedor (sin nombre del prospecto)
  internal_notes text, -- interno: nunca sale en el informe del vendedor
  created_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_property_visits_property on property_visits(property_id, visited_at desc);
create index if not exists idx_property_visits_advisor on property_visits(advisor_id);

alter table property_visits enable row level security;

drop policy if exists "Ver visitas propias o todas con visitas" on property_visits;
create policy "Ver visitas propias o todas con visitas" on property_visits for select
  using (has_admin_section('visitas') and (my_advisor_id() is null or my_advisor_id() = advisor_id));

drop policy if exists "Crear visitas propias o todas con visitas" on property_visits;
create policy "Crear visitas propias o todas con visitas" on property_visits for insert
  with check (has_admin_section('visitas') and (my_advisor_id() is null or my_advisor_id() = advisor_id));

drop policy if exists "Editar visitas propias o todas con visitas" on property_visits;
create policy "Editar visitas propias o todas con visitas" on property_visits for update
  using (has_admin_section('visitas') and (my_advisor_id() is null or my_advisor_id() = advisor_id))
  with check (has_admin_section('visitas') and (my_advisor_id() is null or my_advisor_id() = advisor_id));

drop policy if exists "Borrar visitas propias o todas con visitas" on property_visits;
create policy "Borrar visitas propias o todas con visitas" on property_visits for delete
  using (has_admin_section('visitas') and (my_advisor_id() is null or my_advisor_id() = advisor_id));

create table if not exists property_report_links (
  property_id uuid primary key references properties(id) on delete cascade,
  token text not null unique default replace(gen_random_uuid()::text, '-', '')
    check (token ~ '^[0-9a-f]{32}$'), -- nunca un token corto/adivinable, aunque el front se equivoque
  created_by text,
  created_at timestamptz not null default now()
);

alter table property_report_links enable row level security;

drop policy if exists "Rol con apartado visitas maneja property_report_links" on property_report_links;
create policy "Rol con apartado visitas maneja property_report_links" on property_report_links for all
  using (has_admin_section('visitas')) with check (has_admin_section('visitas'));

-- El informe completo de UNA propiedad, ya anonimizado. security definer: lee
-- property_visits sin importar quién llama (por eso el JSON se arma aquí, con
-- una lista cerrada de campos, y no se le da a nadie la tabla). Las visitas
-- van de la más reciente a la más antigua. `sold_on` solo cuando la propiedad
-- está vendida, para dejar de contar los días en el mercado.
create or replace function _visit_report_payload(p_property_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'property', jsonb_build_object(
      'title', p.title,
      'code', p.code,
      'zone', p.zone,
      'status', p.status,
      'created_at', p.created_at,
      'main_image', p.main_image
    ),
    'sold_on', case when p.status = 'vendida' then (select v.fecha_venta from ventas v where v.property_id = p.id) end,
    'visits', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'visited_at', pv.visited_at,
          'interest', pv.interest,
          'reasons', to_jsonb(pv.reasons),
          'comments', nullif(btrim(pv.comments), '')
        )
        order by pv.visited_at desc
      )
      from property_visits pv
      where pv.property_id = p.id
    ), '[]'::jsonb)
  )
  from properties p
  where p.id = p_property_id;
$$;

-- Vista previa para el personal: el MISMO informe que recibe el vendedor, con
-- las visitas de todos los asesores (una visita ajena no se ve en la tabla de
-- property_visits por RLS, pero sí cuenta en el informe de la propiedad).
create or replace function visit_report(p_property_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not has_admin_section('visitas') then
    raise exception 'Sin acceso al apartado Visitas' using errcode = '42501';
  end if;
  return _visit_report_payload(p_property_id);
end;
$$;

-- Lo que consulta la página pública /informe/<token>. Token inexistente,
-- regenerado o desactivado = null (la página muestra "enlace no válido").
create or replace function visit_report_by_token(p_token text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select _visit_report_payload(l.property_id)
  from property_report_links l
  where l.token = p_token;
$$;

revoke all on function _visit_report_payload(uuid) from public, anon, authenticated;
revoke all on function visit_report(uuid) from public, anon;
grant execute on function visit_report(uuid) to authenticated;
revoke all on function visit_report_by_token(text) from public;
grant execute on function visit_report_by_token(text) to anon, authenticated;

update admin_roles
set sections = array_append(sections, 'visitas')
where slug in ('admin', 'asesores') and not ('visitas' = any(sections));

-- ─────────────────────────────────────────────
-- Visitas: "posible cliente" (2026-09-23)
-- Un prospecto que conoció ACL por una casa pero quiere que le busquemos otra
-- se marca en la propia visita: `potential_client` + su teléfono y "qué busca"
-- (tipo, zona, presupuesto). Los tres son SOLO internos, igual que
-- prospect_name/internal_notes: el informe del vendedor sale de
-- _visit_report_payload(), que arma el JSON con una lista cerrada de campos y no
-- los incluye. La RLS de property_visits ya cubre las columnas nuevas (cada
-- asesor ve las suyas; oficina ve todas).
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

alter table property_visits add column if not exists potential_client boolean not null default false;
alter table property_visits add column if not exists prospect_phone text;
alter table property_visits add column if not exists looking_for text;

-- ─────────────────────────────────────────────
-- Construcción · objetos del plano (2026-09-23) — muebles/equipos colocados
-- en el mapa (cocina, sala, recámara…). Se guardan con coordenadas absolutas
-- en metros. habitacion_id es opcional (objeto suelto / exterior).
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

create table if not exists construccion_objetos (
  id uuid primary key default gen_random_uuid(),
  proyecto_id uuid not null references construccion_proyectos(id) on delete cascade,
  habitacion_id uuid references construccion_habitaciones(id) on delete set null,
  tipo text not null,
  x numeric not null,
  z numeric not null,
  ancho numeric not null,
  largo numeric not null,
  rot_deg numeric not null default 0
);

create index if not exists idx_construccion_objetos_proyecto on construccion_objetos(proyecto_id);

alter table construccion_objetos enable row level security;

drop policy if exists "Authenticated manage construccion_objetos" on construccion_objetos;
create policy "Authenticated manage construccion_objetos" on construccion_objetos for all
  using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');

-- ─────────────────────────────────────────────
-- Secretaría (2026-09-24) — bitácora de control de llaves y bitácora de
-- entradas/salidas de documentos. Solo internas: RLS con el apartado
-- 'secretaria' (asignable desde /admin/roles).
-- ─────────────────────────────────────────────
create table if not exists secretaria_llaves (
  id uuid primary key default gen_random_uuid(),
  logged_at timestamptz not null default now(), -- fecha y hora de entrega
  address text not null,                        -- dirección / casa
  key_label text not null,                      -- ID / nombre de la llave (ej. P-01)
  receiver_name text not null,
  receiver_phone text,
  signed_delivery boolean not null default false,
  returned_at timestamptz,                      -- null = la llave sigue prestada
  signed_reception boolean not null default false,
  notes text,
  created_by text,
  created_at timestamptz not null default now()
);
create index if not exists idx_secretaria_llaves_fecha on secretaria_llaves(logged_at desc);

create table if not exists secretaria_documentos (
  id uuid primary key default gen_random_uuid(),
  logged_at timestamptz not null default now(),
  doc_type text not null,                       -- escrituras, contrato, etc.
  property_client text not null,                -- propiedad / cliente
  movement text not null check (movement in ('entrada', 'salida')),
  person_name text not null,                    -- quien entrega / recoge
  person_id text,                               -- identificación / contacto
  signed boolean not null default false,        -- firma de conformidad
  secretary_name text,                          -- responsable en Secretaría
  created_by text,
  created_at timestamptz not null default now()
);
create index if not exists idx_secretaria_documentos_fecha on secretaria_documentos(logged_at desc);

alter table secretaria_llaves enable row level security;
alter table secretaria_documentos enable row level security;

drop policy if exists "Rol con apartado secretaria maneja secretaria_llaves" on secretaria_llaves;
create policy "Rol con apartado secretaria maneja secretaria_llaves" on secretaria_llaves for all
  using (has_admin_section('secretaria')) with check (has_admin_section('secretaria'));

drop policy if exists "Rol con apartado secretaria maneja secretaria_documentos" on secretaria_documentos;
create policy "Rol con apartado secretaria maneja secretaria_documentos" on secretaria_documentos for all
  using (has_admin_section('secretaria')) with check (has_admin_section('secretaria'));

update admin_roles
set sections = array_append(sections, 'secretaria')
where slug = 'admin' and not ('secretaria' = any(sections));

-- ─────────────────────────────────────────────
-- Estimación de valor · historial (2026-09-25) — cada estimación guardada
-- con una copia de los precios por m² del momento (no depende de que la zona
-- cambie después). Solo internas: RLS con el apartado 'valuacion'.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────
create table if not exists valuation_estimates (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  created_by text,
  reference text,                 -- cliente / dirección (opcional)
  zone_name text,
  land_area numeric not null default 0,
  built_area numeric not null default 0,
  land_rate numeric not null default 0,
  built_rate numeric not null default 0,
  spread_pct numeric not null default 10,
  land_value numeric not null default 0,
  built_value numeric not null default 0,
  low numeric not null default 0,
  high numeric not null default 0,
  center numeric not null default 0,
  shapes jsonb not null default '[]'::jsonb
);
create index if not exists idx_valuation_estimates_fecha on valuation_estimates(created_at desc);

alter table valuation_estimates enable row level security;

drop policy if exists "Rol con apartado valuacion maneja valuation_estimates" on valuation_estimates;
create policy "Rol con apartado valuacion maneja valuation_estimates" on valuation_estimates for all
  using (has_admin_section('valuacion')) with check (has_admin_section('valuacion'));

-- ─────────────────────────────────────────────
-- Estimación de valor · ligada a cliente y propiedad (2026-09-25).
-- Si el cliente o la propiedad se borra, la estimación se conserva (queda
-- solo con su referencia). (bloque re-ejecutable)
-- ─────────────────────────────────────────────
alter table valuation_estimates add column if not exists client_id uuid references clients(id) on delete set null;
alter table valuation_estimates add column if not exists property_id uuid references properties(id) on delete set null;
create index if not exists idx_valuation_estimates_client on valuation_estimates(client_id);

-- ─────────────────────────────────────────────
-- Prospectos por etapas (2026-09-25) — embudo de ventas: nuevo → contactado →
-- interesado → negociación → cerrado / perdido, con asesor, último contacto y
-- próximo seguimiento. Mismo patrón de acceso que las visitas: apartado
-- 'prospectos' y cada asesor con login vinculado ve/edita solo SUS prospectos;
-- un correo sin asesor vinculado ve los de todos (my_advisor_id()).
-- visit_id (único) evita importar dos veces la misma visita.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────
create table if not exists prospectos (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text,
  email text,
  source text not null default 'manual',
  stage text not null default 'nuevo'
    check (stage in ('nuevo', 'contactado', 'interesado', 'negociacion', 'cerrado', 'perdido')),
  advisor_id uuid references advisors(id) on delete set null,
  property_id uuid references properties(id) on delete set null,
  visit_id uuid unique references property_visits(id) on delete set null,
  looking_for text,
  notes text,
  last_contact_at timestamptz,
  next_followup_at date,
  lost_reason text,
  created_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_prospectos_stage on prospectos(stage);
create index if not exists idx_prospectos_advisor on prospectos(advisor_id);

alter table prospectos enable row level security;

drop policy if exists "Ver prospectos propios o todos" on prospectos;
create policy "Ver prospectos propios o todos" on prospectos for select
  using (has_admin_section('prospectos') and (my_advisor_id() is null or my_advisor_id() = advisor_id));

drop policy if exists "Crear prospectos propios o todos" on prospectos;
create policy "Crear prospectos propios o todos" on prospectos for insert
  with check (has_admin_section('prospectos') and (my_advisor_id() is null or my_advisor_id() = advisor_id));

drop policy if exists "Editar prospectos propios o todos" on prospectos;
create policy "Editar prospectos propios o todos" on prospectos for update
  using (has_admin_section('prospectos') and (my_advisor_id() is null or my_advisor_id() = advisor_id))
  with check (has_admin_section('prospectos') and (my_advisor_id() is null or my_advisor_id() = advisor_id));

drop policy if exists "Borrar prospectos propios o todos" on prospectos;
create policy "Borrar prospectos propios o todos" on prospectos for delete
  using (has_admin_section('prospectos') and (my_advisor_id() is null or my_advisor_id() = advisor_id));

update admin_roles
set sections = array_append(sections, 'prospectos')
where slug = 'admin' and not ('prospectos' = any(sections));

-- ─────────────────────────────────────────────
-- Prospectos ligados a cliente y a mensaje + canal de los mensajes (2026-09-25)
-- - prospectos.client_id: el cliente en que se convirtió el prospecto.
-- - prospectos.message_id (único): mensaje del sitio del que salió, para no
--   pasarlo a prospecto dos veces.
-- - contact_messages.channel: 'formulario' (Contacto), 'solicitud' (pedir que
--   me contacten en una propiedad) o 'whatsapp' (botón de WhatsApp de la ficha).
--   El insert público sigue igual (with check (true)); los mensajes viejos
--   quedan como 'formulario'.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────
alter table prospectos add column if not exists client_id uuid references clients(id) on delete set null;
alter table prospectos add column if not exists message_id uuid unique references contact_messages(id) on delete set null;
alter table contact_messages add column if not exists channel text not null default 'formulario';

-- ─────────────────────────────────────────────
-- contact_messages.details (2026-09-25): datos estructurados de los formularios
-- públicos nuevos (simulador de crédito y "¿cuánto vale tu casa?"). El insert
-- público sigue igual (with check (true)). Nuevos valores de channel:
-- 'simulador' y 'estimacion'.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────
alter table contact_messages add column if not exists details jsonb;

-- ─────────────────────────────────────────────
-- Registro de actividad (2026-09-25) — quién creó, editó o borró qué.
-- Lo escriben TRIGGERS de la base (no el navegador), así que no se puede
-- saltar desde la app ni borrar desde ella: audit_log solo tiene política de
-- lectura, y solo para roles con el apartado 'roles' (administradores).
-- Guarda quién (correo), cuándo, en qué tabla, qué acción, una etiqueta del
-- registro (nombre/título) y, en ediciones, el NOMBRE de las columnas que
-- cambiaron — nunca los valores: así no se copian datos sensibles (RFC, CURP,
-- contraseñas de portales) a otra tabla. actor vacío = visitante del sitio o
-- proceso automático del sistema.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

create table if not exists audit_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor text,
  table_name text not null,
  action text not null check (action in ('INSERT', 'UPDATE', 'DELETE')),
  row_id text,
  label text,
  changed text[]
);

create index if not exists idx_audit_log_at on audit_log(at desc);
create index if not exists idx_audit_log_table on audit_log(table_name, at desc);

alter table audit_log enable row level security;

drop policy if exists "Roles con apartado roles ven el registro de actividad" on audit_log;
create policy "Roles con apartado roles ven el registro de actividad" on audit_log for select
  using (has_admin_section('roles'));

-- Sin políticas de escritura: nadie desde la app puede insertar, editar ni
-- borrar el registro (solo el trigger, que corre como dueño).
revoke insert, update, delete, truncate on audit_log from anon, authenticated;

create or replace function audit_row_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  j jsonb;
  o jsonb;
  changed_cols text[];
begin
  if tg_op = 'DELETE' then
    j := to_jsonb(old);
  else
    j := to_jsonb(new);
  end if;

  if tg_op = 'UPDATE' then
    o := to_jsonb(old);
    select array_agg(k order by k) into changed_cols
    from jsonb_object_keys(j) k
    where k <> 'updated_at' and (j -> k) is distinct from (o -> k);
    -- Si lo único que cambió fue updated_at, no vale la pena registrarlo.
    if changed_cols is null then
      return new;
    end if;
  end if;

  insert into audit_log (actor, table_name, action, row_id, label, changed)
  values (
    auth.email(),
    tg_table_name,
    tg_op,
    coalesce(j ->> 'id', j ->> 'property_id'),
    left(coalesce(j ->> 'name', j ->> 'title', j ->> 'reference', j ->> 'key_label', j ->> 'address', j ->> 'email', j ->> 'doc_type', j ->> 'slug', j ->> 'id'), 120),
    changed_cols
  );

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

-- El trigger no necesita que nadie pueda llamarla a mano.
revoke execute on function audit_row_change() from public, anon, authenticated;

-- Se instala en las tablas de negocio que existan (si alguna aún no existe en
-- tu base, se omite sin error).
do $$
declare
  t text;
begin
  foreach t in array array[
    'properties', 'property_advisors', 'property_types', 'zones', 'advisors', 'amenities_catalog',
    'clients', 'client_documents', 'client_links', 'perfilamientos', 'perfilamientos_comprador',
    'prospectos', 'contact_messages', 'testimonials', 'valuation_estimates', 'property_visits',
    'property_report_links', 'liquidaciones', 'ventas', 'property_budgets', 'property_log',
    'remodel_projects', 'agenda_citas', 'agenda_expedientes', 'secretaria_llaves', 'secretaria_documentos',
    'construccion_proyectos', 'materials_catalog', 'labor_catalog', 'admin_roles', 'admin_access'
  ]
  loop
    if to_regclass('public.' || t) is not null then
      execute format('drop trigger if exists trg_audit_row_change on %I', t);
      execute format('create trigger trg_audit_row_change after insert or update or delete on %I for each row execute function audit_row_change()', t);
    end if;
  end loop;
end;
$$;

-- ─────────────────────────────────────────────
-- Firma de contratos desde el sitio (2026-09-25). El personal sube un PDF (o lo
-- genera con el generador de documentos), se crea una solicitud con un enlace
-- privado /firmar/<token> y un código de 6 dígitos que el personal le da al
-- cliente por teléfono o WhatsApp. El cliente abre el enlace SIN iniciar
-- sesión, pone el código, lee el PDF y firma en pantalla.
--
-- Cómo se protege:
-- · La tabla está cerrada a todos menos al personal con el apartado
--   'documentos_legales'. El público solo llega por 3 funciones que exigen el
--   token (64 hex, 256 bits) y, para abrir o firmar, el código.
-- · El código se guarda con hash (nunca en claro) y se bloquea a los 5 intentos
--   fallidos; el personal puede regenerarlo.
-- · La solicitud caduca (7 días por omisión) y solo se puede firmar una vez.
-- · Al firmar se guardan fecha y hora del servidor, IP y navegador, y el hash
--   SHA-256 del PDF original se calcula en la base al crearlo.
-- · El personal no puede alterar la firma ni la evidencia: solo puede cambiar
--   estado, vigencia y la huella (columnas con permiso de UPDATE).
-- La huella (imagen capturada con el lector en la oficina) la agrega el personal.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

create table if not exists signing_requests (
  id uuid primary key default gen_random_uuid(),
  token text not null unique
    default replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '')
    check (token ~ '^[0-9a-f]{64}$'),
  client_id uuid references clients(id) on delete set null,
  property_id uuid references properties(id) on delete set null,
  title text not null,
  signer_name text not null,
  document_b64 text not null,
  doc_sha256 text not null,
  code_hash text not null,
  failed_attempts int not null default 0,
  status text not null default 'pendiente' check (status in ('pendiente', 'firmado', 'cancelado')),
  expires_at timestamptz not null default now() + interval '7 days',
  created_by text,
  created_at timestamptz not null default now(),
  signed_at timestamptz,
  signed_name text,
  signature_b64 text,
  signer_ip text,
  signer_agent text,
  fingerprint_b64 text,
  fingerprint_by text,
  fingerprint_at timestamptz,
  sealed_at timestamptz,
  constraint signing_signed_has_evidence check (status <> 'firmado' or (signature_b64 is not null and signed_at is not null))
);

create index if not exists idx_signing_requests_client on signing_requests(client_id);
create index if not exists idx_signing_requests_created on signing_requests(created_at desc);

alter table signing_requests enable row level security;

drop policy if exists "Personal con documentos_legales ve solicitudes de firma" on signing_requests;
create policy "Personal con documentos_legales ve solicitudes de firma" on signing_requests for select
  using (has_admin_section('documentos_legales'));

drop policy if exists "Personal con documentos_legales edita solicitudes de firma" on signing_requests;
create policy "Personal con documentos_legales edita solicitudes de firma" on signing_requests for update
  using (has_admin_section('documentos_legales')) with check (has_admin_section('documentos_legales'));

drop policy if exists "Personal con documentos_legales borra solicitudes de firma" on signing_requests;
create policy "Personal con documentos_legales borra solicitudes de firma" on signing_requests for delete
  using (has_admin_section('documentos_legales'));

-- Sin política de insert: las solicitudes se crean solo con signing_create().
-- Y el personal solo puede actualizar estas columnas (no la firma ni la evidencia).
revoke update on signing_requests from anon, authenticated;
grant update (status, expires_at, fingerprint_b64, fingerprint_by, fingerprint_at, sealed_at) on signing_requests to authenticated;
revoke insert, truncate on signing_requests from anon, authenticated;

-- Hash del código: sha256(token:código). El token hace de "sal".
create or replace function _signing_code_hash(p_token text, p_code text)
returns text
language sql
immutable
as $$
  select encode(sha256(convert_to(p_token || ':' || coalesce(p_code, ''), 'utf8')), 'hex');
$$;

-- Código de 6 dígitos con aleatoriedad de uuid v4 (criptográfica).
create or replace function _signing_new_code()
returns text
language sql
volatile
as $$
  select lpad((('x' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))::bit(32)::bigint % 1000000)::text, 6, '0');
$$;

-- ── Personal: crear solicitud (devuelve el enlace y el código UNA vez) ──
create or replace function signing_create(
  p_client_id uuid,
  p_property_id uuid,
  p_title text,
  p_signer_name text,
  p_document_b64 text,
  p_expires_days int default 7
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  bytes bytea;
  new_code text := _signing_new_code();
  r signing_requests;
begin
  if not has_admin_section('documentos_legales') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if coalesce(trim(p_title), '') = '' or coalesce(trim(p_signer_name), '') = '' then
    raise exception 'title_and_signer_required';
  end if;
  if length(coalesce(p_document_b64, '')) > 14000000 then
    raise exception 'document_too_large';
  end if;
  bytes := decode(p_document_b64, 'base64');
  if substring(bytes from 1 for 4) <> '\x25504446'::bytea then
    raise exception 'not_a_pdf';
  end if;

  insert into signing_requests (client_id, property_id, title, signer_name, document_b64, doc_sha256, code_hash, expires_at, created_by)
  values (p_client_id, p_property_id, trim(p_title), trim(p_signer_name), p_document_b64,
          encode(sha256(bytes), 'hex'), 'pending', now() + make_interval(days => greatest(1, least(coalesce(p_expires_days, 7), 60))), auth.email())
  returning * into r;

  update signing_requests set code_hash = _signing_code_hash(r.token, new_code) where id = r.id;
  return jsonb_build_object('id', r.id, 'token', r.token, 'code', new_code, 'expires_at', r.expires_at);
end;
$$;

-- ── Personal: código nuevo (por si se perdió o se bloqueó) ──
create or replace function signing_regenerate_code(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  new_code text := _signing_new_code();
  r signing_requests;
begin
  if not has_admin_section('documentos_legales') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select * into r from signing_requests where id = p_id for update;
  if not found then raise exception 'not_found'; end if;
  if r.status <> 'pendiente' then raise exception 'not_pending'; end if;
  update signing_requests
  set code_hash = _signing_code_hash(r.token, new_code), failed_attempts = 0,
      expires_at = greatest(expires_at, now() + interval '1 day')
  where id = p_id;
  return jsonb_build_object('code', new_code);
end;
$$;

-- ── Público (con token): estado de la solicitud, sin revelar nada más ──
create or replace function signing_info(p_token text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'title', title,
    'status', case
      when status = 'pendiente' and now() > expires_at then 'expirado'
      when status = 'pendiente' and failed_attempts >= 5 then 'bloqueado'
      else status end)
  from signing_requests where token = p_token;
$$;

-- Comprueba token + código y cuenta los intentos fallidos. Devuelve NULL si todo
-- está bien, o el error como texto. (Los errores se devuelven, no se lanzan: un
-- error revertiría el conteo de intentos fallidos.)
create or replace function _signing_check(p_token text, p_code text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  r signing_requests;
begin
  select * into r from signing_requests where token = p_token for update;
  if not found then return 'not_found'; end if;
  if r.status <> 'pendiente' then return 'not_pending'; end if;
  if now() > r.expires_at then return 'expired'; end if;
  if r.failed_attempts >= 5 then return 'locked'; end if;
  if r.code_hash <> _signing_code_hash(p_token, p_code) then
    update signing_requests set failed_attempts = failed_attempts + 1 where id = r.id;
    return 'invalid_code';
  end if;
  return null;
end;
$$;

create or replace function signing_open(p_token text, p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  err text := _signing_check(p_token, p_code);
  r signing_requests;
begin
  if err is not null then
    return jsonb_build_object('error', err);
  end if;
  select * into r from signing_requests where token = p_token;
  return jsonb_build_object('title', r.title, 'signer_name', r.signer_name, 'document_b64', r.document_b64, 'doc_sha256', r.doc_sha256);
end;
$$;

create or replace function signing_submit(p_token text, p_code text, p_signed_name text, p_signature_b64 text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  err text := _signing_check(p_token, p_code);
  headers json;
  ip text;
  agent text;
  r signing_requests;
begin
  if err is not null then
    return jsonb_build_object('error', err);
  end if;
  if coalesce(trim(p_signed_name), '') = '' or length(p_signed_name) > 200 then
    return jsonb_build_object('error', 'name_required');
  end if;
  -- Solo un PNG razonable: evita meter basura o archivos enormes.
  if p_signature_b64 is null or length(p_signature_b64) > 600000 or left(p_signature_b64, 5) <> 'iVBOR' then
    return jsonb_build_object('error', 'bad_signature');
  end if;

  headers := nullif(current_setting('request.headers', true), '')::json;
  ip := nullif(trim(split_part(coalesce(headers ->> 'x-forwarded-for', headers ->> 'cf-connecting-ip', ''), ',', 1)), '');
  agent := left(coalesce(headers ->> 'user-agent', ''), 300);

  update signing_requests
  set status = 'firmado', signed_at = now(), signed_name = trim(p_signed_name), signature_b64 = p_signature_b64,
      signer_ip = ip, signer_agent = nullif(agent, '')
  where token = p_token
  returning * into r;
  return jsonb_build_object('signed_at', r.signed_at, 'ip', r.signer_ip);
end;
$$;

-- Permisos de ejecución: las de personal solo para 'authenticated' (y ellas mismas
-- revisan el apartado); las públicas para todos, pero exigen el token.
revoke execute on function signing_create(uuid, uuid, text, text, text, int) from public, anon;
revoke execute on function signing_regenerate_code(uuid) from public, anon;
revoke execute on function _signing_check(text, text) from public, anon, authenticated;
revoke execute on function signing_info(text) from public;
revoke execute on function signing_open(text, text) from public;
revoke execute on function signing_submit(text, text, text, text) from public;
grant execute on function signing_create(uuid, uuid, text, text, text, int) to authenticated;
grant execute on function signing_regenerate_code(uuid) to authenticated;
grant execute on function signing_info(text) to anon, authenticated;
grant execute on function signing_open(text, text) to anon, authenticated;
grant execute on function signing_submit(text, text, text, text) to anon, authenticated;

-- Quedan en el registro de actividad (solo nombres de columna, nunca la firma).
do $$
begin
  if to_regclass('public.signing_requests') is not null and to_regprocedure('public.audit_row_change()') is not null then
    drop trigger if exists trg_audit_row_change on signing_requests;
    create trigger trg_audit_row_change after insert or update or delete on signing_requests
      for each row execute function audit_row_change();
  end if;
end;
$$;

-- ─────────────────────────────────────────────
-- Historial de etapas de los prospectos (2026-09-25) — alimenta las
-- estadísticas del embudo (/admin/estadisticas): cuántos llegan a cada etapa,
-- cuánto tardan en cerrar y por qué se pierden. Lo escribe un trigger cada
-- vez que se crea un prospecto o cambia su etapa; nadie lo edita desde la app.
-- Cada asesor ve solo el historial de SUS prospectos (la política pregunta a
-- prospectos, que ya aplica su propio RLS).
-- Los prospectos que ya existían quedan con una fila inicial: su etapa actual
-- (con la fecha de creación si es "nuevo", o la última edición si no).
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

create table if not exists prospecto_etapas (
  id bigint generated always as identity primary key,
  prospecto_id uuid not null references prospectos(id) on delete cascade,
  stage text not null,
  at timestamptz not null default now(),
  actor text
);

create index if not exists idx_prospecto_etapas_prospecto on prospecto_etapas(prospecto_id, at);

alter table prospecto_etapas enable row level security;

drop policy if exists "Ver historial de etapas de mis prospectos" on prospecto_etapas;
create policy "Ver historial de etapas de mis prospectos" on prospecto_etapas for select
  using (exists (select 1 from prospectos p where p.id = prospecto_etapas.prospecto_id));

revoke insert, update, delete, truncate on prospecto_etapas from anon, authenticated;

create or replace function log_prospect_stage()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    insert into prospecto_etapas (prospecto_id, stage, at, actor)
    values (new.id, new.stage, new.created_at, auth.email());
  elsif new.stage is distinct from old.stage then
    insert into prospecto_etapas (prospecto_id, stage, actor)
    values (new.id, new.stage, auth.email());
  end if;
  return new;
end;
$$;

revoke execute on function log_prospect_stage() from public, anon, authenticated;

drop trigger if exists trg_log_prospect_stage on prospectos;
create trigger trg_log_prospect_stage
after insert or update of stage on prospectos
for each row execute function log_prospect_stage();

insert into prospecto_etapas (prospecto_id, stage, at)
select p.id, p.stage, case when p.stage = 'nuevo' then p.created_at else p.updated_at end
from prospectos p
where not exists (select 1 from prospecto_etapas e where e.prospecto_id = p.id);

-- ─────────────────────────────────────────────
-- Aviso diario de seguimientos por WhatsApp (2026-09-25): cada mañana (7:05 am
-- hora de México) cada asesor con seguimientos de prospectos vencidos o para hoy
-- recibe UN resumen por WhatsApp. Lo manda la Edge Function
-- supabase/functions/seguimientos-resumen-diario, disparada por pg_cron, con las
-- mismas credenciales (Vault) y los mismos secretos que los avisos de Agenda.
-- Requiere crear y aprobar en Meta Business Manager la plantilla de WhatsApp
-- "resumen_seguimientos_dia" (idioma es_MX, categoría Utilidad), con 3 variables
-- con nombre: nombre_asesor, num_seguimientos y lista_seguimientos. Texto sugerido:
--   Hola {{nombre_asesor}}, hoy tienes {{num_seguimientos}} seguimientos de
--   prospectos pendientes: {{lista_seguimientos}}. Revísalos en el panel de ACL Propiedades.
-- seguimientos_resumenes_enviados evita mandar dos veces el mismo día al mismo asesor.
-- (bloque re-ejecutable: cron.schedule con un nombre que ya existe actualiza ese job)
-- ─────────────────────────────────────────────

create table if not exists seguimientos_resumenes_enviados (
  advisor_id uuid not null references advisors(id) on delete cascade,
  fecha date not null,
  created_at timestamptz not null default now(),
  primary key (advisor_id, fecha)
);

alter table seguimientos_resumenes_enviados enable row level security;

drop policy if exists "Rol con apartado prospectos lee resumenes de seguimientos enviados" on seguimientos_resumenes_enviados;
create policy "Rol con apartado prospectos lee resumenes de seguimientos enviados" on seguimientos_resumenes_enviados for select
  using (has_admin_section('prospectos'));

select cron.schedule(
  'seguimientos-resumen-diario',
  '5 13 * * *', -- 7:05am hora de México (UTC-6 fijo, sin horario de verano)
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/seguimientos-resumen-diario',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'publishable_key'),
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'agenda_cron_secret')
    ),
    body := '{}'::jsonb
  );
  $$
);

-- ─────────────────────────────────────────────
-- Seguimiento posventa (2026-09-28): a los 30 días y a los 6 meses de cerrar un
-- prospecto se le escribe para saber cómo va y pedir un comentario y una
-- recomendación (aviso en el panel; lo hecho se guarda aquí).
-- Los prospectos que YA estaban cerrados cuando se agrega esto quedan marcados
-- como atendidos, para no llenar el panel de pendientes viejos. Solo corre esa
-- marca la primera vez (si las columnas ya existen, no toca nada).
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────
do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'prospectos' and column_name = 'postsale_30_done_at'
  ) then
    alter table prospectos add column postsale_30_done_at timestamptz;
    alter table prospectos add column postsale_180_done_at timestamptz;
    update prospectos set postsale_30_done_at = now(), postsale_180_done_at = now() where stage = 'cerrado';
  end if;
end;
$$;

-- ─────────────────────────────────────────────
-- Recordatorio de cita al cliente por WhatsApp (2026-09-28): cada tarde (6:00 pm
-- hora de México) cada cliente con una cita MAÑANA recibe un recordatorio. Lo
-- manda la Edge Function supabase/functions/agenda-recordatorio-cliente,
-- disparada por pg_cron con las mismas credenciales (Vault) y secretos que los
-- demás avisos de Agenda.
-- Requiere crear y aprobar en Meta Business Manager la plantilla de WhatsApp
-- "recordatorio_cita_cliente" (idioma es_MX, categoría Utilidad), con 4
-- variables con nombre: nombre_cliente, titulo_cita, fecha_hora, nombre_asesor.
-- Texto sugerido:
--   Hola {{nombre_cliente}}, te recordamos tu cita "{{titulo_cita}}" {{fecha_hora}}.
--   Te atenderá {{nombre_asesor}} de ACL Propiedades. Si necesitas cambiarla,
--   responde a este mensaje.
-- client_reminder_sent_at evita mandar dos veces el recordatorio de la misma cita.
-- (bloque re-ejecutable: cron.schedule con un nombre que ya existe actualiza ese job)
-- ─────────────────────────────────────────────
alter table agenda_citas add column if not exists client_reminder_sent_at timestamptz;

select cron.schedule(
  'agenda-recordatorio-cliente',
  '0 0 * * *', -- 6:00pm hora de México (UTC-6 fijo, sin horario de verano)
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/agenda-recordatorio-cliente',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'publishable_key'),
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'agenda_cron_secret')
    ),
    body := '{}'::jsonb
  );
  $$
);

-- ─────────────────────────────────────────────
-- Alertas de propiedades por WhatsApp (2026-09-28): un visitante del sitio deja
-- su nombre y su WhatsApp para (a) recibir un aviso cuando se publique una
-- propiedad que coincida con su búsqueda ('search') o (b) cuando baje de precio
-- una propiedad que le interesó ('price'). Los avisos los manda la Edge Function
-- supabase/functions/alertas-propiedades (cada hora, solo de 8 am a 8 pm hora de
-- México), con la plantilla de WhatsApp "alerta_propiedad".
--
-- Cómo se protege:
-- · La tabla está cerrada al público: se suscribe SOLO con alert_subscribe(), que
--   valida el teléfono, limita a 5 alertas activas por número y no duplica.
-- · Cada aviso lleva un enlace para darse de baja (/alertas/baja/<token>); el token
--   tiene 128 bits. alert_unsubscribe() solo apaga esa alerta.
-- · El personal con el apartado 'prospectos' ve las alertas, las apaga y las borra;
--   no puede cambiar teléfono ni criterios.
-- property_alert_deliveries registra qué se avisó de qué propiedad, para no repetir.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

create table if not exists property_alerts (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('search', 'price')),
  name text not null,
  phone text not null, -- formato WhatsApp: 52 + 10 dígitos
  criteria jsonb not null default '{}'::jsonb, -- búsqueda: filtros del listado
  property_id uuid references properties(id) on delete cascade, -- solo 'price'
  price_at_subscribe numeric, -- solo 'price': precio al suscribirse
  active boolean not null default true,
  unsubscribe_token text not null unique default replace(gen_random_uuid()::text, '-', ''),
  created_at timestamptz not null default now(),
  last_notified_at timestamptz,
  constraint property_alerts_price_needs_property check (kind <> 'price' or (property_id is not null and price_at_subscribe is not null))
);

create index if not exists idx_property_alerts_active on property_alerts(active, kind);
create index if not exists idx_property_alerts_phone on property_alerts(phone);

create table if not exists property_alert_deliveries (
  id bigint generated always as identity primary key,
  alert_id uuid not null references property_alerts(id) on delete cascade,
  property_id uuid not null references properties(id) on delete cascade,
  kind text not null,
  price numeric,
  sent_at timestamptz not null default now()
);

create index if not exists idx_property_alert_deliveries_alert on property_alert_deliveries(alert_id, property_id);

alter table property_alerts enable row level security;
alter table property_alert_deliveries enable row level security;

drop policy if exists "Rol con apartado prospectos ve alertas" on property_alerts;
create policy "Rol con apartado prospectos ve alertas" on property_alerts for select
  using (has_admin_section('prospectos'));

drop policy if exists "Rol con apartado prospectos edita alertas" on property_alerts;
create policy "Rol con apartado prospectos edita alertas" on property_alerts for update
  using (has_admin_section('prospectos')) with check (has_admin_section('prospectos'));

drop policy if exists "Rol con apartado prospectos borra alertas" on property_alerts;
create policy "Rol con apartado prospectos borra alertas" on property_alerts for delete
  using (has_admin_section('prospectos'));

drop policy if exists "Rol con apartado prospectos ve envios de alertas" on property_alert_deliveries;
create policy "Rol con apartado prospectos ve envios de alertas" on property_alert_deliveries for select
  using (has_admin_section('prospectos'));

-- Sin insert directo: las alertas se crean solo con alert_subscribe(). El personal
-- solo puede apagar/prender una alerta (no cambiar teléfono, criterios ni token).
revoke insert, truncate on property_alerts from anon, authenticated;
revoke update on property_alerts from anon, authenticated;
revoke delete on property_alerts from anon;
grant update (active) on property_alerts to authenticated;
revoke insert, update, delete, truncate on property_alert_deliveries from anon, authenticated;

-- Público: suscribirse. Devuelve { ok } o { error }: bad_kind, name_required,
-- bad_phone, bad_criteria, property_unavailable, limit. Repetir la misma alerta
-- no crea otra ({ ok, duplicate }).
create or replace function alert_subscribe(p_kind text, p_name text, p_phone text, p_criteria jsonb, p_property_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  digits text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_phone text;
  p properties;
  crit jsonb := coalesce(p_criteria, '{}'::jsonb);
  existing uuid;
begin
  if p_kind not in ('search', 'price') then
    return jsonb_build_object('error', 'bad_kind');
  end if;
  if coalesce(trim(p_name), '') = '' or length(p_name) > 80 then
    return jsonb_build_object('error', 'name_required');
  end if;

  if length(digits) = 10 then
    v_phone := '52' || digits;
  elsif length(digits) = 12 and left(digits, 2) = '52' then
    v_phone := digits;
  elsif length(digits) = 13 and left(digits, 3) = '521' then
    v_phone := '52' || right(digits, 10);
  else
    return jsonb_build_object('error', 'bad_phone');
  end if;

  if jsonb_typeof(crit) <> 'object' or length(crit::text) > 1500 then
    return jsonb_build_object('error', 'bad_criteria');
  end if;

  if p_kind = 'price' then
    select * into p from properties where id = p_property_id and active and status = 'disponible';
    if not found then
      return jsonb_build_object('error', 'property_unavailable');
    end if;
    crit := '{}'::jsonb;
    select id into existing from property_alerts
      where active and kind = 'price' and phone = v_phone and property_id = p.id limit 1;
  else
    select id into existing from property_alerts
      where active and kind = 'search' and phone = v_phone and criteria = crit limit 1;
  end if;

  if existing is not null then
    return jsonb_build_object('ok', true, 'duplicate', true);
  end if;

  if (select count(*) from property_alerts where active and phone = v_phone) >= 5 then
    return jsonb_build_object('error', 'limit');
  end if;

  insert into property_alerts (kind, name, phone, criteria, property_id, price_at_subscribe)
  values (p_kind, trim(p_name), v_phone, crit, case when p_kind = 'price' then p.id end, case when p_kind = 'price' then p.price end);
  return jsonb_build_object('ok', true);
end;
$$;

-- Público: darse de baja con el token del aviso.
create or replace function alert_unsubscribe(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  found_id uuid;
begin
  update property_alerts set active = false where unsubscribe_token = p_token returning id into found_id;
  if found_id is null then
    return jsonb_build_object('error', 'not_found');
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

revoke execute on function alert_subscribe(text, text, text, jsonb, uuid) from public;
revoke execute on function alert_unsubscribe(text) from public;
grant execute on function alert_subscribe(text, text, text, jsonb, uuid) to anon, authenticated;
grant execute on function alert_unsubscribe(text) to anon, authenticated;

-- Quedan en el registro de actividad (solo nombres de columna).
do $$
begin
  if to_regclass('public.property_alerts') is not null and to_regprocedure('public.audit_row_change()') is not null then
    drop trigger if exists trg_audit_row_change on property_alerts;
    create trigger trg_audit_row_change after insert or update or delete on property_alerts
      for each row execute function audit_row_change();
  end if;
end;
$$;

-- Envío de las alertas: cada hora (la función solo manda de 8 am a 8 pm hora de
-- México) revisa qué avisos tocan y los manda por WhatsApp. Mismas credenciales
-- (Vault) y secretos que los avisos de Agenda. Variable opcional de la función:
-- SITE_URL (por omisión https://acl-propiedades.com), para armar los enlaces.
-- Requiere crear y aprobar en Meta Business Manager la plantilla de WhatsApp
-- "alerta_propiedad" (idioma es_MX), con 4 variables con nombre: nombre, aviso,
-- enlace y enlace_baja. Texto sugerido:
--   Hola {{nombre}}, {{aviso}} Míralo aquí: {{enlace}}. Si ya no quieres recibir
--   estos avisos, entra a: {{enlace_baja}}
-- La persona pidió los avisos ella misma en el sitio (consentimiento), y cada uno
-- trae su enlace de baja. Meta puede clasificar la plantilla como Marketing.
select cron.schedule(
  'alertas-propiedades',
  '0 * * * *',
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/alertas-propiedades',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'publishable_key'),
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'agenda_cron_secret')
    ),
    body := '{}'::jsonb
  );
  $$
);

-- ─────────────────────────────────────────────
-- Desglose de gastos por municipio y perfil (2026-09-30, apartado 'gastos')
-- Una fila por rubro: municipio + perfil (comprador/vendedor) + nombre + forma de
-- cobro (porcentaje sobre el precio o sobre el crédito, o monto fijo). Las cifras
-- las captura el equipo desde /admin/gastos: cambian por plaza y con el tiempo.
-- No guarda ni calcula el margen de utilidad de la oficina.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

create table if not exists expense_concepts (
  id uuid primary key default gen_random_uuid(),
  municipality text not null,
  profile text not null check (profile in ('comprador', 'vendedor')),
  name text not null,
  kind text not null check (kind in ('percent', 'fixed')),
  base text not null default 'price' check (base in ('price', 'credit')),
  value numeric not null default 0 check (value >= 0 and (kind <> 'percent' or value <= 100)),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_expense_concepts_lookup on expense_concepts(municipality, profile);

alter table expense_concepts enable row level security;

drop policy if exists "Rol con apartado gastos maneja expense_concepts" on expense_concepts;
create policy "Rol con apartado gastos maneja expense_concepts" on expense_concepts for all
  using (has_admin_section('gastos')) with check (has_admin_section('gastos'));

update admin_roles
set sections = array_append(sections, 'gastos')
where slug in ('admin', 'asesores') and not ('gastos' = any(sections));

-- ─────────────────────────────────────────────
-- Historial exacto de gastos por casa (2026-09-30)
-- Cada vez que el equipo guarda el desglose de una casa desde /admin/gastos, se
-- congela una copia: los rubros con el nombre, tipo, tarifa y MONTO exactos que
-- tenían en ese momento. Si después se actualiza la tarifa de un rubro en
-- expense_concepts (por ejemplo, sube el % de escrituración), los registros ya
-- guardados no cambian — es justo el punto: lo que se le mostró a esa casa en
-- su momento queda fijo, aunque el catálogo general se siga actualizando.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

create table if not exists expense_reports (
  id uuid primary key default gen_random_uuid(),
  property_id uuid references properties(id) on delete set null,
  house_name text not null, -- copia del nombre al guardar: sigue legible aunque la propiedad cambie de título o se borre
  municipality text not null,
  profile text not null check (profile in ('comprador', 'vendedor')),
  price numeric,
  credit numeric,
  total numeric not null default 0,
  created_by text,
  created_at timestamptz not null default now()
);

create index if not exists idx_expense_reports_property on expense_reports(property_id);
create index if not exists idx_expense_reports_house on expense_reports(house_name);

alter table expense_reports enable row level security;

drop policy if exists "Rol con apartado gastos maneja expense_reports" on expense_reports;
create policy "Rol con apartado gastos maneja expense_reports" on expense_reports for all
  using (has_admin_section('gastos')) with check (has_admin_section('gastos'));

create table if not exists expense_report_items (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references expense_reports(id) on delete cascade,
  name text not null,
  kind text not null check (kind in ('percent', 'fixed')),
  base text not null default 'price' check (base in ('price', 'credit')),
  rate_value numeric not null default 0,
  amount numeric not null default 0,
  sort_order integer not null default 0
);

create index if not exists idx_expense_report_items_report on expense_report_items(report_id);

alter table expense_report_items enable row level security;

drop policy if exists "Rol con apartado gastos maneja expense_report_items" on expense_report_items;
create policy "Rol con apartado gastos maneja expense_report_items" on expense_report_items for all
  using (has_admin_section('gastos')) with check (has_admin_section('gastos'));

-- ─────────────────────────────────────────────
-- Cotejo de inspección previo a avalúo: checklist en campo (estructura,
-- servicios, habitabilidad, exteriores), con foto opcional por criterio y
-- firma en pantalla. El estatus (verde/amarillo/rojo) se guarda tal como lo
-- calculó el cliente al guardar (regla vive en src/lib/propertyInspection.js)
-- para no tener que duplicar esa lógica en SQL, pero es 100% derivable del
-- propio checklist si algún día hace falta recalcularlo en la base.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

create table if not exists property_inspections (
  id uuid primary key default gen_random_uuid(),
  folio text not null,
  property_id uuid references properties(id) on delete set null,
  direccion text not null,
  inspector text not null,
  visited_at timestamptz not null default now(),
  checklist jsonb not null default '[]',
  estatus text not null check (estatus in ('verde', 'amarillo', 'rojo')),
  observaciones text,
  signature_data text,
  signed_by text,
  created_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_property_inspections_property on property_inspections(property_id);

alter table property_inspections enable row level security;

drop policy if exists "Rol con apartado inspecciones maneja property_inspections" on property_inspections;
create policy "Rol con apartado inspecciones maneja property_inspections" on property_inspections for all
  using (has_admin_section('inspecciones')) with check (has_admin_section('inspecciones'));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('inspection-photos', 'inspection-photos', false, 20971520, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set
  public = false,
  file_size_limit = 20971520,
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

drop policy if exists "Rol con apartado inspecciones ve fotos" on storage.objects;
create policy "Rol con apartado inspecciones ve fotos" on storage.objects
  for select using (bucket_id = 'inspection-photos' and has_admin_section('inspecciones'));

drop policy if exists "Rol con apartado inspecciones sube fotos" on storage.objects;
create policy "Rol con apartado inspecciones sube fotos" on storage.objects
  for insert with check (bucket_id = 'inspection-photos' and has_admin_section('inspecciones'));

drop policy if exists "Rol con apartado inspecciones borra fotos" on storage.objects;
create policy "Rol con apartado inspecciones borra fotos" on storage.objects
  for delete using (bucket_id = 'inspection-photos' and has_admin_section('inspecciones'));

update admin_roles
set sections = array_append(sections, 'inspecciones')
where slug = 'admin' and not ('inspecciones' = any(sections));

-- ─────────────────────────────────────────────
-- Editar un registro del historial de gastos (2026-09-30)
-- Antes solo se podía guardar o borrar; ahora también se puede corregir un
-- monto o el precio/crédito final de una casa ya guardada.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

alter table expense_reports add column if not exists updated_at timestamptz not null default now();

-- ─────────────────────────────────────────────
-- "Mis ventas" en el Panel principal para un asesor (2026-10-01)
-- Hasta ahora `ventas` solo era legible con el apartado 'reportes' (interno,
-- de oficina) — un asesor con login vinculado no podía ver ni sus propias
-- ventas sin ese apartado, que además da acceso a cifras de todo el equipo
-- y, si también tiene 'liquidaciones', al margen/comisión de la oficina.
-- Esta póliza adicional (se suma a la de arriba, no la reemplaza: en RLS
-- varias políticas permissive para el mismo comando se combinan con OR) le
-- deja leer solo sus propias filas — sin apartado nuevo, sin exponer nada
-- de otro asesor ni de la oficina. Insertar/editar/borrar una venta sigue
-- siendo exclusivo de 'reportes' (esta póliza es "for select" nada más).
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

drop policy if exists "Asesor ve sus propias ventas" on ventas;
create policy "Asesor ve sus propias ventas" on ventas for select
  using (my_advisor_id() is not null and my_advisor_id() = advisor_id);

-- ─────────────────────────────────────────────
-- Blog / artículos (2026-10-01, apartado 'blog'): contenido propio del sitio
-- para SEO ("Guía para comprar en La Comarca Lagunera" y similares),
-- administrable desde /admin/blog. Público en /blog y /blog/:slug, pero
-- SOLO lo publicado — a diferencia de `testimonials` (cuyo select público
-- es `using (true)`, filtrado solo en el cliente), aquí un borrador de
-- verdad no es legible por nadie fuera de un login de staff, porque puede
-- traer texto a medio escribir. El slug se genera del título con
-- slugify() (mismo helper que ya usan property_types) y debe ser único; si
-- el título se repite, el código del admin le agrega un sufijo corto al
-- guardar. Imágenes de portada van al bucket público 'blog-images' (arriba
-- en este archivo), subidas con el mismo uploadFiles() que ya usan
-- advisor-photos/property-images.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

create table if not exists blog_posts (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  slug text not null unique,
  excerpt text,
  body text not null,
  cover_image text,
  published boolean not null default false,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_blog_posts_published on blog_posts(published, published_at desc);

alter table blog_posts enable row level security;

drop policy if exists "Public lee blog publicado" on blog_posts;
create policy "Public lee blog publicado" on blog_posts for select using (published = true);

drop policy if exists "Authenticated administra blog" on blog_posts;
create policy "Authenticated administra blog" on blog_posts for all
  using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');

update admin_roles
set sections = array_append(sections, 'blog')
where slug = 'admin' and not ('blog' = any(sections));

-- ─────────────────────────────────────────────
-- Correo como alternativa a WhatsApp en alertas de propiedades (2026-10-01):
-- quien pide que le avisen de propiedades nuevas o bajas de precio puede
-- elegir recibirlo por correo en vez de WhatsApp. `contact_method` dice cuál
-- de los dos se usa; phone pasa a ser opcional (antes era obligatorio) y se
-- agrega email, con una constraint que exige el campo que corresponda según
-- el método — así nunca queda una alerta sin forma real de avisar. Lo manda
-- la misma Edge Function alertas-propiedades (ahora con rama de correo vía
-- Resend, variable RESEND_API_KEY) en la misma corrida de cada hora.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

alter table property_alerts add column if not exists contact_method text not null default 'whatsapp' check (contact_method in ('whatsapp', 'email'));
alter table property_alerts add column if not exists email text;
alter table property_alerts alter column phone drop not null;

alter table property_alerts drop constraint if exists property_alerts_contact_valid;
alter table property_alerts add constraint property_alerts_contact_valid check (
  (contact_method = 'whatsapp' and phone is not null) or (contact_method = 'email' and email is not null)
);

create index if not exists idx_property_alerts_email on property_alerts(email);

drop function if exists alert_subscribe(text, text, text, jsonb, uuid);

-- Público: suscribirse. Devuelve { ok } o { error }: bad_kind, bad_contact_method,
-- name_required, bad_phone, bad_email, bad_criteria, property_unavailable, limit.
-- Repetir la misma alerta no crea otra ({ ok, duplicate }).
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
  if p_kind not in ('search', 'price') then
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

  if p_kind = 'price' then
    select * into p from properties where id = p_property_id and active and status = 'disponible';
    if not found then
      return jsonb_build_object('error', 'property_unavailable');
    end if;
    crit := '{}'::jsonb;
    select id into existing from property_alerts
      where active and kind = 'price' and contact_method = v_method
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
  values (p_kind, trim(p_name), v_phone, v_email, v_method, crit, case when p_kind = 'price' then p.id end, case when p_kind = 'price' then p.price end);
  return jsonb_build_object('ok', true);
end;
$$;

revoke execute on function alert_subscribe(text, text, text, jsonb, uuid, text, text) from public;
grant execute on function alert_subscribe(text, text, text, jsonb, uuid, text, text) to anon, authenticated;

-- ─────────────────────────────────────────────
-- Estimación de valor · mercado en internet (2026-10-02) — cada consulta de
-- precios que hace api/market-comps.js (Claude con búsqueda web) se guarda como
-- una "foto" del mercado de la zona: los anuncios encontrados (comps), el
-- resumen y lo que costó. Sirve de historial y de caché de 24 h (no se paga dos
-- veces por la misma zona). Solo internas: RLS con el apartado 'valuacion'.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────
create table if not exists market_snapshots (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  created_by text,
  zone_name text not null,
  municipality text not null default '',
  property_type text not null default 'casa' check (property_type in ('casa', 'departamento', 'terreno')),
  basis text not null default 'built' check (basis in ('built', 'land')),
  comps jsonb not null default '[]'::jsonb,
  summary jsonb not null default '{}'::jsonb,
  notes text,
  usage jsonb not null default '{}'::jsonb
);
create index if not exists idx_market_snapshots_zona on market_snapshots(lower(zone_name), created_at desc);

alter table market_snapshots enable row level security;

drop policy if exists "Rol con apartado valuacion maneja market_snapshots" on market_snapshots;
create policy "Rol con apartado valuacion maneja market_snapshots" on market_snapshots for all
  using (has_admin_section('valuacion')) with check (has_admin_section('valuacion'));

-- ─────────────────────────────────────────────
-- Construcción · niveles (2026-10-02) — varios pisos por proyecto (planta baja,
-- planta alta…). `construccion_niveles` + `nivel_id` en cuartos y objetos.
-- Los proyectos que ya existen NO necesitan migración: sus cuartos quedan con
-- nivel_id nulo y la pantalla les crea "Planta baja" al abrirlos (se guarda en
-- el siguiente cambio). Mismo acceso que el resto de construccion_*.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────
create table if not exists construccion_niveles (
  id uuid primary key default gen_random_uuid(),
  proyecto_id uuid not null references construccion_proyectos(id) on delete cascade,
  nombre text not null,
  orden int not null default 0
);

create index if not exists idx_construccion_niveles_proyecto on construccion_niveles(proyecto_id);

alter table construccion_habitaciones add column if not exists nivel_id uuid references construccion_niveles(id) on delete set null;

do $$
begin
  if to_regclass('public.construccion_objetos') is not null then
    execute 'alter table construccion_objetos add column if not exists nivel_id uuid references construccion_niveles(id) on delete set null';
  end if;
end $$;

alter table construccion_niveles enable row level security;

drop policy if exists "Authenticated manage construccion_niveles" on construccion_niveles;
create policy "Authenticated manage construccion_niveles" on construccion_niveles for all
  using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');

-- ─────────────────────────────────────────────
-- Construcción · fotos por cuarto (2026-10-02) — fotos con una nota cada una,
-- para el reporte con membrete (ficha PDF). `proyecto_id` SÍ cascada al borrar
-- el proyecto; `habitacion_id` NO lleva llave foránea a propósito:
-- pushConstruccionProyecto borra y reinserta las habitaciones en cada
-- guardado (conservan el mismo id, pero la fila física es otra) y si esta
-- tabla cascadeara por ahí se perderían las fotos con solo mover un muro. La
-- pantalla borra las fotos de una habitación a mano cuando se elimina ese
-- cuarto (deleteConstruccionFotosDeHabitacion). Bucket privado
-- (construccion-fotos, 20 MB, solo imágenes); mismo acceso que el resto de
-- construccion_*.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────
create table if not exists construccion_fotos (
  id uuid primary key default gen_random_uuid(),
  proyecto_id uuid not null references construccion_proyectos(id) on delete cascade,
  habitacion_id uuid not null,
  file_path text not null,
  nota text,
  orden int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists idx_construccion_fotos_proyecto on construccion_fotos(proyecto_id);
create index if not exists idx_construccion_fotos_habitacion on construccion_fotos(habitacion_id);

alter table construccion_fotos enable row level security;

drop policy if exists "Authenticated manage construccion_fotos" on construccion_fotos;
create policy "Authenticated manage construccion_fotos" on construccion_fotos for all
  using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('construccion-fotos', 'construccion-fotos', false, 20971520, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set
  public = false,
  file_size_limit = 20971520,
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

drop policy if exists "Authenticated view construccion fotos" on storage.objects;
create policy "Authenticated view construccion fotos" on storage.objects
  for select using (bucket_id = 'construccion-fotos' and auth.role() = 'authenticated');

drop policy if exists "Authenticated upload construccion fotos" on storage.objects;
create policy "Authenticated upload construccion fotos" on storage.objects
  for insert with check (bucket_id = 'construccion-fotos' and auth.role() = 'authenticated');

drop policy if exists "Authenticated delete construccion fotos" on storage.objects;
create policy "Authenticated delete construccion fotos" on storage.objects
  for delete using (bucket_id = 'construccion-fotos' and auth.role() = 'authenticated');

-- ─────────────────────────────────────────────
-- Construcción · fondo por nivel (2026-10-02) — imagen de fondo (plano
-- escaneado, foto de un croquis…) para calcar encima en "Plano completo", a
-- escala real. Una fila por nivel (unique en nivel_id, upsert desde la
-- pantalla). `nivel_id` NO lleva llave foránea a propósito, mismo motivo que
-- construccion_fotos.habitacion_id: pushConstruccionProyecto borra y
-- reinserta los niveles en cada guardado del plano (conservan el mismo id,
-- pero la fila física es otra), y si cascadeara por ahí se perdería el fondo
-- con solo mover un muro. La única cascada real es por proyecto_id. Bucket
-- privado (construccion-fondos, 20 MB, solo imágenes); mismo acceso que el
-- resto de construccion_*.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────
create table if not exists construccion_fondos (
  id uuid primary key default gen_random_uuid(),
  proyecto_id uuid not null references construccion_proyectos(id) on delete cascade,
  nivel_id uuid not null unique,
  file_path text not null,
  x_m numeric not null default 0,
  z_m numeric not null default 0,
  width_m numeric not null,
  height_m numeric not null,
  opacidad numeric not null default 0.5,
  created_at timestamptz not null default now()
);
create index if not exists idx_construccion_fondos_proyecto on construccion_fondos(proyecto_id);

alter table construccion_fondos enable row level security;

drop policy if exists "Authenticated manage construccion_fondos" on construccion_fondos;
create policy "Authenticated manage construccion_fondos" on construccion_fondos for all
  using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('construccion-fondos', 'construccion-fondos', false, 20971520, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set
  public = false,
  file_size_limit = 20971520,
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

drop policy if exists "Authenticated view construccion fondos" on storage.objects;
create policy "Authenticated view construccion fondos" on storage.objects
  for select using (bucket_id = 'construccion-fondos' and auth.role() = 'authenticated');

drop policy if exists "Authenticated upload construccion fondos" on storage.objects;
create policy "Authenticated upload construccion fondos" on storage.objects
  for insert with check (bucket_id = 'construccion-fondos' and auth.role() = 'authenticated');

drop policy if exists "Authenticated update construccion fondos" on storage.objects;
create policy "Authenticated update construccion fondos" on storage.objects
  for update using (bucket_id = 'construccion-fondos' and auth.role() = 'authenticated');

drop policy if exists "Authenticated delete construccion fondos" on storage.objects;
create policy "Authenticated delete construccion fondos" on storage.objects
  for delete using (bucket_id = 'construccion-fondos' and auth.role() = 'authenticated');

-- ─────────────────────────────────────────────
-- Construcción · croquis a borrador con IA (2026-10-02) — api/sketch-to-plan.js
-- le pide a Claude (visión, sin búsqueda web) que transcriba los cuartos de la
-- foto de un croquis a mano. Esta tabla NO guarda la imagen ni el resultado,
-- solo una fila por consulta (quién y cuándo) para el tope diario — mismo
-- propósito que el conteo de market_snapshots en api/market-comps.js, pero
-- sin nada que mostrar en pantalla (no hay caché: cada croquis es distinto).
-- Requiere el apartado 'construccion' bajo el JWT de quien llama (igual que
-- market-comps exige 'valuacion'), no solo estar autenticado.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────
create table if not exists construccion_sketch_usage (
  id uuid primary key default gen_random_uuid(),
  created_by text,
  created_at timestamptz not null default now()
);
create index if not exists idx_construccion_sketch_usage_created on construccion_sketch_usage(created_at desc);

alter table construccion_sketch_usage enable row level security;

drop policy if exists "Rol con apartado construccion usa sketch_usage" on construccion_sketch_usage;
create policy "Rol con apartado construccion usa sketch_usage" on construccion_sketch_usage for all
  using (has_admin_section('construccion')) with check (has_admin_section('construccion'));

-- ─────────────────────────────────────────────
-- Construcción · materiales por tipo de zona (2026-10)
-- `usos`: usos de zona a los que aplica un material (p. ej. {oficina,sala_juntas}); vacío o null = todas.
-- Re-ejecutable. Si no se corre, el catálogo funciona igual (sin el filtro "Aplica a" guardado).
-- ─────────────────────────────────────────────
alter table construccion_catalogo_materiales add column if not exists usos text[] not null default '{}';

-- ─────────────────────────────────────────────
-- Construcción · estilos de puertas y ventanas (2026-10)
-- `estilo`: variante de la abertura (doble, corrediza, cochera, fija, ventanal…). Null = estilo básico.
-- Re-ejecutable. Si no se corre, las aberturas se guardan igual pero sin su estilo.
-- ─────────────────────────────────────────────
alter table construccion_aberturas add column if not exists estilo text;

-- ─────────────────────────────────────────────
-- Construcción · acabados por zona (2026-10)
-- Las columnas tipo_piso / tipo_pared / tipo_techo ya estaban en la tabla original; este bloque solo se
-- asegura de que existan (re-ejecutable). Guardan el id del acabado elegido (porcelanato, pintura_azul,
-- dos_aguas_teja…). Si no existieran, todo funciona pero los acabados no sobreviven a recargar.
-- ─────────────────────────────────────────────
alter table construccion_habitaciones add column if not exists tipo_piso text;
alter table construccion_habitaciones add column if not exists tipo_pared text;
alter table construccion_habitaciones add column if not exists tipo_techo text;

-- ─────────────────────────────────────────────
-- Datos personales pegados al cliente (2026-10-06)
-- Fecha de nacimiento, estado civil, domicilio, RFC, CURP e identificación
-- oficial — se pedían solo al abrir un perfilamiento (vendedor o
-- comprador); ahora se capturan ya desde el alta/edición del cliente
-- (mismas llaves que perfilamientos/perfilamientos_comprador) para que un
-- perfilamiento nuevo se precargue con ellos sin tener que volver a
-- teclearlos (ver vendedorInitialValues/compradorInitialValues).
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

alter table clients add column if not exists fecha_nacimiento date;
alter table clients add column if not exists estado_civil text check (estado_civil is null or estado_civil in ('Soltero', 'Casado', 'Divorciado', 'Viudo', 'Unión libre'));
alter table clients add column if not exists domicilio text;
alter table clients add column if not exists rfc text check (rfc is null or rfc ~ '^[A-ZÑ&]{4}[0-9]{6}[A-Z0-9]{3}$');
alter table clients add column if not exists curp text check (curp is null or curp ~ '^[A-Z]{4}[0-9]{6}[HM][A-Z]{5}[A-Z0-9]{2}$');
alter table clients add column if not exists identificacion_oficial text;
-- Cifrado de la contraseña del portal de crédito (2026-10)
--
-- Hasta ahora `clients.contrasena_portal` y `perfilamientos_comprador.
-- contrasena_portal` guardaban la contraseña del portal de crédito del
-- comprador (INFONAVIT/FOVISSSTE/banco) en texto plano — ver el riesgo
-- aceptado documentado en README.md. Este bloque la cifra en la columna
-- (pgcrypto + una llave en Supabase Vault, que nunca vive en este archivo
-- ni en el repo) sin cambiar nada del front: la app sigue mandando y
-- recibiendo la contraseña en claro exactamente igual que antes, solo que
-- lo que queda guardado en la tabla ya no es legible sin la llave.
--
-- Qué SÍ resuelve: un volcado de la base (pg_dump, una copia de seguridad,
-- un acceso directo a la tabla que no pase por la app) ya no expone la
-- contraseña real, solo el cifrado. Qué NO resuelve: quien ya puede usar el
-- panel con el apartado 'clientes' (como hoy) sigue viendo la contraseña en
-- claro — ese acceso es intencional, lo pide el negocio para ayudar al
-- cliente a entrar a su portal — y si la llave de Vault también se
-- comprometiera, el cifrado no protege nada. No es un reemplazo de tener
-- Supabase Vault bien resguardado, es una capa más.
--
-- PASO MANUAL, UNA SOLA VEZ, ANTES de correr el resto de este bloque (la
-- llave no se puede traer ya escrita en este archivo: tiene que vivir solo
-- en tu Supabase). En el SQL Editor, con tu propia frase larga y aleatoria:
--   select vault.create_secret('<tu-frase-larga-y-aleatoria>', 'portal_password_key');
-- Si ya existe y quieres rotarla:
--   select vault.update_secret(id, '<frase-nueva>') from vault.secrets where name = 'portal_password_key';
-- (rotar la llave inutiliza lo ya cifrado con la anterior — re-captura esas
-- contraseñas después de rotar, o descífralas con la llave vieja antes).
--
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor,
-- siempre que ya hayas creado el secreto una vez)
-- ─────────────────────────────────────────────

-- Supabase instala las extensiones en el esquema `extensions`, no en
-- `public` — de ahí que las dos funciones de abajo agreguen `extensions` a
-- su search_path, si no `pgp_sym_encrypt`/`pgp_sym_decrypt` no se encuentran.
create extension if not exists pgcrypto with schema extensions;

-- Única forma de leer la llave: una función privada, sin EXECUTE para nadie
-- más que su dueño (mismo patrón que has_admin_section/_visit_report_payload).
create or replace function _portal_password_key()
returns text
language sql
stable
security definer
set search_path = public, vault
as $$
  select decrypted_secret from vault.decrypted_secrets where name = 'portal_password_key' limit 1;
$$;
revoke all on function _portal_password_key() from public, anon, authenticated;

-- Prefijo que marca un valor ya cifrado por esta función: permite volver a
-- correr este bloque sin cifrar dos veces, y que el trigger de abajo sepa
-- distinguir "el asesor tecleó una contraseña nueva" de "esto ya es cifrado".
create or replace function _encrypt_portal_password(plain text)
returns text
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  key text := _portal_password_key();
begin
  if plain is null or plain = '' then
    return null;
  end if;
  if left(plain, 6) = 'encv1:' then
    return plain; -- ya viene cifrado (re-ejecución de este bloque sobre una fila ya migrada)
  end if;
  if key is null then
    raise exception 'portal_password_key no está configurada en Vault — ver instrucciones en schema.sql';
  end if;
  return 'encv1:' || encode(pgp_sym_encrypt(plain, key), 'base64');
end;
$$;
revoke all on function _encrypt_portal_password(text) from public, anon, authenticated;

-- Esta sí la llama la app (a través de las vistas de abajo): cualquier
-- autenticado puede invocarla, pero sin una fila real de clients/
-- perfilamientos_comprador (bloqueada por RLS a quien no tenga el apartado
-- 'clientes') no hay ningún cifrado real que pasarle — y por si alguien
-- guardó una copia de un cifrado antes de perder ese apartado, también se
-- revisa aquí adentro, no solo en la vista.
create or replace function _decrypt_portal_password(value text)
returns text
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
declare
  key text := _portal_password_key();
begin
  if value is null or value = '' then
    return null;
  end if;
  if not has_admin_section('clientes') then
    raise exception 'No autorizado';
  end if;
  if left(value, 6) <> 'encv1:' then
    return value; -- fila que aún no se migró (no debería pasar después del update de abajo)
  end if;
  if key is null then
    raise exception 'portal_password_key no está configurada en Vault — ver instrucciones en schema.sql';
  end if;
  return pgp_sym_decrypt(decode(substring(value from 7), 'base64'), key);
end;
$$;
revoke all on function _decrypt_portal_password(text) from public, anon;
grant execute on function _decrypt_portal_password(text) to authenticated;

-- Cifra automáticamente al guardar, sin que la app tenga que cambiar nada:
-- sigue mandando la contraseña en claro en el insert/update de siempre.
create or replace function _encrypt_portal_password_trigger()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.contrasena_portal := _encrypt_portal_password(new.contrasena_portal);
  return new;
end;
$$;
revoke all on function _encrypt_portal_password_trigger() from public, anon, authenticated;

drop trigger if exists encrypt_contrasena_portal on clients;
create trigger encrypt_contrasena_portal
  before insert or update of contrasena_portal on clients
  for each row execute function _encrypt_portal_password_trigger();

drop trigger if exists encrypt_contrasena_portal on perfilamientos_comprador;
create trigger encrypt_contrasena_portal
  before insert or update of contrasena_portal on perfilamientos_comprador
  for each row execute function _encrypt_portal_password_trigger();

-- Migra lo que ya estaba guardado en texto plano (no toca lo que ya tenga el
-- prefijo, así que correr esto de nuevo no vuelve a cifrar nada dos veces).
update clients
set contrasena_portal = _encrypt_portal_password(contrasena_portal)
where contrasena_portal is not null and left(contrasena_portal, 6) <> 'encv1:';

update perfilamientos_comprador
set contrasena_portal = _encrypt_portal_password(contrasena_portal)
where contrasena_portal is not null and left(contrasena_portal, 6) <> 'encv1:';

-- Vistas de SOLO LECTURA que la app usa en vez de la tabla para traer la
-- contraseña ya descifrada (nunca para guardar — el insert/update sigue
-- yendo a la tabla real, donde el trigger de arriba cifra). `security_invoker
-- = true` es imprescindible: sin esto, Postgres evaluaría el RLS de la vista
-- con los permisos de quien la creó (saltándose has_admin_section('clientes')
-- de la tabla real) en vez de con los de quien realmente consulta.
-- Si se agrega una columna nueva a `clients` o a `perfilamientos_comprador`,
-- hay que agregarla también aquí para que no desaparezca de estas vistas.
create or replace view clients_decrypted
with (security_invoker = true) as
select
  id, name, type, email, phone, notes, active, created_at, updated_at,
  nss, _decrypt_portal_password(contrasena_portal) as contrasena_portal, numero_credito,
  referencia1_nombre, referencia1_telefono, referencia1_correo, referencia1_direccion,
  referencia2_nombre, referencia2_telefono, referencia2_correo, referencia2_direccion,
  razon_social, registro_patronal, tel_empresa
from clients;
grant select on clients_decrypted to authenticated;

create or replace view perfilamientos_comprador_decrypted
with (security_invoker = true) as
select
  id, cliente_id, nombre, nss, telefono,
  _decrypt_portal_password(contrasena_portal) as contrasena_portal,
  fecha_nacimiento, estado_civil, domicilio, correo, curp, rfc,
  registro_patronal, tel_empresa, razon_social,
  referencia1_nombre, referencia1_telefono, referencia1_correo, referencia1_direccion,
  referencia2_nombre, referencia2_telefono, referencia2_correo, referencia2_direccion,
  usuario_creo, fecha_creacion, fecha_modificacion
from perfilamientos_comprador;
grant select on perfilamientos_comprador_decrypted to authenticated;

-- Último paso manual: si tu proyecto no recarga el caché de la API solo,
-- fuerza la recarga para que PostgREST vea las vistas nuevas:
--   select pg_notify('pgrst', 'reload schema');

-- ─────────────────────────────────────────────
-- RLS por apartado para las tablas que faltaban (2026-10)
--
-- Hasta este bloque, solo Clientes/Liquidaciones/Visitas/Bitácora/Reportes/
-- Valuación/Agenda/Secretaria/Inspecciones/Gastos/Prospectos/Documentos
-- legales/Roles bloqueaban de verdad por apartado en la base de datos (ver
-- "Roles y accesos" arriba). El resto —Zonas, Asesores, Propiedades/Naves
-- Industriales, Mensajes, Materiales, Remodelaciones, Testimonios, Blog y
-- Construcción— solo se ocultaban del menú y las rutas: cualquier cuenta
-- con sesión iniciada podía leerlas/escribirlas igual por la API de
-- Supabase, tuviera o no ese apartado en su rol. Este bloque cierra esa
-- brecha con el mismo patrón ya usado arriba (has_admin_section(...)).
--
-- Dónde SIGUE siendo pública la lectura (zonas, tipos de propiedad,
-- amenidades, asesores, propiedades, testimonios, blog publicado, fotos/
-- videos de propiedad, asesor y blog): sin cambios — esas tablas ya tenían
-- su propia política pública independiente ("Public can read ..."), así que
-- esto solo cierra escritura (insert/update/delete) a quien no tenga el
-- apartado. Construcción, Remodelaciones y Materiales son 100% internas
-- (nunca tuvieron lectura pública), así que ahí el cambio cierra también la
-- lectura.
--
-- Propiedades/Naves Industriales comparten la misma tabla `properties`
-- desde siempre (ver el bloque "Naves Industriales pasa a tener su propio
-- apartado" más arriba, que ya avisaba que esto quedaba pendiente): un rol
-- puede tener cualquiera de los dos apartados por separado, así que la
-- política exige uno U OTRO, nunca los dos a la vez.
--
-- ⚠️ IMPORTANTE antes de correr este bloque: revisa en /admin/roles que
-- cada rol que de verdad necesita cada uno de estos apartados ya lo tenga
-- marcado (el rol "Administrador" ya tiene todos). Una cuenta cuyo rol no
-- traiga el apartado correspondiente empieza a recibir 0 filas de esa tabla
-- en cuanto esto se corre — ya no por el menú, sino por la base de datos.
--
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

-- Zonas (zonas, tipos de propiedad y amenidades se administran juntos en
-- /admin/zonas, mismo apartado los tres).
drop policy if exists "Authenticated manage zones" on zones;
create policy "Rol con apartado zonas maneja zones" on zones for all
  using (has_admin_section('zonas')) with check (has_admin_section('zonas'));

drop policy if exists "Authenticated manage property_types" on property_types;
create policy "Rol con apartado zonas maneja property_types" on property_types for all
  using (has_admin_section('zonas')) with check (has_admin_section('zonas'));

drop policy if exists "Authenticated manage amenities_catalog" on amenities_catalog;
create policy "Rol con apartado zonas maneja amenities_catalog" on amenities_catalog for all
  using (has_admin_section('zonas')) with check (has_admin_section('zonas'));

-- Asesores
drop policy if exists "Authenticated manage advisors" on advisors;
create policy "Rol con apartado asesores maneja advisors" on advisors for all
  using (has_admin_section('asesores')) with check (has_admin_section('asesores'));

drop policy if exists "Authenticated can upload advisor photos" on storage.objects;
create policy "Rol con apartado asesores sube fotos de asesor" on storage.objects
  for insert with check (bucket_id = 'advisor-photos' and has_admin_section('asesores'));

drop policy if exists "Authenticated can delete advisor photos" on storage.objects;
create policy "Rol con apartado asesores borra fotos de asesor" on storage.objects
  for delete using (bucket_id = 'advisor-photos' and has_admin_section('asesores'));

-- Propiedades / Naves Industriales: mismas tablas, apartados distintos —
-- cualquiera de los dos basta (ver nota arriba).
drop policy if exists "Authenticated manage properties" on properties;
create policy "Rol con apartado propiedades o naves_industriales maneja properties" on properties for all
  using (has_admin_section('propiedades') or has_admin_section('naves_industriales'))
  with check (has_admin_section('propiedades') or has_admin_section('naves_industriales'));

drop policy if exists "Authenticated manage property_advisors" on property_advisors;
create policy "Rol con apartado propiedades o naves_industriales maneja property_advisors" on property_advisors for all
  using (has_admin_section('propiedades') or has_admin_section('naves_industriales'))
  with check (has_admin_section('propiedades') or has_admin_section('naves_industriales'));

drop policy if exists "Authenticated read property_changes" on property_changes;
create policy "Rol con apartado propiedades o naves_industriales lee property_changes" on property_changes for select
  using (has_admin_section('propiedades') or has_admin_section('naves_industriales'));

drop policy if exists "Authenticated can upload property images" on storage.objects;
create policy "Rol con apartado propiedades o naves sube fotos de propiedad" on storage.objects
  for insert with check (bucket_id = 'property-images' and (has_admin_section('propiedades') or has_admin_section('naves_industriales')));

drop policy if exists "Authenticated can delete property images" on storage.objects;
create policy "Rol con apartado propiedades o naves borra fotos de propiedad" on storage.objects
  for delete using (bucket_id = 'property-images' and (has_admin_section('propiedades') or has_admin_section('naves_industriales')));

drop policy if exists "Authenticated can upload property videos" on storage.objects;
create policy "Rol con apartado propiedades o naves sube videos de propiedad" on storage.objects
  for insert with check (bucket_id = 'property-videos' and (has_admin_section('propiedades') or has_admin_section('naves_industriales')));

drop policy if exists "Authenticated can delete property videos" on storage.objects;
create policy "Rol con apartado propiedades o naves borra videos de propiedad" on storage.objects
  for delete using (bucket_id = 'property-videos' and (has_admin_section('propiedades') or has_admin_section('naves_industriales')));

-- Mensajes (el insert público del formulario de contacto no se toca)
drop policy if exists "Authenticated read contact messages" on contact_messages;
create policy "Rol con apartado mensajes lee contact_messages" on contact_messages for select
  using (has_admin_section('mensajes'));

drop policy if exists "Authenticated update contact messages" on contact_messages;
create policy "Rol con apartado mensajes actualiza contact_messages" on contact_messages for update
  using (has_admin_section('mensajes')) with check (has_admin_section('mensajes'));

drop policy if exists "Authenticated delete contact messages" on contact_messages;
create policy "Rol con apartado mensajes borra contact_messages" on contact_messages for delete
  using (has_admin_section('mensajes'));

-- Materiales (catálogo de materiales y de mano de obra, misma pantalla)
drop policy if exists "Authenticated manage materials_catalog" on materials_catalog;
create policy "Rol con apartado materiales maneja materials_catalog" on materials_catalog for all
  using (has_admin_section('materiales')) with check (has_admin_section('materiales'));

drop policy if exists "Authenticated manage labor_catalog" on labor_catalog;
create policy "Rol con apartado materiales maneja labor_catalog" on labor_catalog for all
  using (has_admin_section('materiales')) with check (has_admin_section('materiales'));

-- Remodelaciones
drop policy if exists "Authenticated manage remodel_projects" on remodel_projects;
create policy "Rol con apartado remodelaciones maneja remodel_projects" on remodel_projects for all
  using (has_admin_section('remodelaciones')) with check (has_admin_section('remodelaciones'));

drop policy if exists "Authenticated manage remodel_progress_entries" on remodel_progress_entries;
create policy "Rol con apartado remodelaciones maneja remodel_progress_entries" on remodel_progress_entries for all
  using (has_admin_section('remodelaciones')) with check (has_admin_section('remodelaciones'));

drop policy if exists "Authenticated can view remodel progress photos" on storage.objects;
create policy "Rol con apartado remodelaciones ve fotos de avance" on storage.objects
  for select using (bucket_id = 'remodel-progress' and has_admin_section('remodelaciones'));

drop policy if exists "Authenticated can upload remodel progress photos" on storage.objects;
create policy "Rol con apartado remodelaciones sube fotos de avance" on storage.objects
  for insert with check (bucket_id = 'remodel-progress' and has_admin_section('remodelaciones'));

drop policy if exists "Authenticated can delete remodel progress photos" on storage.objects;
create policy "Rol con apartado remodelaciones borra fotos de avance" on storage.objects
  for delete using (bucket_id = 'remodel-progress' and has_admin_section('remodelaciones'));

-- Testimonios (la lectura pública de testimonios publicados no se toca)
drop policy if exists "Authenticated manage testimonials" on testimonials;
create policy "Rol con apartado testimonios maneja testimonials" on testimonials for all
  using (has_admin_section('testimonios')) with check (has_admin_section('testimonios'));

-- Blog (la lectura pública de entradas publicadas no se toca). Depende del
-- bloque "Blog" que crea `blog_posts` y el bucket `blog-images` más arriba
-- en este archivo — si no se ha corrido (el blog no está desplegado en el
-- proyecto, como en producción al 2026-10), esta parte falla con "relation
-- blog_posts does not exist"; sáltatela hasta que exista esa tabla.
drop policy if exists "Authenticated administra blog" on blog_posts;
create policy "Rol con apartado blog administra blog_posts" on blog_posts for all
  using (has_admin_section('blog')) with check (has_admin_section('blog'));

drop policy if exists "Authenticated can upload blog images" on storage.objects;
create policy "Rol con apartado blog sube imágenes de blog" on storage.objects
  for insert with check (bucket_id = 'blog-images' and has_admin_section('blog'));

drop policy if exists "Authenticated can delete blog images" on storage.objects;
create policy "Rol con apartado blog borra imágenes de blog" on storage.objects
  for delete using (bucket_id = 'blog-images' and has_admin_section('blog'));

-- Construcción (todas 100% internas, nunca tuvieron lectura pública)
drop policy if exists "Authenticated manage construccion_proyectos" on construccion_proyectos;
create policy "Rol con apartado construccion maneja construccion_proyectos" on construccion_proyectos for all
  using (has_admin_section('construccion')) with check (has_admin_section('construccion'));

drop policy if exists "Authenticated manage construccion_habitaciones" on construccion_habitaciones;
create policy "Rol con apartado construccion maneja construccion_habitaciones" on construccion_habitaciones for all
  using (has_admin_section('construccion')) with check (has_admin_section('construccion'));

drop policy if exists "Authenticated manage construccion_muros" on construccion_muros;
create policy "Rol con apartado construccion maneja construccion_muros" on construccion_muros for all
  using (has_admin_section('construccion')) with check (has_admin_section('construccion'));

drop policy if exists "Authenticated manage construccion_aberturas" on construccion_aberturas;
create policy "Rol con apartado construccion maneja construccion_aberturas" on construccion_aberturas for all
  using (has_admin_section('construccion')) with check (has_admin_section('construccion'));

drop policy if exists "Authenticated manage construccion_catalogo_materiales" on construccion_catalogo_materiales;
create policy "Rol con apartado construccion maneja construccion_catalogo_materiales" on construccion_catalogo_materiales for all
  using (has_admin_section('construccion')) with check (has_admin_section('construccion'));

drop policy if exists "Authenticated manage construccion_objetos" on construccion_objetos;
create policy "Rol con apartado construccion maneja construccion_objetos" on construccion_objetos for all
  using (has_admin_section('construccion')) with check (has_admin_section('construccion'));

drop policy if exists "Authenticated manage construccion_niveles" on construccion_niveles;
create policy "Rol con apartado construccion maneja construccion_niveles" on construccion_niveles for all
  using (has_admin_section('construccion')) with check (has_admin_section('construccion'));

drop policy if exists "Authenticated manage construccion_fotos" on construccion_fotos;
create policy "Rol con apartado construccion maneja construccion_fotos" on construccion_fotos for all
  using (has_admin_section('construccion')) with check (has_admin_section('construccion'));

drop policy if exists "Authenticated view construccion fotos" on storage.objects;
create policy "Rol con apartado construccion ve fotos" on storage.objects
  for select using (bucket_id = 'construccion-fotos' and has_admin_section('construccion'));

drop policy if exists "Authenticated upload construccion fotos" on storage.objects;
create policy "Rol con apartado construccion sube fotos" on storage.objects
  for insert with check (bucket_id = 'construccion-fotos' and has_admin_section('construccion'));

drop policy if exists "Authenticated delete construccion fotos" on storage.objects;
create policy "Rol con apartado construccion borra fotos" on storage.objects
  for delete using (bucket_id = 'construccion-fotos' and has_admin_section('construccion'));

drop policy if exists "Authenticated manage construccion_fondos" on construccion_fondos;
create policy "Rol con apartado construccion maneja construccion_fondos" on construccion_fondos for all
  using (has_admin_section('construccion')) with check (has_admin_section('construccion'));

drop policy if exists "Authenticated view construccion fondos" on storage.objects;
create policy "Rol con apartado construccion ve fondos" on storage.objects
  for select using (bucket_id = 'construccion-fondos' and has_admin_section('construccion'));

drop policy if exists "Authenticated upload construccion fondos" on storage.objects;
create policy "Rol con apartado construccion sube fondos" on storage.objects
  for insert with check (bucket_id = 'construccion-fondos' and has_admin_section('construccion'));

drop policy if exists "Authenticated update construccion fondos" on storage.objects;
create policy "Rol con apartado construccion actualiza fondos" on storage.objects
  for update using (bucket_id = 'construccion-fondos' and has_admin_section('construccion'));

drop policy if exists "Authenticated delete construccion fondos" on storage.objects;
create policy "Rol con apartado construccion borra fondos" on storage.objects
  for delete using (bucket_id = 'construccion-fondos' and has_admin_section('construccion'));

-- ─────────────────────────────────────────────
-- Portal de documentos para clientes (autoservicio) (2026-10)
--
-- El cliente NUNCA entrega credenciales del SAT ni de gob.mx: descarga su
-- propia Constancia de Situación Fiscal y su Acta de Nacimiento desde los
-- portales oficiales y sube el PDF aquí. El acceso es por un enlace privado
-- con token (/documentos/<token>, igual patrón que /informe/<token> y
-- /firmar/<token>: nada de login de cliente) que SOLO el asesor genera y
-- comparte desde /admin/clientes/:id/documentos — el cliente no se puede
-- autoregistrar.
--
-- Reutiliza client_documents (no se crea una tabla aparte): se le agregan
-- columnas para distinguir el origen (asesor vs. portal), guardar lo que
-- la extracción automática (texto + QR del PDF) encontró, y el estado de
-- revisión. El archivo sigue viviendo en el mismo bucket privado
-- client-documents, con el mismo esquema de ruta `${client_id}/...` que ya
-- usa el panel — así AdminClientDocuments.jsx no necesita cambiar cómo
-- pide las URLs firmadas.
--
-- Quién escribe qué:
-- · api/portal-upload.js (función de Vercel) usa SUPABASE_SERVICE_ROLE_KEY
--   para subir el archivo validado a Storage e insertar la fila — valida el
--   token, el tipo real del archivo y el límite de intentos ANTES de
--   escribir nada (igual que ya hacen las Edge Functions de Agenda con esa
--   misma llave). El estado de revisión que calcula ('valido' o
--   'requiere_revision') es solo una sugerencia automática: nunca
--   'rechazado' por sí sola — eso lo decide siempre una persona.
-- · portal_token_status / portal_register_consent / portal_confirm_document
--   son las únicas funciones que puede llamar el navegador del cliente
--   (anon, sin sesión) — security definer, cada una revisa el token por su
--   cuenta antes de leer o escribir nada.
-- · Generar/revocar el enlace y aprobar/rechazar un documento los hace el
--   asesor con su sesión normal, bajo las políticas RLS de siempre
--   (has_admin_section('clientes')) — no hace falta una función aparte.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

alter table client_documents add column if not exists source text not null default 'admin_capture'
  check (source in ('admin_capture', 'client_portal'));
alter table client_documents add column if not exists file_kind text not null default 'document'
  check (file_kind in ('document', 'backup_image'));
alter table client_documents add column if not exists extracted_data jsonb not null default '{}';
alter table client_documents add column if not exists qr_validated boolean;
alter table client_documents add column if not exists review_status text not null default 'pendiente'
  check (review_status in ('pendiente', 'valido', 'requiere_revision', 'rechazado'));
alter table client_documents add column if not exists review_notes text;
alter table client_documents add column if not exists reviewed_by text;
alter table client_documents add column if not exists reviewed_at timestamptz;
alter table client_documents add column if not exists client_confirmed boolean not null default false;

create index if not exists idx_client_documents_source on client_documents(source);

-- Un solo token por cliente (unique en client_id): "generar enlace" hace un
-- upsert — si ya había uno lo REGENERA (token nuevo, el anterior deja de
-- servir en el acto), igual que property_report_links/saveReportLink.
create table if not exists client_portal_tokens (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null unique references clients(id) on delete cascade,
  token text not null unique default replace(gen_random_uuid()::text, '-', '')
    check (token ~ '^[0-9a-f]{32}$'),
  active boolean not null default true,
  created_by text,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '14 days'),
  last_accessed_at timestamptz
);

create index if not exists idx_client_portal_tokens_client on client_portal_tokens(client_id);

alter table client_portal_tokens enable row level security;

drop policy if exists "Rol con apartado clientes maneja client_portal_tokens" on client_portal_tokens;
create policy "Rol con apartado clientes maneja client_portal_tokens" on client_portal_tokens for all
  using (has_admin_section('clientes')) with check (has_admin_section('clientes'));

-- Bitácora de accesos (requisito de privacidad): quién hizo qué y cuándo,
-- SIN nombre/RFC/CURP — solo ids y la acción. actor_ref es el correo del
-- asesor en acciones de admin, o null en acciones del cliente (el portal no
-- identifica al cliente por nombre, solo por el token que ya trae el enlace).
create table if not exists document_access_log (
  id uuid primary key default gen_random_uuid(),
  client_document_id uuid references client_documents(id) on delete set null,
  client_id uuid references clients(id) on delete set null,
  actor_type text not null check (actor_type in ('client', 'admin', 'system')),
  actor_ref text,
  action text not null check (action in ('view', 'download', 'upload', 'approve', 'reject', 'consent')),
  created_at timestamptz not null default now()
);

create index if not exists idx_document_access_log_client on document_access_log(client_id, created_at desc);

alter table document_access_log enable row level security;

drop policy if exists "Rol con apartado clientes lee document_access_log" on document_access_log;
create policy "Rol con apartado clientes lee document_access_log" on document_access_log for select
  using (has_admin_section('clientes'));

-- El panel también escribe aquí directo (al aprobar/rechazar), con su
-- propia sesión — por eso sí hay política de insert para 'authenticated'
-- (las acciones del cliente las registran las funciones security definer
-- de abajo, que no necesitan esta política porque corren con privilegios
-- propios).
drop policy if exists "Rol con apartado clientes escribe document_access_log" on document_access_log;
create policy "Rol con apartado clientes escribe document_access_log" on document_access_log for insert
  with check (has_admin_section('clientes'));

-- Evidencia de que el cliente aceptó el aviso de privacidad antes de subir
-- nada (LFPDPPP). IP y navegador vía request.headers, igual que ya hace
-- signing_submit() para la evidencia de firma — ver ese bloque arriba.
create table if not exists privacy_consents (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references clients(id) on delete cascade,
  token_id uuid references client_portal_tokens(id) on delete set null,
  consent_version text not null,
  accepted_at timestamptz not null default now(),
  accepted_ip text,
  accepted_agent text
);

create index if not exists idx_privacy_consents_client on privacy_consents(client_id);

alter table privacy_consents enable row level security;

drop policy if exists "Rol con apartado clientes lee privacy_consents" on privacy_consents;
create policy "Rol con apartado clientes lee privacy_consents" on privacy_consents for select
  using (has_admin_section('clientes'));

-- Límite de intentos de subida por token (contra abuso/fuerza bruta del
-- enlace). api/portal-upload.js cuenta y escribe aquí con la llave de
-- servicio antes de procesar cualquier archivo — ver el límite en ese
-- archivo (PORTAL_UPLOAD_HOURLY_LIMIT), no fijo en SQL.
create table if not exists portal_upload_attempts (
  id uuid primary key default gen_random_uuid(),
  token_id uuid not null references client_portal_tokens(id) on delete cascade,
  created_at timestamptz not null default now()
);

create index if not exists idx_portal_upload_attempts_token on portal_upload_attempts(token_id, created_at desc);

alter table portal_upload_attempts enable row level security;

drop policy if exists "Rol con apartado clientes lee portal_upload_attempts" on portal_upload_attempts;
create policy "Rol con apartado clientes lee portal_upload_attempts" on portal_upload_attempts for select
  using (has_admin_section('clientes'));

-- ── Público (con token, sin sesión): estado del enlace + sus documentos ──
-- Nunca se le manda el client_id al navegador, solo el primer nombre (para
-- el saludo) y los documentos ya subidos por el PROPIO portal (nunca los
-- capturados por el asesor, aunque sean el mismo cliente).
create or replace function portal_token_status(p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  t client_portal_tokens;
  c clients;
  docs jsonb;
begin
  select * into t from client_portal_tokens where token = p_token;
  if not found then
    return jsonb_build_object('status', 'invalido');
  end if;
  if not t.active then
    return jsonb_build_object('status', 'desactivado');
  end if;
  if now() > t.expires_at then
    return jsonb_build_object('status', 'expirado');
  end if;

  select * into c from clients where id = t.client_id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', d.id,
    'doc_type', d.doc_type,
    'file_kind', d.file_kind,
    'review_status', d.review_status,
    'review_notes', d.review_notes,
    'extracted_data', d.extracted_data,
    'qr_validated', d.qr_validated,
    'client_confirmed', d.client_confirmed,
    'captured_at', d.captured_at
  ) order by d.captured_at desc), '[]'::jsonb)
  into docs
  from client_documents d
  where d.client_id = t.client_id and d.source = 'client_portal';

  return jsonb_build_object('status', 'activo', 'client_name', split_part(c.name, ' ', 1), 'documents', docs);
end;
$$;

revoke all on function portal_token_status(text) from public;
grant execute on function portal_token_status(text) to anon, authenticated;

-- ── Público (con token): registrar la aceptación del aviso de privacidad ──
create or replace function portal_register_consent(p_token text, p_consent_version text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  t client_portal_tokens;
  headers json;
  ip text;
  agent text;
begin
  select * into t from client_portal_tokens where token = p_token;
  if not found then return jsonb_build_object('error', 'not_found'); end if;
  if not t.active then return jsonb_build_object('error', 'desactivado'); end if;
  if now() > t.expires_at then return jsonb_build_object('error', 'expirado'); end if;
  if coalesce(trim(p_consent_version), '') = '' then return jsonb_build_object('error', 'version_required'); end if;

  headers := nullif(current_setting('request.headers', true), '')::json;
  ip := nullif(trim(split_part(coalesce(headers ->> 'x-forwarded-for', headers ->> 'cf-connecting-ip', ''), ',', 1)), '');
  agent := left(coalesce(headers ->> 'user-agent', ''), 300);

  insert into privacy_consents (client_id, token_id, consent_version, accepted_ip, accepted_agent)
  values (t.client_id, t.id, p_consent_version, ip, agent);

  insert into document_access_log (client_id, actor_type, action)
  values (t.client_id, 'client', 'consent');

  update client_portal_tokens set last_accessed_at = now() where id = t.id;

  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function portal_register_consent(text, text) from public;
grant execute on function portal_register_consent(text, text) to anon, authenticated;

-- ── Público (con token): el cliente confirma o corrige los datos que leyó
-- la extracción automática, sobre UN documento que ya es suyo (el mismo
-- client_id del token) y que vino del propio portal — nunca puede tocar un
-- documento capturado por el asesor.
create or replace function portal_confirm_document(p_token text, p_document_id uuid, p_extracted_data jsonb, p_client_confirmed boolean)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  t client_portal_tokens;
  d client_documents;
begin
  select * into t from client_portal_tokens where token = p_token;
  if not found or not t.active or now() > t.expires_at then
    return jsonb_build_object('error', 'invalid_token');
  end if;

  select * into d from client_documents
    where id = p_document_id and client_id = t.client_id and source = 'client_portal'
    for update;
  if not found then
    return jsonb_build_object('error', 'not_found');
  end if;

  update client_documents
  set extracted_data = coalesce(p_extracted_data, extracted_data),
      client_confirmed = coalesce(p_client_confirmed, client_confirmed)
  where id = d.id;

  insert into document_access_log (client_document_id, client_id, actor_type, action)
  values (d.id, t.client_id, 'client', 'upload');

  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function portal_confirm_document(text, uuid, jsonb, boolean) from public;
grant execute on function portal_confirm_document(text, uuid, jsonb, boolean) to anon, authenticated;

-- ─────────────────────────────────────────────
-- Notificaciones push del navegador/SO para el equipo del panel admin. Un
-- dispositivo (navegador logueado en /admin) se suscribe desde la campana
-- de notificaciones ("Activar notificaciones en este dispositivo"),
-- guardando su endpoint + llaves de cifrado en push_subscriptions — cada
-- quien solo puede leer/crear/borrar sus propias filas (auth.email() =
-- email), no hace falta has_admin_section aquí porque es una preferencia
-- personal del dispositivo, no un dato del negocio.
--
-- Cuando llega un mensaje de contacto nuevo, un trigger after insert en
-- contact_messages llama a la Edge Function enviar-push (mismo patrón que
-- ya usa notify_new_contact_message() para el aviso por WhatsApp, mismo
-- secreto compartido — vault 'agenda_cron_secret' ↔ función CRON_SECRET),
-- que manda un Web Push firmado con VAPID a cada dispositivo de quien
-- tenga el apartado 'mensajes'.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

create table if not exists push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now()
);

alter table push_subscriptions enable row level security;

drop policy if exists "Cada quien ve sus propias suscripciones push" on push_subscriptions;
create policy "Cada quien ve sus propias suscripciones push" on push_subscriptions for select
  using (auth.email() = email);

drop policy if exists "Cada quien crea sus propias suscripciones push" on push_subscriptions;
create policy "Cada quien crea sus propias suscripciones push" on push_subscriptions for insert
  with check (auth.email() = email);

drop policy if exists "Cada quien actualiza sus propias suscripciones push" on push_subscriptions;
create policy "Cada quien actualiza sus propias suscripciones push" on push_subscriptions for update
  using (auth.email() = email) with check (auth.email() = email);

drop policy if exists "Cada quien borra sus propias suscripciones push" on push_subscriptions;
create policy "Cada quien borra sus propias suscripciones push" on push_subscriptions for delete
  using (auth.email() = email);

create or replace function notify_new_contact_message_push() returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/enviar-push',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'publishable_key'),
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'agenda_cron_secret')
    ),
    body := jsonb_build_object(
      'section', 'mensajes',
      'title', 'Nuevo mensaje: ' || new.name,
      'body', left(coalesce(new.message, ''), 150),
      'url', '/admin/mensajes'
    )
  );
  return new;
end;
$$;

drop trigger if exists trg_notify_new_contact_message_push on contact_messages;
create trigger trg_notify_new_contact_message_push
after insert on contact_messages
for each row execute function notify_new_contact_message_push();

-- ─────────────────────────────────────────────
-- Novedades del sitio (2026-10-08): bitácora interna donde queda cada
-- cambio o mejora que se hace al sitio como una entrada aparte, para que
-- quien tenga el apartado 'novedades' pueda darle seguimiento — es como el
-- blog público, pero 100% interno: nunca se expone fuera del panel. Solo
-- se le da el apartado al rol 'admin' por default; si se quiere mostrar a
-- otros roles, se asigna desde /admin/roles igual que cualquier otro
-- apartado.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

create table if not exists site_updates (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text not null,
  created_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_site_updates_created_at on site_updates(created_at desc);

alter table site_updates enable row level security;

drop policy if exists "Rol con apartado novedades administra site_updates" on site_updates;
create policy "Rol con apartado novedades administra site_updates" on site_updates for all
  using (has_admin_section('novedades')) with check (has_admin_section('novedades'));

update admin_roles
set sections = array_append(sections, 'novedades')
where slug = 'admin' and not ('novedades' = any(sections));

-- ─────────────────────────────────────────────
-- Solicitud de avalúo inmobiliario y dictamen técnico de calidad (2026-10-08)
-- — mismos campos y 4 secciones que el formato INFONAVIT en papel, para
-- llenarlo en línea y descargarlo de nuevo en PDF (membretado ACL). No está
-- ligada obligatoriamente a un cliente/propiedad del catálogo: cliente_id y
-- propiedad_id son solo referencia opcional. Mismo patrón que perfilamientos
-- (ver arriba): RLS con el apartado 'valuacion'.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────
create table if not exists solicitudes_avaluo (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid references clients(id) on delete set null,
  propiedad_id uuid references properties(id) on delete set null,

  -- Destino del crédito
  destino_credito text check (
    destino_credito is null or destino_credito in (
      'Comprar una vivienda', 'Construir tu vivienda', 'Ampliar, remodelar o mejorar tu vivienda', 'Pagar la hipoteca de tu vivienda'
    )
  ),

  -- Sección 1: datos de identificación del derechohabiente
  nss text,
  dh_apellido_paterno text,
  dh_apellido_materno text,
  dh_nombres text,
  dh_calle_numero text,
  dh_colonia text,
  dh_municipio text,
  dh_estado text,
  dh_codigo_postal text,
  dh_telefono_casa text,
  dh_telefono_trabajo text,
  dh_telefono_celular text,

  -- Sección 2: datos del propietario actual de la vivienda
  prop_apellido_paterno text,
  prop_apellido_materno text,
  prop_nombre_razon_social text,
  prop_rfc text,
  prop_acreedor_hipotecario text,
  prop_rfc_acreedor text,
  prop_calle_numero text,
  prop_colonia text,
  prop_municipio text,
  prop_estado text,
  prop_codigo_postal text,
  prop_telefono_trabajo text,
  prop_telefono_celular text,

  -- Sección 3: datos de la vivienda objeto del crédito
  viv_clave_conjunto text,
  viv_calle text,
  viv_numero_exterior text,
  viv_numero_interior text,
  viv_lote text,
  viv_manzana text,
  viv_colonia text,
  viv_municipio text,
  viv_estado text,
  viv_codigo_postal text,
  viv_antiguedad integer,

  -- Sección 4: lugar y fecha de la solicitud
  ciudad_solicitud text,
  fecha_solicitud date,
  notas text,

  usuario_creo text,
  fecha_creacion timestamptz not null default now(),
  fecha_modificacion timestamptz not null default now()
);

create index if not exists idx_solicitudes_avaluo_cliente on solicitudes_avaluo(cliente_id);
create index if not exists idx_solicitudes_avaluo_fecha on solicitudes_avaluo(fecha_creacion desc);

alter table solicitudes_avaluo enable row level security;

drop policy if exists "Rol con apartado valuacion maneja solicitudes_avaluo" on solicitudes_avaluo;
create policy "Rol con apartado valuacion maneja solicitudes_avaluo" on solicitudes_avaluo for all
  using (has_admin_section('valuacion')) with check (has_admin_section('valuacion'));

-- ─────────────────────────────────────────────
-- Solicitud de Inscripción de Crédito (2026-10-09) — formato INFONAVIT
-- CRED.1000.25 (3 hojas), para llenarlo en línea y descargarlo de nuevo en
-- PDF. A diferencia de solicitudes_avaluo, el PDF oficial de este formato
-- SÍ trae campos de formulario reales (AcroForm): se llena por nombre de
-- campo, no por coordenadas — ver src/lib/solicitudCreditoPdf.js. Mismo
-- patrón que solicitudes_avaluo: cliente_id/propiedad_id son solo
-- referencia opcional, RLS con el apartado 'credito_infonavit' (mismo que
-- ya usa el Simulador de crédito Infonavit).
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────
create table if not exists solicitudes_credito (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid references clients(id) on delete set null,
  propiedad_id uuid references properties(id) on delete set null,

  -- 1. Crédito solicitado
  producto text,
  entidad_financiera text,
  tipo_credito text,
  tipo_credito_corresidencial text,
  familiar text,
  destino_credito text,

  -- 2. Datos para determinar el monto de crédito
  desc_pension_dh numeric,
  desc_pension_cfc numeric,
  monto_credito_dh numeric,
  monto_credito_cfc numeric,
  monto_ahorro numeric,
  equipa_tu_casa text,

  -- 3. Datos de la vivienda/terreno destino del crédito
  viv_calle text,
  viv_num_ext text,
  viv_num_int text,
  viv_lote text,
  viv_mza text,
  viv_colonia text,
  viv_entidad text,
  viv_municipio text,
  viv_cp text,
  discapacidad text,
  tipo_discapacidad text,
  persona_discapacidad text,
  precio_compraventa numeric,
  monto_presupuesto_construccion numeric,
  monto_presupuesto_reparar numeric,
  monto_deuda numeric,
  afectacion_estructural text,

  -- 4. Datos de la empresa o patrón
  empresa_nombre text,
  empresa_nrp text,
  empresa_lada text,
  empresa_numero text,
  empresa_ext text,

  -- 5. Datos de identificación del derechohabiente
  nss text,
  curp text,
  rfc text,
  apellido_paterno text,
  apellido_materno text,
  nombres text,
  domicilio_calle text,
  domicilio_colonia text,
  domicilio_entidad text,
  domicilio_delegacion text,
  domicilio_cp text,
  telefono_lada text,
  telefono_numero text,
  celular text,
  email text,
  genero text,
  estado_civil text,
  regimen_patrimonial text,

  -- 6. Datos de identificación del cónyuge, familiar o corresidente
  cfc_nss text,
  cfc_curp text,
  cfc_rfc text,
  cfc_apellido_paterno text,
  cfc_apellido_materno text,
  cfc_nombre text,
  cfc_lada text,
  cfc_numero text,
  cfc_celular text,
  cfc_email text,
  cfc_genero text,
  cfc_empresa_nombre text,
  cfc_empresa_nrp text,

  -- 7. Referencias familiares del derechohabiente (2)
  ref1_paterno text,
  ref1_materno text,
  ref1_nombre text,
  ref1_lada text,
  ref1_numero text,
  ref1_celular text,
  ref1_calle text,
  ref1_colonia text,
  ref1_entidad text,
  ref1_delegacion text,
  ref1_cp text,
  ref2_paterno text,
  ref2_materno text,
  ref2_nombre text,
  ref2_lada text,
  ref2_numero text,
  ref2_celular text,
  ref2_calle text,
  ref2_colonia text,
  ref2_entidad text,
  ref2_delegacion text,
  ref2_cp text,

  -- 8. Datos para abono en cuenta del crédito
  vendedor_tipo text,
  vendedor_nombre text,
  vendedor_rfc text,
  vendedor_razon_social_cuenta text,
  vendedor_clabe text,
  acreedor_nombre text,
  acreedor_rfc text,
  acreedor_razon_social_cuenta text,
  acreedor_clabe text,
  numero_credito_titular text,
  numero_credito_cfc text,
  numero_inventario_vr text,
  numero_credito_entidad text,

  -- 9. Designación de representante
  repres_paterno text,
  repres_materno text,
  repres_nombre text,
  repres_lada text,
  repres_numero text,
  repres_celular text,
  repres_identificacion text,

  -- 10. Datos de identificación del contacto
  contacto_tipo text,
  contacto_curp text,
  contacto_paterno text,
  contacto_materno text,
  contacto_nombre text,
  contacto_lada text,
  contacto_numero text,

  -- 11. Oferta vinculante
  oferta_vinculante text,
  ciudad text,
  fecha_solicitud date,

  usuario_creo text,
  fecha_creacion timestamptz not null default now(),
  fecha_modificacion timestamptz not null default now()
);

create index if not exists idx_solicitudes_credito_cliente on solicitudes_credito(cliente_id);
create index if not exists idx_solicitudes_credito_fecha on solicitudes_credito(fecha_creacion desc);

alter table solicitudes_credito enable row level security;

drop policy if exists "Rol con apartado credito_infonavit maneja solicitudes_credito" on solicitudes_credito;
create policy "Rol con apartado credito_infonavit maneja solicitudes_credito" on solicitudes_credito for all
  using (has_admin_section('credito_infonavit')) with check (has_admin_section('credito_infonavit'));

-- ─────────────────────────────────────────────
-- Segmentación del cliente por financiamiento (2026-10-09)
-- Permite marcar con qué va a comprar: INFONAVIT, FOVISSSTE, crédito
-- bancario o de contado. Cuando es "infonavit", Solicitud de avalúo y
-- Solicitud de crédito preseleccionan al cliente (y, en Solicitud de
-- crédito, el producto "Infonavit") al crear una solicitud nueva desde su
-- ficha — ver AdminClientForm.jsx / AdminSolicitudAvaluo.jsx /
-- AdminSolicitudCredito.jsx.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

alter table clients add column if not exists financiamiento text;

do $$
declare
  con record;
begin
  for con in
    select conname from pg_constraint
    where conrelid = 'clients'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%financiamiento%'
  loop
    execute format('alter table clients drop constraint %I', con.conname);
  end loop;
end $$;

alter table clients add constraint clients_financiamiento_check
  check (financiamiento is null or financiamiento in ('infonavit', 'fovissste', 'bancario', 'contado'));

-- `financiamiento` no es sensible (no se cifra) pero clients_decrypted es la
-- vista que usa toda la app para leer clientes — hay que agregarla aquí
-- también o desaparece de esa lectura, igual que advierte el comentario de
-- la vista más arriba.
-- `create or replace view` no permite reordenar ni renombrar columnas ya
-- existentes en la vista — solo agregar nuevas al final. `financiamiento`
-- va al final de la lista, no junto a `active`, para no correr de lugar
-- `created_at`/`updated_at`/etc. que ya existían en esta vista.
create or replace view clients_decrypted
with (security_invoker = true) as
select
  id, name, type, email, phone, notes, active, created_at, updated_at,
  nss, _decrypt_portal_password(contrasena_portal) as contrasena_portal, numero_credito,
  referencia1_nombre, referencia1_telefono, referencia1_correo, referencia1_direccion,
  referencia2_nombre, referencia2_telefono, referencia2_correo, referencia2_direccion,
  razon_social, registro_patronal, tel_empresa, financiamiento
from clients;
grant select on clients_decrypted to authenticated;

-- ─────────────────────────────────────────────
-- Identificación del derechohabiente capturada en el cliente (2026-10-09)
-- Mismas claves `dh_*` que usan la sección 1 de la Solicitud de avalúo y la
-- sección 5 de la Solicitud de crédito INFONAVIT — ver clientExpedienteFields.js
-- (CLIENT_DERECHOHABIENTE_FIELDS) y clienteToDerechohabiente/
-- clienteToDerechohabienteCredito. Solo se piden/muestran cuando
-- `financiamiento = 'infonavit'` (AdminClientForm.jsx). No son datos
-- sensibles como `contrasena_portal`, así que no se cifran.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

alter table clients add column if not exists dh_apellido_paterno text;
alter table clients add column if not exists dh_apellido_materno text;
alter table clients add column if not exists dh_nombres text;
alter table clients add column if not exists dh_curp text;
alter table clients add column if not exists dh_rfc text;
alter table clients add column if not exists dh_calle_numero text;
alter table clients add column if not exists dh_colonia text;
alter table clients add column if not exists dh_municipio text;
alter table clients add column if not exists dh_estado text;
alter table clients add column if not exists dh_codigo_postal text;
alter table clients add column if not exists dh_telefono_casa text;
alter table clients add column if not exists dh_telefono_trabajo text;
alter table clients add column if not exists dh_telefono_celular text;

-- Mismo motivo que el bloque de `financiamiento` (y el de "Datos personales
-- pegados al cliente") arriba: hay que agregar las columnas nuevas también
-- a `clients_decrypted` o desaparecen de la lectura (ver
-- supabaseBackend.js getClients/getClientById). Van al final de la lista
-- por la misma razón: `create or replace view` no permite reordenar ni
-- renombrar columnas ya existentes, solo agregar nuevas al final.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

create or replace view clients_decrypted
with (security_invoker = true) as
select
  id, name, type, email, phone, notes, active, created_at, updated_at,
  nss, _decrypt_portal_password(contrasena_portal) as contrasena_portal, numero_credito,
  referencia1_nombre, referencia1_telefono, referencia1_correo, referencia1_direccion,
  referencia2_nombre, referencia2_telefono, referencia2_correo, referencia2_direccion,
  razon_social, registro_patronal, tel_empresa, financiamiento,
  fecha_nacimiento, estado_civil, domicilio, rfc, curp, identificacion_oficial,
  dh_apellido_paterno, dh_apellido_materno, dh_nombres, dh_curp, dh_rfc,
  dh_calle_numero, dh_colonia, dh_municipio, dh_estado, dh_codigo_postal,
  dh_telefono_casa, dh_telefono_trabajo, dh_telefono_celular
from clients;
grant select on clients_decrypted to authenticated;

-- ─────────────────────────────────────────────
-- Edición de perfil propio para asesores (2026-10-12)
-- Un login vinculado a un asesor (my_advisor_id() no nulo) puede editar su
-- propia fila de advisors sin necesitar la sección 'asesores' — ver
-- AdminMyProfile.jsx, ruta /admin/mi-perfil. Antes de esto, un asesor sin
-- esa sección (la normal para un asesor: la da la oficina) no podía
-- actualizar ni su teléfono ni su foto por sí mismo.
--
-- Este policy es ADICIONAL al de la oficina ("Rol con apartado asesores
-- maneja advisors" for all, más arriba): varios policies permisivos para el
-- mismo comando se combinan con OR, así que no hace falta tocar aquél.
-- Solo cubre UPDATE (no INSERT/DELETE): un asesor no crea ni borra asesores,
-- solo edita el suyo.
--
-- active/show_in_team quedan fuera a propósito: son del control de la
-- oficina (activar/desactivar a alguien, o sacarlo de la página de
-- Nosotros), no algo que uno mismo deba poder tocar. El formulario de
-- AdminMyProfile ya no los manda, pero el trigger de abajo es la garantía
-- real: si la fila se edita sin la sección 'asesores' (el caso de este
-- policy), esas dos columnas se devuelven a su valor anterior sin importar
-- qué haya mandado el cliente.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

drop policy if exists "Asesor edita su propio perfil" on advisors;
create policy "Asesor edita su propio perfil" on advisors for update
  using (my_advisor_id() is not null and my_advisor_id() = id)
  with check (my_advisor_id() is not null and my_advisor_id() = id);

create or replace function advisors_guard_self_edit() returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not has_admin_section('asesores') then
    new.active := old.active;
    new.show_in_team := old.show_in_team;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_advisors_guard_self_edit on advisors;
create trigger trg_advisors_guard_self_edit
before update on advisors
for each row
execute function advisors_guard_self_edit();

-- Fotos: se suben a advisor-photos/<id-del-asesor>/<archivo> desde
-- AdminMyProfile (ver updateAdvisor en supabaseBackend.js, que prefija la
-- ruta con el id). La política de la oficina ("Rol con apartado asesores
-- sube fotos de asesor") sigue intacta; esta se suma para permitir subir
-- solo dentro de la propia carpeta.
drop policy if exists "Asesor sube su propia foto" on storage.objects;
create policy "Asesor sube su propia foto" on storage.objects
  for insert with check (
    bucket_id = 'advisor-photos'
    and my_advisor_id() is not null
    and (storage.foldername(name))[1] = my_advisor_id()::text
  );


-- ─────────────────────────────────────────────
-- Zonas por colonia: Torreón, Gómez Palacio y Lerdo (2026-10-12)
-- Hasta ahora `zones` solo tenía una fila por ciudad (ver seed.sql). Esto
-- agrega una fila por cada colonia/fraccionamiento/ejido de las 3 ciudades
-- de la Comarca Lagunera, con nombre "<Ciudad> - <Colonia>" para que no se
-- mezclen entre ciudades y para que /admin/zonas las pueda agrupar por
-- ciudad (ver src/lib/zones.js). Las 3 zonas de ciudad existentes NO se
-- tocan: siguen funcionando igual para propiedades que ya las usaban.
--
-- Los precios por m² de construcción y de terreno son un ESTIMADO de
-- mercado por tipo de colonia (fraccionamiento residencial / colonia
-- consolidada / colonia popular / ejido-rural), investigado en portales
-- inmobiliarios públicos (Inmuebles24, Propiedades.com, Vivanuncios,
-- Lamudi, Mercado Libre Inmuebles) y catálogos de colonias por código
-- postal — NO son un avalúo catastral oficial colonia por colonia. Se
-- pueden editar en cualquier momento desde /admin/zonas, que es justo para
-- eso.
--
-- ON CONFLICT DO NOTHING: si este bloque se vuelve a correr, o si alguna de
-- estas colonias ya se había agregado a mano con el mismo nombre, no
-- duplica ni pisa el precio que ya esté capturado.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

-- 292 filas
insert into zones (name, price_per_m2, land_price_per_m2) values
  ('Torreón - Las Villas', 19500, 8500),
  ('Torreón - Real del Nogalar', 19500, 8500),
  ('Torreón - Hacienda del Rosario', 19500, 8500),
  ('Torreón - Villas del Renacimiento', 19500, 8500),
  ('Torreón - Residencial Montebello', 19500, 8500),
  ('Torreón - La Vinícola Residencial', 19500, 8500),
  ('Torreón - Quinta Finestere', 19500, 8500),
  ('Torreón - Joyas del Desierto', 19500, 8500),
  ('Torreón - El Fontanal Residencial', 19500, 8500),
  ('Torreón - Residencial El Fresno', 19500, 8500),
  ('Torreón - Las Quintas', 16000, 6500),
  ('Torreón - Quintas Campestre Laureles', 16000, 6500),
  ('Torreón - Residencial Senderos', 16000, 6500),
  ('Torreón - Residencial Senderos 2da Etapa', 16000, 6500),
  ('Torreón - San Isidro', 16000, 6500),
  ('Torreón - Los Viñedos', 16000, 6500),
  ('Torreón - Villa Valencia', 16000, 6500),
  ('Torreón - Las Lomas', 16000, 6500),
  ('Torreón - Palma Real', 16000, 6500),
  ('Torreón - Monterreal', 16000, 6500),
  ('Torreón - Ciudad Nazas', 16000, 6500),
  ('Torreón - Polígono 27 Ciudad Nazas', 16000, 6500),
  ('Torreón - Villas San Agustín', 16000, 6500),
  ('Torreón - Hacienda Santa María', 16000, 6500),
  ('Torreón - Villas Zaragoza', 16000, 6500),
  ('Torreón - Laguna Norte', 16000, 6500),
  ('Torreón - Villas La Merced', 16000, 6500),
  ('Torreón - La Toscana', 16000, 6500),
  ('Torreón - Jardines de California', 16000, 6500),
  ('Torreón - Quintas San Antonio I', 16000, 6500),
  ('Torreón - Rancho Alegre', 16000, 6500),
  ('Torreón - Villas de San Ángel', 16000, 6500),
  ('Torreón - Viñedos de La Joya', 16000, 6500),
  ('Torreón - Quintas Los Nogales', 16000, 6500),
  ('Torreón - Loma Real', 16000, 6500),
  ('Torreón - Hacienda La Noria', 16000, 6500),
  ('Torreón - Las Aves', 16000, 6500),
  ('Torreón - San Antonio de los Bravos', 16000, 6500),
  ('Torreón - Valle Verde', 16000, 6500),
  ('Torreón - Torreón Jardín', 11500, 4000),
  ('Torreón - Nuevo Torreón', 11500, 4000),
  ('Torreón - Los Ángeles', 11500, 4000),
  ('Torreón - Nueva Los Ángeles', 11500, 4000),
  ('Torreón - Ampliación Los Ángeles', 11500, 4000),
  ('Torreón - Santa Fe', 11500, 4000),
  ('Torreón - Martínez Adame', 11500, 4000),
  ('Torreón - Moderna', 11500, 4000),
  ('Torreón - La Rosita', 11500, 4000),
  ('Torreón - Ampliación La Rosita', 11500, 4000),
  ('Torreón - Rincón de La Rosita', 11500, 4000),
  ('Torreón - Las Margaritas', 11500, 4000),
  ('Torreón - Luis Echeverría Álvarez', 11500, 4000),
  ('Torreón - Satélite', 11500, 4000),
  ('Torreón - Altaria', 11500, 4000),
  ('Torreón - Sol de Oriente', 11500, 4000),
  ('Torreón - Sol de Oriente III', 11500, 4000),
  ('Torreón - Valle Revolución', 11500, 4000),
  ('Torreón - San Diego', 11500, 4000),
  ('Torreón - San Eduardo', 11500, 4000),
  ('Torreón - Paraje de Oriente', 11500, 4000),
  ('Torreón - El Castaño', 11500, 4000),
  ('Torreón - Nueva California', 11500, 4000),
  ('Torreón - Primero de Mayo', 11500, 4000),
  ('Torreón - Obispado', 11500, 4000),
  ('Torreón - Torreón Centro', 10000, 6000),
  ('Torreón - Centro Histórico', 10000, 6000),
  ('Torreón - Torreón Viejo', 10000, 6000),
  ('Torreón - Oriente', 6500, 1800),
  ('Torreón - Valle Oriente', 6500, 1800),
  ('Torreón - Valle Dorado', 6500, 1800),
  ('Torreón - Eduardo Guerra', 6500, 1800),
  ('Torreón - Santiago Ramírez', 6500, 1800),
  ('Torreón - Francisco I. Madero', 6500, 1800),
  ('Torreón - Zaragoza Sur', 6500, 1800),
  ('Torreón - Lucio Blanco', 6500, 1800),
  ('Torreón - José Luz Torres', 6500, 1800),
  ('Torreón - Mayrán', 6500, 1800),
  ('Torreón - Campo Nuevo', 6500, 1800),
  ('Torreón - La Fuente', 6500, 1800),
  ('Torreón - Fuentes del Sur', 6500, 1800),
  ('Torreón - Las Fuentes', 6500, 1800),
  ('Torreón - La Constancia', 6500, 1800),
  ('Torreón - La Fe', 6500, 1800),
  ('Torreón - La Compresora', 6500, 1800),
  ('Torreón - San Joaquín', 6500, 1800),
  ('Torreón - La Paz', 6500, 1800),
  ('Torreón - Las Brisas', 6500, 1800),
  ('Torreón - Joyas del Bosque', 6500, 1800),
  ('Torreón - Nazario Ortiz Garza', 6500, 1800),
  ('Torreón - López Mateos', 6500, 1800),
  ('Torreón - Colonia Ana', 6500, 1800),
  ('Torreón - Esparza', 6500, 1800),
  ('Torreón - La Alianza', 6500, 1800),
  ('Torreón - Lázaro Cárdenas', 6500, 1800),
  ('Torreón - Ejido Ignacio Allende', 4200, 650),
  ('Torreón - Ejido Ana', 4200, 650),
  ('Torreón - Ejido La Perla', 4200, 650),
  ('Torreón - La Perla', 4200, 650),
  ('Torreón - Ejido La Partida', 4200, 650),
  ('Torreón - Ejido El Cambio', 4200, 650),
  ('Torreón - Ejido Libertad', 4200, 650),
  ('Torreón - Ejido La Unión', 4200, 650),
  ('Torreón - El Tajito', 4200, 650),
  ('Torreón - Jimulco', 4200, 650),
  ('Torreón - Ejido Hormiguero', 4200, 650),
  ('Torreón - Ejido El Ranchito', 4200, 650),
  ('Gómez Palacio - Altozano (La Nueva Laguna)', 14000, 6000),
  ('Gómez Palacio - Los Olivos', 14000, 6000),
  ('Gómez Palacio - La Cava Residencial', 14000, 6000),
  ('Gómez Palacio - Nogalera Residencial', 14000, 6000),
  ('Gómez Palacio - Villa del Nogal', 14000, 6000),
  ('Gómez Palacio - Las Rosas', 14000, 6000),
  ('Gómez Palacio - Los Cedros', 14000, 6000),
  ('Gómez Palacio - Del Cedro', 14000, 6000),
  ('Gómez Palacio - Los Arrayanes', 14000, 6000),
  ('Gómez Palacio - Ciudad La Encantada', 14000, 6000),
  ('Gómez Palacio - Quintas Las Noas', 14000, 6000),
  ('Gómez Palacio - Villas Las Noas', 14000, 6000),
  ('Gómez Palacio - Bosque Real', 14000, 6000),
  ('Gómez Palacio - Urbivillas', 14000, 6000),
  ('Gómez Palacio - Villa Puerta del Sol', 14000, 6000),
  ('Gómez Palacio - Valle Real', 14000, 6000),
  ('Gómez Palacio - Nuevo Castillo', 14000, 6000),
  ('Gómez Palacio - El Campanario', 14000, 6000),
  ('Gómez Palacio - La Gran Vinícola', 14000, 6000),
  ('Gómez Palacio - Rincón Campestre', 14000, 6000),
  ('Gómez Palacio - Valle Campestre', 14000, 6000),
  ('Gómez Palacio - Villa Campestre', 14000, 6000),
  ('Gómez Palacio - El Campestre', 14000, 6000),
  ('Gómez Palacio - Gómez Palacio Centro', 9000, 3000),
  ('Gómez Palacio - Revolución', 9000, 3000),
  ('Gómez Palacio - Filadelfia', 9000, 3000),
  ('Gómez Palacio - Francisco Zarco', 9000, 3000),
  ('Gómez Palacio - Valle del Nazas', 9000, 3000),
  ('Gómez Palacio - Santa Rita', 9000, 3000),
  ('Gómez Palacio - Fidel Velázquez', 9000, 3000),
  ('Gómez Palacio - Chapala (Valle de Chapala)', 9000, 3000),
  ('Gómez Palacio - Santa Teresa', 9000, 3000),
  ('Gómez Palacio - Benito Juárez', 9000, 3000),
  ('Gómez Palacio - Las Misiones', 9000, 3000),
  ('Gómez Palacio - Mezquital', 9000, 3000),
  ('Gómez Palacio - Emiliano Zapata', 9000, 3000),
  ('Gómez Palacio - Sauces', 9000, 3000),
  ('Gómez Palacio - Casa Blanca', 9000, 3000),
  ('Gómez Palacio - Nogales', 9000, 3000),
  ('Gómez Palacio - Lázaro Cárdenas', 9000, 3000),
  ('Gómez Palacio - Armando del Castillo', 9000, 3000),
  ('Gómez Palacio - El Foce', 9000, 3000),
  ('Gómez Palacio - Santa Rosalía', 9000, 3000),
  ('Gómez Palacio - Morelos', 9000, 3000),
  ('Gómez Palacio - José López Portillo', 9000, 3000),
  ('Gómez Palacio - Luis Donaldo Colosio', 9000, 3000),
  ('Gómez Palacio - 14 de Noviembre', 9000, 3000),
  ('Gómez Palacio - 5 de Mayo', 9000, 3000),
  ('Gómez Palacio - Solidaridad', 9000, 3000),
  ('Gómez Palacio - Las Carmelitas', 9000, 3000),
  ('Gómez Palacio - Santa Sofía', 9000, 3000),
  ('Gómez Palacio - Miguel de la Madrid', 9000, 3000),
  ('Gómez Palacio - 7 de Noviembre', 9000, 3000),
  ('Gómez Palacio - San Isidro', 6000, 1200),
  ('Gómez Palacio - Felipe Ángeles', 6000, 1200),
  ('Gómez Palacio - La Noria', 6000, 1200),
  ('Gómez Palacio - La Popular', 6000, 1200),
  ('Gómez Palacio - Rincón San Antonio', 6000, 1200),
  ('Gómez Palacio - El Dorado', 6000, 1200),
  ('Gómez Palacio - Parque Hundido', 6000, 1200),
  ('Gómez Palacio - Santa Rosa (Unidad Habitacional)', 6000, 1200),
  ('Gómez Palacio - Fovissste', 6000, 1200),
  ('Gómez Palacio - Nuevo Los Álamos', 6000, 1200),
  ('Gómez Palacio - Los Álamos', 6000, 1200),
  ('Gómez Palacio - San Antonio', 6000, 1200),
  ('Gómez Palacio - San Alberto', 6000, 1200),
  ('Gómez Palacio - Ampliación San Antonio', 6000, 1200),
  ('Gómez Palacio - Miravalle', 6000, 1200),
  ('Gómez Palacio - Cerradas Miravalle', 6000, 1200),
  ('Gómez Palacio - Leticia Herrera', 6000, 1200),
  ('Gómez Palacio - El Refugio', 6000, 1200),
  ('Gómez Palacio - Nuevo Refugio', 6000, 1200),
  ('Gómez Palacio - Haciendas El Refugio', 6000, 1200),
  ('Gómez Palacio - Villas El Refugio', 6000, 1200),
  ('Gómez Palacio - Flores Magón', 6000, 1200),
  ('Gómez Palacio - El Amigo', 6000, 1200),
  ('Gómez Palacio - San Vicente', 6000, 1200),
  ('Gómez Palacio - Torremolinos', 6000, 1200),
  ('Gómez Palacio - Tabachines', 6000, 1200),
  ('Gómez Palacio - Rubén Jaramillo', 6000, 1200),
  ('Gómez Palacio - La Esperanza', 6000, 1200),
  ('Gómez Palacio - Rosales', 6000, 1200),
  ('Gómez Palacio - Castellanos', 6000, 1200),
  ('Gómez Palacio - Bugambilias', 6000, 1200),
  ('Gómez Palacio - Floresta', 6000, 1200),
  ('Gómez Palacio - El Consuelo', 6000, 1200),
  ('Gómez Palacio - Cerro Lindo', 6000, 1200),
  ('Gómez Palacio - Ejido Nuevo Gómez', 3500, 450),
  ('Gómez Palacio - Ejido El Fénix', 3500, 450),
  ('Gómez Palacio - Ejido Transporte', 3500, 450),
  ('Gómez Palacio - Ejido San Ramón', 3500, 450),
  ('Gómez Palacio - Ejido Bucareli', 3500, 450),
  ('Gómez Palacio - Ejido Vicente Nava', 3500, 450),
  ('Gómez Palacio - Ejido Las Luisas', 3500, 450),
  ('Gómez Palacio - Ejido San Ignacio', 3500, 450),
  ('Gómez Palacio - La Torreña', 3500, 450),
  ('Gómez Palacio - Esmeralda', 3500, 450),
  ('Gómez Palacio - San Felipe', 3500, 450),
  ('Gómez Palacio - Pastor Rouaix', 3500, 450),
  ('Gómez Palacio - El Vergel', 3500, 450),
  ('Gómez Palacio - Venecia', 3500, 450),
  ('Gómez Palacio - San José de Viñedo', 3500, 450),
  ('Gómez Palacio - Arcinas', 3500, 450),
  ('Gómez Palacio - Huitrón', 3500, 450),
  ('Gómez Palacio - La Flor', 3500, 450),
  ('Gómez Palacio - Villa Gregorio García', 3500, 450),
  ('Gómez Palacio - Santa Cruz', 3500, 450),
  ('Gómez Palacio - Jiménez', 3500, 450),
  ('Gómez Palacio - San Sebastián', 3500, 450),
  ('Gómez Palacio - La Aurora', 3500, 450),
  ('Gómez Palacio - Brittingham', 3500, 450),
  ('Gómez Palacio - Palo Blanco', 3500, 450),
  ('Gómez Palacio - El Cariño', 3500, 450),
  ('Gómez Palacio - Manila', 3500, 450),
  ('Gómez Palacio - Poanas', 3500, 450),
  ('Gómez Palacio - Jerusalem', 3500, 450),
  ('Lerdo - Lerdo Centro', 11000, 4000),
  ('Lerdo - Residencial Quintas Lerdo', 11000, 4000),
  ('Lerdo - Quintas El Refugio', 11000, 4000),
  ('Lerdo - Lagos del Campestre', 11000, 4000),
  ('Lerdo - Privada Carolina', 11000, 4000),
  ('Lerdo - Residencial Palmares', 11000, 4000),
  ('Lerdo - Las Villas', 11000, 4000),
  ('Lerdo - Campestre Villa Juárez', 11000, 4000),
  ('Lerdo - Rinconada de los Puentes', 11000, 4000),
  ('Lerdo - San Pedro', 11000, 4000),
  ('Lerdo - Villa Paraíso', 11000, 4000),
  ('Lerdo - Las Américas', 8000, 2000),
  ('Lerdo - Loma Real', 8000, 2000),
  ('Lerdo - Villa Jardín', 8000, 2000),
  ('Lerdo - Jardín', 8000, 2000),
  ('Lerdo - San Isidro', 8000, 2000),
  ('Lerdo - Tecnológico', 8000, 2000),
  ('Lerdo - Constituyentes', 8000, 2000),
  ('Lerdo - Lomas Verdes', 8000, 2000),
  ('Lerdo - Olas Altas', 8000, 2000),
  ('Lerdo - San José', 8000, 2000),
  ('Lerdo - Atenco', 8000, 2000),
  ('Lerdo - Independencia', 8000, 2000),
  ('Lerdo - Villa Álamo', 8000, 2000),
  ('Lerdo - Lerdo II', 8000, 2000),
  ('Lerdo - Jardines del Periférico', 8000, 2000),
  ('Lerdo - Magisterial', 5800, 900),
  ('Lerdo - 5 de Mayo', 5800, 900),
  ('Lerdo - 18 de Julio', 5800, 900),
  ('Lerdo - San Fernando', 5800, 900),
  ('Lerdo - Plácido Domingo', 5800, 900),
  ('Lerdo - Los Sauces', 5800, 900),
  ('Lerdo - Las Huertas', 5800, 900),
  ('Lerdo - Francisco Villa Norte', 5800, 900),
  ('Lerdo - Francisco Villa Sur', 5800, 900),
  ('Lerdo - Emiliano Zapata', 5800, 900),
  ('Lerdo - Las Brisas', 5800, 900),
  ('Lerdo - Las Brisas del Sur', 5800, 900),
  ('Lerdo - Victoria Popular', 5800, 900),
  ('Lerdo - Tiro al Blanco', 5800, 900),
  ('Lerdo - Cerro de la Cruz', 5800, 900),
  ('Lerdo - 20 de Noviembre', 5800, 900),
  ('Lerdo - Las Flores', 5800, 900),
  ('Lerdo - Hijos de Ejidatarios', 5800, 900),
  ('Lerdo - Duranguito', 5800, 900),
  ('Lerdo - INFONAVIT I', 5800, 900),
  ('Lerdo - 15 Letras', 5800, 900),
  ('Lerdo - Cuba', 5800, 900),
  ('Lerdo - Ciudad Juárez', 3800, 450),
  ('Lerdo - Nazareno', 3800, 450),
  ('Lerdo - La Loma', 3800, 450),
  ('Lerdo - León Guzmán', 3800, 450),
  ('Lerdo - Villa de Guadalupe', 3800, 450),
  ('Lerdo - Carlos Real (San Carlos)', 3800, 450),
  ('Lerdo - El Huarache', 3800, 450),
  ('Lerdo - Juan E. García', 3800, 450),
  ('Lerdo - Sapioriz', 3800, 450),
  ('Lerdo - La Goma', 3800, 450),
  ('Lerdo - Los Ángeles', 3800, 450),
  ('Lerdo - San Jacinto', 3800, 450),
  ('Lerdo - La Luz', 3800, 450),
  ('Lerdo - Álvaro Obregón', 3800, 450),
  ('Lerdo - Seis de Enero', 3800, 450),
  ('Lerdo - Las Cuevas', 3800, 450),
  ('Lerdo - Centauro del Norte', 3800, 450),
  ('Lerdo - Ejido 21 de Marzo', 2200, 160),
  ('Lerdo - Picardías', 2200, 160),
  ('Lerdo - El Rayo', 2200, 160),
  ('Lerdo - Vicente Suárez', 2200, 160),
  ('Lerdo - Las Palomas', 2200, 160)
on conflict (name) do nothing;

-- ─────────────────────────────────────────────
-- Plantillas de documentos personalizadas (2026-10-15)
-- El generador de documentos (/admin/documentos-legales) solo tenía 3 tipos
-- fijos (recibo de apartado, autorización de venta, carta oferta), definidos
-- en código. Esta tabla deja que el equipo cree sus propios tipos de
-- documento desde el admin, con marcadores como {{cliente.nombre}} o
-- {{propiedad.precio}} que se rellenan al generar el PDF — sin que un
-- desarrollador tenga que tocar código para cada documento nuevo.
-- custom_fields: arreglo de { key, label, type } para datos que no vienen
-- de un cliente/propiedad/asesor ya capturado (type: text | number | date).
-- Mismo apartado que Documentos legales, para no abrir un permiso nuevo.
-- ─────────────────────────────────────────────

create table if not exists document_templates (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  body text not null,
  custom_fields jsonb not null default '[]',
  requires_signatures boolean not null default true,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table document_templates enable row level security;

drop policy if exists "Rol con apartado documentos_legales maneja document_templates" on document_templates;
create policy "Rol con apartado documentos_legales maneja document_templates" on document_templates for all
  using (has_admin_section('documentos_legales')) with check (has_admin_section('documentos_legales'));

-- ─────────────────────────────────────────────
-- Notas internas del equipo (2026-10-15)
-- Comunicación interna simple sobre un cliente, prospecto o propiedad: una
-- nota de texto, con quién la escribió y a quién etiqueta (mentions, correos
-- de asesores) para que quede visible quién debería verla — sin manejar aquí
-- el envío de la notificación en sí (eso ya es responsabilidad de
-- push_subscriptions / las Edge Functions existentes, fuera de este cambio).
-- Visible/editable por cualquier cuenta autenticada, igual que otras tablas
-- de uso interno del equipo (p. ej. zones, advisors): no se gatea por un
-- apartado nuevo porque ya se monta solo dentro de pantallas que sí lo están
-- (ficha de cliente, prospecto o propiedad).
-- ─────────────────────────────────────────────

create table if not exists internal_notes (
  id uuid primary key default gen_random_uuid(),
  entity_type text not null check (entity_type in ('client', 'prospect', 'property')),
  entity_id uuid not null,
  author_email text not null,
  body text not null,
  mentions text[] not null default '{}',
  created_at timestamptz not null default now()
);

create index if not exists idx_internal_notes_entity on internal_notes(entity_type, entity_id);

alter table internal_notes enable row level security;

drop policy if exists "Authenticated manage internal_notes" on internal_notes;
create policy "Authenticated manage internal_notes" on internal_notes for all
  using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');

-- ─────────────────────────────────────────────
-- Fotos 360° por propiedad (2026-10-15)
-- Fotos panorámicas equirectangulares (no un recorrido 3D del plano, eso ya
-- existe en Construcción): el visor público las proyecta dentro de una
-- esfera y se arrastra para mirar alrededor. Mismo patrón de bucket público
-- que property-images/property-videos.
-- ─────────────────────────────────────────────

alter table properties add column if not exists tour_360_images text[] not null default '{}';

insert into storage.buckets (id, name, public)
values ('property-360', 'property-360', true)
on conflict (id) do nothing;

create policy "Public can view property 360 photos" on storage.objects
  for select using (bucket_id = 'property-360');

create policy "Authenticated can upload property 360 photos" on storage.objects
  for insert with check (bucket_id = 'property-360' and auth.role() = 'authenticated');

create policy "Authenticated can delete property 360 photos" on storage.objects
  for delete using (bucket_id = 'property-360' and auth.role() = 'authenticated');

-- ─────────────────────────────────────────────
-- Chatbot público (2026-10-15)
-- /api/chat.js (función de Vercel) atiende el chat del sitio público (sin
-- login) con Claude Haiku 5.5 — ver server/chatbot.js. Un visitante nunca
-- tiene sesión de Supabase, así que esta tabla (como portal_upload_attempts)
-- solo la toca la función con SUPABASE_SERVICE_ROLE_KEY: cuenta mensajes por
-- sesión de chat (abuso de una sola persona) Y en total (gasto del día),
-- ambos con la misma fila — session_id es un UUID que genera el navegador
-- por conversación, no identifica a la persona.
-- RLS sin políticas = nadie con anon/authenticated puede leer ni escribir
-- aquí directo; la service role siempre pasa por encima de RLS.
-- ─────────────────────────────────────────────

create table if not exists chat_rate_limits (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_chat_rate_limits_session on chat_rate_limits(session_id, created_at desc);
create index if not exists idx_chat_rate_limits_created on chat_rate_limits(created_at desc);

alter table chat_rate_limits enable row level security;

-- ─────────────────────────────────────────────
-- Indicador social discreto: vistas recientes por propiedad (2026-10-15)
-- "N personas vieron esta propiedad en los últimos 3 días" en la ficha
-- pública — con datos reales, nunca un número inventado. Un visitante no
-- tiene sesión; visitor_id es un id aleatorio que genera y guarda el propio
-- navegador (localStorage), no identifica a la persona. El unique index
-- evita que recargar la página una y otra vez infle el conteo: cuenta una
-- vez por visitante por propiedad por día.
-- RLS sin políticas = nadie con anon/authenticated lee ni escribe la tabla
-- directo; solo la función security definer de abajo puede, validando y
-- agregando sin exponer las filas crudas (quién vio qué y cuándo).
-- ─────────────────────────────────────────────

create table if not exists property_views (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references properties(id) on delete cascade,
  visitor_id uuid not null,
  viewed_on date not null default current_date,
  created_at timestamptz not null default now(),
  unique (property_id, visitor_id, viewed_on)
);

create index if not exists idx_property_views_property_date on property_views(property_id, viewed_on desc);

alter table property_views enable row level security;

-- Registra la vista (si no existía ya hoy para este visitante+propiedad) y
-- devuelve, en la misma llamada, cuántos visitantes distintos la vieron en
-- los últimos p_days días — evita una segunda ida y vuelta al servidor solo
-- para leer el conteo que se acaba de escribir.
create or replace function record_property_view(p_property_id uuid, p_visitor_id uuid, p_days int default 3)
returns integer
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into property_views (property_id, visitor_id)
  values (p_property_id, p_visitor_id)
  on conflict (property_id, visitor_id, viewed_on) do nothing;

  return (
    select count(distinct visitor_id)
    from property_views
    where property_id = p_property_id
      and viewed_on > current_date - p_days
  );
end;
$$;

revoke all on function record_property_view(uuid, uuid, int) from public;
grant execute on function record_property_view(uuid, uuid, int) to anon, authenticated;

-- ─────────────────────────────────────────────
-- Prospectos: "qué busca" estructurado (2026-10-16)
-- `search_criteria` guarda lo que busca el prospecto (tipo, operación, zona,
-- precio mínimo/máximo, recámaras mínimas) con el MISMO formato de criterios que
-- property_alerts.criteria, para cruzarlo con las propiedades disponibles con la
-- misma coincidencia (src/lib/alertMatch.js → matchesCriteria): en Prospectos se
-- ve "qué propiedades le encajan" y en Propiedades "a qué prospectos avisarles".
-- La RLS de prospectos ya cubre la columna nueva (cada asesor ve los suyos; la
-- oficina ve todos). Hay que ejecutarlo ANTES de capturar un "qué busca": guardar
-- uno sin la columna falla; guardar un prospecto sin él funciona con o sin ella.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

alter table prospectos add column if not exists search_criteria jsonb;

-- ─────────────────────────────────────────────
-- Registro de contactos con prospectos (2026-10-19): cada vez que un asesor
-- marca "Registrar contacto" en Prospectos queda una fila aquí (canal, nota
-- opcional, quién y cuándo) — es el historial que se ve al editar el
-- prospecto. Además de esta fila, la app actualiza prospectos.last_contact_at,
-- la etapa (nuevo → contactado) y el próximo seguimiento.
-- Cada asesor ve y registra contactos solo de SUS prospectos (las políticas
-- preguntan a prospectos, que ya aplica su propio RLS). Es un historial: nadie
-- edita ni borra filas desde la app (se borran solas con el prospecto).
-- actor lo llena la base con el correo de quien registra y la política exige
-- que coincida, para que nadie firme un contacto a nombre de otra persona.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

create table if not exists prospecto_contactos (
  id bigint generated always as identity primary key,
  prospecto_id uuid not null references prospectos(id) on delete cascade,
  channel text not null check (channel in ('llamada', 'whatsapp', 'correo', 'presencial')),
  note text,
  at timestamptz not null default now(),
  actor text default auth.email()
);

create index if not exists idx_prospecto_contactos_prospecto on prospecto_contactos(prospecto_id, at desc);

alter table prospecto_contactos enable row level security;

drop policy if exists "Ver contactos de mis prospectos" on prospecto_contactos;
create policy "Ver contactos de mis prospectos" on prospecto_contactos for select
  using (exists (select 1 from prospectos p where p.id = prospecto_contactos.prospecto_id));

drop policy if exists "Registrar contactos de mis prospectos" on prospecto_contactos;
create policy "Registrar contactos de mis prospectos" on prospecto_contactos for insert
  with check (
    actor is not distinct from auth.email()
    and exists (select 1 from prospectos p where p.id = prospecto_contactos.prospecto_id)
  );

revoke all on prospecto_contactos from anon;
revoke update, delete, truncate on prospecto_contactos from authenticated;

-- ─────────────────────────────────────────────
-- Aviso de prospectos sin atender (2026-10-19): un prospecto que llegó solo
-- (sitio, chatbot, WhatsApp, alerta, simulador...) y sigue en "Nuevo" sin
-- ningún contacto registrado dispara, cada 10 minutos y solo de 8:00 a 20:00
-- hora de México (un lead de las 11 pm se avisa a las 8 am, no a medianoche):
--   · a la hora de haber llegado, push al asesor responsable (un solo aviso
--     con todos sus prospectos pendientes);
--   · 3 horas después de ese aviso, si sigue sin atenderse, push a la oficina
--     (los logins sin asesor vinculado con el apartado 'prospectos');
--   · si el prospecto no tiene asesor (por ejemplo los del chatbot), la
--     oficina recibe el aviso directo a la hora, porque nadie más lo ve.
-- unattended_alert_at / unattended_escalated_at recuerdan qué ya se avisó para
-- no repetirlo. Lo que ya estaba sin atender al agregar esto queda marcado como
-- avisado (el panel ya lo señala); solo avisa lo que llegue de aquí en adelante.
-- ⚠️ ORDEN: correr este bloque DESPUÉS de volver a desplegar la Edge Function
-- enviar-push. La versión anterior de la función ignora advisorId y office y,
-- sin section, manda el aviso (con nombres de prospectos) a TODOS los
-- dispositivos registrados; la nueva ya los respeta.
-- Misma lista de orígenes y mismos umbrales que src/lib/prospects.js
-- (INBOUND_SOURCES, UNATTENDED_WARN_HOURS): si cambian allá, cambian aquí.
-- Usa push: necesita el bloque "Notificaciones push" y las llaves VAPID (ver
-- README); quien no haya activado las notificaciones en su dispositivo solo ve
-- el aviso dentro del panel.
-- (bloque re-ejecutable: cron.schedule con un nombre que ya existe actualiza ese job)
-- ─────────────────────────────────────────────

do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'prospectos' and column_name = 'unattended_alert_at'
  ) then
    alter table prospectos add column unattended_alert_at timestamptz;
    alter table prospectos add column unattended_escalated_at timestamptz;
    update prospectos
    set unattended_alert_at = now(), unattended_escalated_at = now()
    where stage = 'nuevo'
      and last_contact_at is null
      and source in ('whatsapp', 'chatbot', 'simulador', 'estimacion', 'comparador', 'alerta', 'sitio');
  end if;
end;
$$;

create or replace function notify_unattended_prospects() returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  mx_hour int := extract(hour from (now() at time zone 'America/Mexico_City'));
  r record;
  office record;
begin
  if mx_hour < 8 or mx_hour >= 20 then
    return;
  end if;

  -- 1) Asesor responsable: pasó la primera hora sin contacto.
  for r in
    select p.advisor_id, count(*) as n, string_agg(p.name, ', ' order by p.created_at) as names
    from prospectos p
    where p.stage = 'nuevo'
      and p.last_contact_at is null
      and p.source in ('whatsapp', 'chatbot', 'simulador', 'estimacion', 'comparador', 'alerta', 'sitio')
      and p.advisor_id is not null
      and p.unattended_alert_at is null
      and p.created_at <= now() - interval '1 hour'
    group by p.advisor_id
  loop
    perform net.http_post(
      url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/enviar-push',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'publishable_key'),
        'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'agenda_cron_secret')
      ),
      body := jsonb_build_object(
        'advisorId', r.advisor_id,
        'title', case when r.n = 1 then 'Prospecto sin atender' else r.n || ' prospectos sin atender' end,
        'body', left(r.names, 150),
        'url', '/admin/prospectos'
      )
    );
  end loop;

  update prospectos
  set unattended_alert_at = now()
  where stage = 'nuevo'
    and last_contact_at is null
    and source in ('whatsapp', 'chatbot', 'simulador', 'estimacion', 'comparador', 'alerta', 'sitio')
    and advisor_id is not null
    and unattended_alert_at is null
    and created_at <= now() - interval '1 hour';

  -- 2) Oficina: el asesor ya fue avisado hace 3 horas y sigue sin atender, o el
  --    prospecto no tiene asesor y lleva más de una hora.
  select count(*) as n, string_agg(p.name || ' (' || coalesce(a.name, 'sin asesor') || ')', ', ' order by p.created_at) as names
  into office
  from prospectos p
  left join advisors a on a.id = p.advisor_id
  where p.stage = 'nuevo'
    and p.last_contact_at is null
    and p.source in ('whatsapp', 'chatbot', 'simulador', 'estimacion', 'comparador', 'alerta', 'sitio')
    and p.unattended_escalated_at is null
    and (
      (p.advisor_id is not null and p.unattended_alert_at <= now() - interval '3 hours')
      or (p.advisor_id is null and p.created_at <= now() - interval '1 hour')
    );

  if office.n > 0 then
    perform net.http_post(
      url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/enviar-push',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'publishable_key'),
        'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'agenda_cron_secret')
      ),
      body := jsonb_build_object(
        'section', 'prospectos',
        'office', true,
        'title', case when office.n = 1 then 'Prospecto sin atender' else office.n || ' prospectos sin atender' end,
        'body', left(office.names, 150),
        'url', '/admin/prospectos'
      )
    );

    update prospectos
    set unattended_escalated_at = now(),
        unattended_alert_at = coalesce(unattended_alert_at, now())
    where stage = 'nuevo'
      and last_contact_at is null
      and source in ('whatsapp', 'chatbot', 'simulador', 'estimacion', 'comparador', 'alerta', 'sitio')
      and unattended_escalated_at is null
      and (
        (advisor_id is not null and unattended_alert_at <= now() - interval '3 hours')
        or (advisor_id is null and created_at <= now() - interval '1 hour')
      );
  end if;
end;
$$;

revoke execute on function notify_unattended_prospects() from public, anon, authenticated;

select cron.schedule(
  'prospectos-sin-atender',
  '*/10 * * * *',
  $$ select notify_unattended_prospects(); $$
);

-- ─────────────────────────────────────────────
-- Agenda: lugar de la cita
-- ─────────────────────────────────────────────
-- Dirección o referencia de la cita. Alimenta el enlace "Cómo llegar" (Google
-- Maps) y el archivo de calendario (.ics) de la Agenda. Re-ejecutable; correrlo
-- antes de desplegar no es indispensable: sin la columna, guardar una cita sin
-- lugar sigue funcionando (el campo solo se manda cuando se captura).
alter table agenda_citas add column if not exists lugar text;

-- ─────────────────────────────────────────────
-- Contactos duplicados
-- ─────────────────────────────────────────────
-- Antes de guardar un prospecto nuevo, el panel pregunta si ya existe alguien
-- con el mismo teléfono (últimos 10 dígitos, sin importar el formato) o correo,
-- entre los prospectos y los clientes. Va por una función security definer
-- porque RLS deja a cada asesor ver solo sus prospectos y el aviso debe cubrir
-- los de todos: del prospecto ajeno solo se devuelve nombre, etapa y asesor
-- (sin id, no se puede abrir), nunca teléfono, correo ni notas. Los clientes
-- solo se incluyen a quien tiene el apartado 'clientes'. La misma regla está
-- en src/lib/duplicates.js (modo demo); si cambia aquí, cambia allá.
-- Re-ejecutable. Sin correrla, el panel simplemente no avisa de duplicados.
create or replace function find_contact_duplicates(p_phone text, p_email text default null, p_exclude uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_phone text := right(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), 10);
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_me uuid := my_advisor_id();
  v_found jsonb := '[]'::jsonb;
  v_clients jsonb := '[]'::jsonb;
begin
  if length(v_phone) < 10 then v_phone := null; end if;
  if v_email = '' then v_email := null; end if;
  if v_phone is null and v_email is null then return v_found; end if;

  if has_admin_section('prospectos') then
    select coalesce(jsonb_agg(row_to_json(x)::jsonb), '[]'::jsonb) into v_found
    from (
      select
        'prospect' as kind,
        case when v_me is null or p.advisor_id = v_me then p.id end as id,
        p.name,
        p.stage,
        a.name as advisor_name,
        (v_me is null or p.advisor_id = v_me) as mine,
        case when v_phone is not null and right(regexp_replace(coalesce(p.phone, ''), '\D', '', 'g'), 10) = v_phone then 'phone' else 'email' end as matched
      from prospectos p
      left join advisors a on a.id = p.advisor_id
      where (p_exclude is null or p.id <> p_exclude)
        and (
          (v_phone is not null and right(regexp_replace(coalesce(p.phone, ''), '\D', '', 'g'), 10) = v_phone)
          or (v_email is not null and lower(btrim(coalesce(p.email, ''))) = v_email)
        )
      order by p.created_at desc
      limit 5
    ) x;
  end if;

  if has_admin_section('clientes') then
    select coalesce(jsonb_agg(row_to_json(x)::jsonb), '[]'::jsonb) into v_clients
    from (
      select
        'client' as kind,
        c.id,
        c.name,
        null::text as stage,
        null::text as advisor_name,
        true as mine,
        case when v_phone is not null and right(regexp_replace(coalesce(c.phone, ''), '\D', '', 'g'), 10) = v_phone then 'phone' else 'email' end as matched
      from clients c
      where (
        (v_phone is not null and right(regexp_replace(coalesce(c.phone, ''), '\D', '', 'g'), 10) = v_phone)
        or (v_email is not null and lower(btrim(coalesce(c.email, ''))) = v_email)
      )
      order by c.created_at desc
      limit 5
    ) x;
  end if;

  return v_found || v_clients;
end;
$$;

revoke execute on function find_contact_duplicates(text, text, uuid) from public, anon;
grant execute on function find_contact_duplicates(text, text, uuid) to authenticated;

-- ─────────────────────────────────────────────
-- Textos de anuncio con IA (2026-10)
-- ─────────────────────────────────────────────
-- Cada vez que un asesor pide textos de anuncio a Claude (api/ad-copy.js) queda
-- una fila aquí; sirve solo para los topes diarios (por persona y del equipo) y
-- no guarda el texto generado. Lo ven y escriben quienes tienen el apartado
-- 'propiedades' o 'naves_industriales'. Re-ejecutable. Sin correrlo, la función
-- contesta "falta la tabla" en vez de gastar una consulta que no podría contar.
create table if not exists ad_copy_usage (
  id uuid primary key default gen_random_uuid(),
  created_by text,
  property_id uuid references properties(id) on delete set null,
  channel text,
  created_at timestamptz not null default now()
);
create index if not exists idx_ad_copy_usage_created on ad_copy_usage(created_at desc);

alter table ad_copy_usage enable row level security;

drop policy if exists "Rol con propiedades usa ad_copy_usage" on ad_copy_usage;
create policy "Rol con propiedades usa ad_copy_usage" on ad_copy_usage for all
  using (has_admin_section('propiedades') or has_admin_section('naves_industriales'))
  with check (has_admin_section('propiedades') or has_admin_section('naves_industriales'));

-- ─────────────────────────────────────────────
-- Metas mensuales del asesor (2026-10)
-- ─────────────────────────────────────────────
-- Una fila por asesor con su meta mensual (se repite cada mes hasta que la
-- cambie): contactos, visitas, prospectos nuevos y ventas; 0 = sin meta en eso.
-- Cada asesor lee y edita solo la suya (my_advisor_id(), el asesor vinculado a
-- su login en /admin/roles). El avance se calcula en el navegador con datos que
-- ya existen (src/lib/goals.js); aquí no se guarda nada más. Re-ejecutable. Sin
-- correrlo, "Mi mes" se muestra sin meta y guardar avisa que falta la tabla.
create table if not exists advisor_goals (
  advisor_id uuid primary key references advisors(id) on delete cascade,
  contacts int not null default 0 check (contacts between 0 and 9999),
  visits int not null default 0 check (visits between 0 and 9999),
  new_prospects int not null default 0 check (new_prospects between 0 and 9999),
  sales int not null default 0 check (sales between 0 and 9999),
  updated_at timestamptz not null default now()
);

alter table advisor_goals enable row level security;

drop policy if exists "Asesor ve y edita su meta" on advisor_goals;
create policy "Asesor ve y edita su meta" on advisor_goals for all
  using (my_advisor_id() is not null and my_advisor_id() = advisor_id)
  with check (my_advisor_id() is not null and my_advisor_id() = advisor_id);

-- ─────────────────────────────────────────────
-- Inicio: etiqueta "Bajó de precio" y cifras de confianza (2026-10)
-- ─────────────────────────────────────────────
-- 1) properties guarda el precio anterior y cuándo cambió, para la etiqueta
--    "Bajó de precio" de las tarjetas y la ficha. Lo escribe un trigger (no el
--    código del admin), igual que property_changes, así queda capturado sin
--    importar qué pantalla cambió el precio: al bajar guarda el precio de
--    antes; al subir lo borra. El sitio solo muestra la etiqueta 30 días.
--    properties ya es legible con la anon key, y estas dos columnas son
--    justo lo que se quiere publicar.
-- 2) public_sales_stats() da al inicio el total de ventas, las del último año,
--    el promedio de días de venta y los ids de las vendidas más recientes.
--    `ventas` es interna (RLS por apartado reportes), por eso va en una
--    función security definer que solo devuelve agregados y ids de casas que
--    ya se ven como "Vendida" en el sitio — nunca asesor, fecha exacta ni
--    quién la registró. El promedio ignora ventas sin días entre alta y venta
--    (las casas ya vendidas antes de usar el sistema se registraron el mismo
--    día). Espejo en JS: computeSalesStats() en src/lib/trustStats.js.
-- Re-ejecutable. Sin correrlo todo sigue funcionando: sin las columnas no
-- sale la etiqueta, y sin la función el inicio no muestra el bloque de cifras.
alter table properties add column if not exists previous_price numeric;
alter table properties add column if not exists price_changed_at timestamptz;

create or replace function set_price_drop() returns trigger
language plpgsql
as $$
begin
  if new.price is distinct from old.price then
    if new.price < old.price then
      new.previous_price := old.price;
    else
      new.previous_price := null;
    end if;
    new.price_changed_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists trg_set_price_drop on properties;
create trigger trg_set_price_drop
before update on properties
for each row execute function set_price_drop();

create or replace function public_sales_stats() returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'total', count(*),
    'last_12_months', count(*) filter (where v.fecha_venta >= current_date - 365),
    'avg_days_to_sell', round(avg(v.fecha_venta - p.created_at::date) filter (where v.fecha_venta - p.created_at::date > 0)),
    'recent_property_ids', coalesce((
      select jsonb_agg(r.property_id)
      from (
        select v2.property_id
        from ventas v2
        join properties p2 on p2.id = v2.property_id
        where p2.active
        order by v2.fecha_venta desc
        limit 6
      ) r
    ), '[]'::jsonb)
  )
  from ventas v
  join properties p on p.id = v.property_id;
$$;

revoke all on function public_sales_stats() from public;
grant execute on function public_sales_stats() to anon, authenticated;

-- ─────────────────────────────────────────────
-- Resumen semanal por correo (2026-10)
-- ─────────────────────────────────────────────
-- Cada lunes a las 8:00 am (hora de México) los socios reciben UN correo con lo
-- que pasó los últimos 7 días contra los 7 anteriores: ventas y su valor,
-- propiedades nuevas, visitas e interés, prospectos nuevos por origen, mensajes,
-- vistas de fichas y las propiedades más vistas, más lo que está por atender.
-- Lo manda la Edge Function supabase/functions/reporte-semanal (por Resend),
-- disparada por pg_cron con las mismas credenciales (Vault) y el mismo
-- CRON_SECRET que los demás avisos. Va a los correos cuyo rol tiene el apartado
-- 'reportes' (los mismos que ven /admin/reportes), o a WEEKLY_REPORT_TO si se
-- define ese secreto (lista separada por comas). No incluye utilidades ni
-- liquidaciones. reporte_semanal_enviados evita mandarlo dos veces la misma
-- semana. Requiere los secretos RESEND_API_KEY (y opcional RESEND_FROM,
-- SITE_URL, WEEKLY_REPORT_TO) de la función; desplegarla con la verificación
-- de JWT desactivada (valida con x-cron-secret, igual que las otras).
-- Para probar sin mandar nada: invocarla con el x-cron-secret y {"dryRun": true}.
-- (bloque re-ejecutable: cron.schedule con un nombre que ya existe actualiza ese job)
-- ─────────────────────────────────────────────

create table if not exists reporte_semanal_enviados (
  semana_inicio date primary key,
  destinatarios int not null default 0,
  created_at timestamptz not null default now()
);

alter table reporte_semanal_enviados enable row level security;

drop policy if exists "Rol con apartado reportes lee reportes semanales enviados" on reporte_semanal_enviados;
create policy "Rol con apartado reportes lee reportes semanales enviados" on reporte_semanal_enviados for select
  using (has_admin_section('reportes'));

select cron.schedule(
  'reporte-semanal',
  '0 14 * * 1', -- lunes 8:00am hora de México (UTC-6 fijo, sin horario de verano)
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/reporte-semanal',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'publishable_key'),
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'agenda_cron_secret')
    ),
    body := '{}'::jsonb
  );
  $$
);

-- ─────────────────────────────────────────────
-- Desarrollos / torres (2026-10-29): un edificio con muchos departamentos que
-- se vende como un solo proyecto (/desarrollos/:slug). Las fotos viven en la
-- torre y en cada modelo (tipología), no en cada departamento; un depto solo
-- trae número, piso, modelo, precio, estatus y vista. Por eso `models` y
-- `units` son jsonb dentro de la fila (se editan juntos, desde un solo
-- formulario, y una torre rara vez pasa de unos cientos de deptos) en vez de
-- tablas aparte. Las fotos suben al bucket público property-images, bajo el
-- prefijo desarrollos/. Hereda el apartado `propiedades` — no hace falta
-- tocar roles. La lectura pública es solo de desarrollos publicados.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

create table if not exists developments (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  tagline text,
  description text,
  zone text not null,
  address text,
  lat double precision,
  lng double precision,
  stage text not null default 'preventa' check (stage in ('preventa', 'construccion', 'entrega_inmediata')),
  delivery_date text,
  developer_name text not null,
  developer_logo text,
  hero_image text,
  images text[] not null default '{}',
  amenities text[] not null default '{}',
  models jsonb not null default '[]'::jsonb,
  units jsonb not null default '[]'::jsonb,
  disclaimer text,
  published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_developments_published on developments(published, created_at desc);

alter table developments enable row level security;

drop policy if exists "Public lee desarrollos publicados" on developments;
create policy "Public lee desarrollos publicados" on developments for select using (published = true);

drop policy if exists "Rol con apartado propiedades lee todos los desarrollos" on developments;
create policy "Rol con apartado propiedades lee todos los desarrollos" on developments for select
  using (has_admin_section('propiedades'));

drop policy if exists "Rol con apartado propiedades administra desarrollos" on developments;
create policy "Rol con apartado propiedades administra desarrollos" on developments for all
  using (has_admin_section('propiedades')) with check (has_admin_section('propiedades'));

-- ─────────────────────────────────────────────
-- Portal del cliente: más documentos, lista de pendientes y estatus del
-- trámite (2026-11)
--
-- El portal /documentos/<token> ya no es solo constancia + acta: el asesor
-- elige qué documentos le pide a ESTE cliente (INE, CURP, acta, constancia,
-- escrituras, predial, agua, luz, estado de cuenta — todos tipos que ya
-- existían en client_documents, no cambia su check de doc_type) y en qué
-- etapa va su trámite, con una nota opcional que el cliente lee tal cual.
-- El cliente ve su lista de pendientes (qué falta, qué está en revisión,
-- qué hay que corregir y qué ya entregó en la oficina) y el avance.
--
-- Una fila por cliente en client_tramites (no en client_portal_tokens: el
-- estatus es del cliente aunque todavía no tenga enlace, y regenerar el
-- enlace no debe borrarlo). Si no hay fila, la app usa la lista de
-- documentos por omisión según el tipo de cliente (clientPortal.js,
-- defaultRequestedDocs) y la primera etapa.
-- Las etapas válidas son las de TRAMITE_STAGE_KEYS en src/lib/clientPortal.js.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor,
-- DESPUÉS del bloque "Portal de documentos para clientes (autoservicio)")
-- ─────────────────────────────────────────────

create table if not exists client_tramites (
  client_id uuid primary key references clients(id) on delete cascade,
  stage text not null default 'documentos'
    check (stage in ('documentos', 'revision', 'promocion', 'oferta', 'avaluo', 'credito', 'firma', 'entrega')),
  note text check (note is null or char_length(note) <= 500),
  requested_docs text[] not null default '{}'
    check (requested_docs <@ array['ine', 'curp', 'acta_nacimiento', 'cedula_fiscal', 'escrituras', 'predial', 'agua', 'luz', 'cuenta_bancaria']::text[]),
  updated_by text,
  updated_at timestamptz not null default now()
);

alter table client_tramites enable row level security;

drop policy if exists "Rol con apartado clientes maneja client_tramites" on client_tramites;
create policy "Rol con apartado clientes maneja client_tramites" on client_tramites for all
  using (has_admin_section('clientes')) with check (has_admin_section('clientes'));

-- portal_token_status ahora también regresa: el tipo de cliente y cómo
-- compra (para elegir las etapas que se muestran), el trámite (etapa, nota,
-- documentos pedidos) y, de lo que capturó el asesor en la oficina, SOLO el
-- tipo y la fecha — nunca la ruta del archivo ni nada que lo identifique —,
-- para que la lista de pendientes no le pida al cliente algo que ya entregó.
create or replace function portal_token_status(p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  t client_portal_tokens;
  c clients;
  tr client_tramites;
  docs jsonb;
  office_docs jsonb;
begin
  select * into t from client_portal_tokens where token = p_token;
  if not found then
    return jsonb_build_object('status', 'invalido');
  end if;
  if not t.active then
    return jsonb_build_object('status', 'desactivado');
  end if;
  if now() > t.expires_at then
    return jsonb_build_object('status', 'expirado');
  end if;

  select * into c from clients where id = t.client_id;
  select * into tr from client_tramites where client_id = t.client_id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', d.id,
    'doc_type', d.doc_type,
    'file_kind', d.file_kind,
    'review_status', d.review_status,
    'review_notes', d.review_notes,
    'extracted_data', d.extracted_data,
    'qr_validated', d.qr_validated,
    'client_confirmed', d.client_confirmed,
    'captured_at', d.captured_at
  ) order by d.captured_at desc), '[]'::jsonb)
  into docs
  from client_documents d
  where d.client_id = t.client_id and d.source = 'client_portal';

  select coalesce(jsonb_agg(jsonb_build_object('doc_type', d.doc_type, 'captured_at', d.captured_at) order by d.captured_at desc), '[]'::jsonb)
  into office_docs
  from client_documents d
  where d.client_id = t.client_id and d.source = 'admin_capture';

  return jsonb_build_object(
    'status', 'activo',
    'client_name', split_part(c.name, ' ', 1),
    'client_type', c.type,
    'financiamiento', c.financiamiento,
    'tramite', case when tr.client_id is null then null else jsonb_build_object(
      'stage', tr.stage,
      'note', tr.note,
      'requested_docs', to_jsonb(tr.requested_docs),
      'updated_at', tr.updated_at
    ) end,
    'documents', docs,
    'office_documents', office_docs
  );
end;
$$;

revoke all on function portal_token_status(text) from public;
grant execute on function portal_token_status(text) to anon, authenticated;

-- ─────────────────────────────────────────────
-- Agendar visita con horarios reales (2026-11-03) — fase 1: base de datos.
-- Hasta ahora "Agendar visita" de la ficha guardaba la fecha como TEXTO dentro
-- de un contact_message y alguien tenía que agendarla a mano en la Agenda. Con
-- esto el visitante elige un horario libre del asesor y la cita cae directo en
-- agenda_citas. La lógica de horarios vive en estas funciones y se espeja en
-- src/lib/visitSlots.js (modo demo y pruebas): si cambia una regla, cambia en
-- los dos lados.
--
-- · advisor_visit_settings / advisor_availability / advisor_time_off: cuándo
--   atiende cada asesor. La reserva en línea NO se activa sola: un asesor sin
--   fila de ajustes con enabled = true (o sin ventanas) no ofrece horarios y
--   la ficha sigue con el formulario de siempre.
-- · agenda_citas gana propiedad, duración, estatus, origen, enlace secreto
--   (booking_token) y los datos de contacto de quien reservó sin ser cliente.
--   Las citas existentes quedan como 'confirmada' / 'admin'.
-- · get_visit_slots / book_visit / get_booking / reschedule_booking /
--   cancel_booking / confirm_booking_attendance son las ÚNICAS puertas del
--   navegador sin sesión (security definer, devuelven jsonb {error: 'codigo'}
--   en vez de lanzar excepciones, igual que portal_register_consent). Nadie
--   con rol anon lee agenda_citas directo ni ve datos de otras citas.
-- · Todo se calcula en hora de México (America/Mexico_City): el servidor corre
--   en UTC. Una cita que reserva el visitante también crea un contact_message
--   (canal 'visita') para reutilizar el aviso de WhatsApp y el inbox actuales.
-- · Doble reserva: book_visit toma un candado por asesor y día antes de
--   revisar el horario, así dos personas no se llevan el mismo.
-- · Fase 4 (/visita/:token): get_booking_slots da los horarios libres del MISMO
--   asesor de la cita (reschedule_booking no cambia de asesor, y el listado de
--   la ficha mezcla a todos). Al reprogramar o cancelar, el cliente le avisa al
--   asesor con un contact_message canal 'visita_cambio' (visit_notify_change):
--   el trigger de WhatsApp y el inbox de Mensajes ya existentes hacen el resto,
--   sin plantillas nuevas. Confirmar asistencia NO avisa: no vale un WhatsApp
--   por cada confirmación; se ve en la Agenda y en Mi día.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

create table if not exists advisor_visit_settings (
  advisor_id uuid primary key references advisors(id) on delete cascade,
  enabled boolean not null default false,
  slot_minutes int not null default 60 check (slot_minutes in (30, 45, 60, 90, 120)),
  min_notice_hours int not null default 2 check (min_notice_hours between 0 and 168),
  horizon_days int not null default 14 check (horizon_days between 1 and 60),
  updated_at timestamptz not null default now()
);

-- weekday: 0 = domingo … 6 = sábado (igual que JavaScript y extract(dow)).
create table if not exists advisor_availability (
  id uuid primary key default gen_random_uuid(),
  advisor_id uuid not null references advisors(id) on delete cascade,
  weekday smallint not null check (weekday between 0 and 6),
  start_time time not null,
  end_time time not null,
  created_at timestamptz not null default now(),
  check (end_time > start_time)
);

create index if not exists idx_advisor_availability_advisor on advisor_availability(advisor_id, weekday);

create table if not exists advisor_time_off (
  id uuid primary key default gen_random_uuid(),
  advisor_id uuid not null references advisors(id) on delete cascade,
  fecha_inicio date not null,
  fecha_fin date not null,
  motivo text,
  created_at timestamptz not null default now(),
  check (fecha_fin >= fecha_inicio)
);

create index if not exists idx_advisor_time_off_advisor on advisor_time_off(advisor_id, fecha_inicio);

-- Intentos de reservar desde el sitio, para limitar abuso por teléfono e IP.
-- RLS sin políticas: solo book_visit (security definer) escribe y lee.
create table if not exists visit_booking_attempts (
  id uuid primary key default gen_random_uuid(),
  phone_digits text,
  ip text,
  created_at timestamptz not null default now()
);

create index if not exists idx_visit_booking_attempts_phone on visit_booking_attempts(phone_digits, created_at desc);
create index if not exists idx_visit_booking_attempts_ip on visit_booking_attempts(ip, created_at desc);

alter table advisor_visit_settings enable row level security;
alter table advisor_availability enable row level security;
alter table advisor_time_off enable row level security;
alter table visit_booking_attempts enable row level security;

-- Cada asesor administra su propio horario; un acceso con 'agenda' sin asesor
-- vinculado (administración) administra el de todos — mismo criterio que agenda_citas.
drop policy if exists "Horario de visitas propio o todos con agenda" on advisor_visit_settings;
create policy "Horario de visitas propio o todos con agenda" on advisor_visit_settings for all
  using (has_admin_section('agenda') and (my_advisor_id() is null or my_advisor_id() = advisor_id))
  with check (has_admin_section('agenda') and (my_advisor_id() is null or my_advisor_id() = advisor_id));

drop policy if exists "Disponibilidad propia o todos con agenda" on advisor_availability;
create policy "Disponibilidad propia o todos con agenda" on advisor_availability for all
  using (has_admin_section('agenda') and (my_advisor_id() is null or my_advisor_id() = advisor_id))
  with check (has_admin_section('agenda') and (my_advisor_id() is null or my_advisor_id() = advisor_id));

drop policy if exists "Descansos propios o todos con agenda" on advisor_time_off;
create policy "Descansos propios o todos con agenda" on advisor_time_off for all
  using (has_admin_section('agenda') and (my_advisor_id() is null or my_advisor_id() = advisor_id))
  with check (has_admin_section('agenda') and (my_advisor_id() is null or my_advisor_id() = advisor_id));

alter table agenda_citas add column if not exists property_id uuid references properties(id) on delete set null;
alter table agenda_citas add column if not exists duracion_min int not null default 60 check (duracion_min between 15 and 480);
alter table agenda_citas add column if not exists status text not null default 'confirmada'
  check (status in ('confirmada', 'cancelada', 'realizada', 'no_asistio', 'solicitada'));
alter table agenda_citas add column if not exists source text not null default 'admin' check (source in ('admin', 'sitio'));
alter table agenda_citas add column if not exists booking_token text unique check (booking_token ~ '^[0-9a-f]{32}$');
alter table agenda_citas add column if not exists contact_name text;
alter table agenda_citas add column if not exists contact_phone text;
alter table agenda_citas add column if not exists contact_email text;
alter table agenda_citas add column if not exists message_id uuid references contact_messages(id) on delete set null;
-- Fase 6: el prospecto en que se convirtió (o al que se sumó) quien reservó la visita.
alter table agenda_citas add column if not exists prospecto_id uuid references prospectos(id) on delete set null;
alter table agenda_citas add column if not exists reschedule_count int not null default 0;
alter table agenda_citas add column if not exists client_confirmed_at timestamptz;
alter table agenda_citas add column if not exists cancelled_reason text;
alter table agenda_citas add column if not exists cancelled_by text check (cancelled_by in ('cliente', 'asesor'));

create index if not exists idx_agenda_citas_property on agenda_citas(property_id);
create index if not exists idx_agenda_citas_status on agenda_citas(status);

-- ── Interno: horarios libres de UN asesor entre dos fechas ──
-- Sin grant: solo lo llaman las funciones públicas de abajo. p_exclude_cita
-- libera el horario de la propia cita al reprogramarla.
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

-- ── Público: horarios libres para visitar una propiedad ──
-- Une los de todos los asesores de la propiedad y, por cada horario, dice cuáles
-- asesores (nombre y foto, nada de contacto) están libres a esa hora.
create or replace function get_visit_slots(p_property_id uuid, p_from date default null, p_days int default 14)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  prop properties;
  today date := (now() at time zone 'America/Mexico_City')::date;
  d_from date;
  d_to date;
  result jsonb;
begin
  select * into prop from properties where id = p_property_id;
  if not found or not prop.active or prop.status = 'vendida' then
    return jsonb_build_object('slots', '[]'::jsonb);
  end if;

  d_from := greatest(coalesce(p_from, today), today);
  d_to := d_from + greatest(least(coalesce(p_days, 14), 60), 1);

  select coalesce(jsonb_agg(jsonb_build_object('fecha', x.fecha, 'hora', to_char(x.hora, 'HH24:MI'), 'advisors', x.advisors) order by x.fecha, x.hora), '[]'::jsonb)
  into result
  from (
    select f.fecha, f.hora,
           jsonb_agg(jsonb_build_object('id', a.id, 'name', a.name, 'photo_url', a.photo_url) order by a.name, a.id) as advisors
    from property_advisors pa
    join advisors a on a.id = pa.advisor_id and a.active
    cross join lateral visit_free_slots(a.id, d_from, d_to) f
    where pa.property_id = p_property_id
    group by f.fecha, f.hora
  ) x;

  return jsonb_build_object('slots', result);
end;
$$;

revoke all on function get_visit_slots(uuid, date, int) from public;
grant execute on function get_visit_slots(uuid, date, int) to anon, authenticated;

-- ── Público: reservar una visita ──
-- Errores (jsonb {error}): invalid_name, invalid_email, invalid_phone,
-- invalid_note, invalid_slot, property_unavailable, rate_limited,
-- too_many_active, slot_unavailable.
create or replace function book_visit(
  p_property_id uuid,
  p_fecha date,
  p_hora time,
  p_name text,
  p_email text,
  p_phone text,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  now_mx timestamp := (now() at time zone 'America/Mexico_City');
  headers json;
  client_ip text;
  digits text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  prop properties;
  candidate record;
  chosen uuid;
  chosen_adv advisors;
  free boolean;
  msg_id uuid;
  prospect_id uuid;
  cita agenda_citas;
  label text;
  fecha_txt text;
begin
  if coalesce(trim(p_name), '') = '' or length(trim(p_name)) > 120 then return jsonb_build_object('error', 'invalid_name'); end if;
  if coalesce(trim(p_email), '') !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' then return jsonb_build_object('error', 'invalid_email'); end if;
  if length(digits) < 10 or length(digits) > 15 then return jsonb_build_object('error', 'invalid_phone'); end if;
  if length(coalesce(p_note, '')) > 500 then return jsonb_build_object('error', 'invalid_note'); end if;
  if p_fecha is null or p_hora is null then return jsonb_build_object('error', 'invalid_slot'); end if;

  select * into prop from properties where id = p_property_id;
  if not found or not prop.active or prop.status = 'vendida' then
    return jsonb_build_object('error', 'property_unavailable');
  end if;

  -- Límite de abuso: 5 intentos por teléfono y 10 por IP en la última hora, y
  -- máximo 2 visitas futuras activas por teléfono (últimos 10 dígitos).
  headers := nullif(current_setting('request.headers', true), '')::json;
  client_ip := nullif(trim(split_part(coalesce(headers ->> 'x-forwarded-for', headers ->> 'cf-connecting-ip', ''), ',', 1)), '');

  if (select count(*) from visit_booking_attempts where phone_digits = right(digits, 10) and created_at > now() - interval '1 hour') >= 5
     or (client_ip is not null and (select count(*) from visit_booking_attempts a where a.ip = client_ip and a.created_at > now() - interval '1 hour') >= 10) then
    return jsonb_build_object('error', 'rate_limited');
  end if;
  insert into visit_booking_attempts (phone_digits, ip) values (right(digits, 10), client_ip);

  if (
    select count(*) from agenda_citas c
    where c.source = 'sitio' and c.status in ('confirmada', 'solicitada') and c.fecha >= now_mx::date
      and right(regexp_replace(coalesce(c.contact_phone, ''), '\D', '', 'g'), 10) = right(digits, 10)
  ) >= 2 then
    return jsonb_build_object('error', 'too_many_active');
  end if;

  -- Candado por asesor y día, siempre en el mismo orden (sin interbloqueos):
  -- dos reservas del mismo horario se forman en fila y la segunda ya ve la primera.
  for candidate in
    select a.id from property_advisors pa join advisors a on a.id = pa.advisor_id and a.active
    where pa.property_id = p_property_id order by a.id
  loop
    perform pg_advisory_xact_lock(hashtextextended(candidate.id::text || p_fecha::text, 0));
  end loop;

  -- Entre los asesores libres a esa hora, el de menos citas ese día (empate: menor id).
  for candidate in
    select a.id from property_advisors pa join advisors a on a.id = pa.advisor_id and a.active
    where pa.property_id = p_property_id order by a.id
  loop
    select exists (select 1 from visit_free_slots(candidate.id, p_fecha, p_fecha) f where f.hora = p_hora) into free;
    if free then
      if chosen is null or
         (select count(*) from agenda_citas c where c.advisor_id = candidate.id and c.fecha = p_fecha and c.status <> 'cancelada')
         < (select count(*) from agenda_citas c where c.advisor_id = chosen and c.fecha = p_fecha and c.status <> 'cancelada') then
        chosen := candidate.id;
      end if;
    end if;
  end loop;

  if chosen is null then return jsonb_build_object('error', 'slot_unavailable'); end if;
  select * into chosen_adv from advisors where id = chosen;

  label := case when prop.code is not null then trim(prop.title) || ' (' || prop.code || ')' else trim(prop.title) end;
  fecha_txt := to_char(p_fecha, 'DD/MM/YYYY');

  insert into contact_messages (name, email, phone, message, property_id, channel, details)
  values (
    trim(p_name), trim(p_email), trim(p_phone),
    'Visita agendada — ' || label || E'.\nFecha: ' || fecha_txt || ' a las ' || to_char(p_hora, 'HH24:MI')
      || case when coalesce(trim(p_note), '') <> '' then E'\nNota: ' || trim(p_note) else '' end,
    p_property_id, 'visita',
    jsonb_build_object('fecha', p_fecha, 'hora', to_char(p_hora, 'HH24:MI'), 'advisor_id', chosen)
  )
  returning id into msg_id;

  -- Fase 6: quien reserva ya es un prospecto (interesado, con seguimiento al día siguiente de la visita);
  -- si ya hay uno abierto con ese teléfono o correo se actualiza en vez de duplicarlo.
  prospect_id := visit_promote_prospect(p_property_id, chosen, trim(p_name), trim(p_phone), trim(p_email), p_fecha, p_hora, msg_id, p_note);

  insert into agenda_citas (
    advisor_id, property_id, titulo, fecha, hora, duracion_min, actividades, lugar,
    status, source, booking_token, contact_name, contact_phone, contact_email, message_id, prospecto_id
  )
  values (
    chosen, p_property_id, 'Visita: ' || label, p_fecha, p_hora,
    (select slot_minutes from advisor_visit_settings where advisor_id = chosen),
    nullif(trim(coalesce(p_note, '')), ''), prop.address,
    'confirmada', 'sitio', replace(gen_random_uuid()::text, '-', ''),
    trim(p_name), trim(p_phone), trim(p_email), msg_id, prospect_id
  )
  returning * into cita;

  return jsonb_build_object(
    'ok', true,
    'token', cita.booking_token,
    'fecha', cita.fecha,
    'hora', to_char(cita.hora, 'HH24:MI'),
    'duracion_min', cita.duracion_min,
    'advisor', jsonb_build_object('id', chosen_adv.id, 'name', chosen_adv.name, 'phone', chosen_adv.phone, 'whatsapp', chosen_adv.whatsapp, 'photo_url', chosen_adv.photo_url),
    'property', jsonb_build_object('id', prop.id, 'title', prop.title, 'code', prop.code, 'address', prop.address)
  );
end;
$$;

revoke all on function book_visit(uuid, date, time, text, text, text, text) from public;
grant execute on function book_visit(uuid, date, time, text, text, text, text) to anon, authenticated;

-- ── Público (con token): ver una visita reservada ──
create or replace function get_booking(p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  c agenda_citas;
  adv advisors;
  prop properties;
  cl_name text;
  now_mx timestamp := (now() at time zone 'America/Mexico_City');
  start_at timestamp;
  mins_until numeric;
begin
  select * into c from agenda_citas where booking_token = p_token and p_token ~ '^[0-9a-f]{32}$';
  if not found then return jsonb_build_object('status', 'invalido'); end if;

  select * into adv from advisors where id = c.advisor_id;
  select * into prop from properties where id = c.property_id;
  -- Una cita que capturó el equipo en la Agenda también tiene enlace: el nombre sale del cliente ligado.
  select name into cl_name from clients where id = c.client_id;
  start_at := c.fecha + coalesce(c.hora, time '00:00');
  mins_until := extract(epoch from (start_at - now_mx)) / 60;

  return jsonb_build_object(
    'status', c.status,
    'fecha', c.fecha,
    'hora', to_char(c.hora, 'HH24:MI'),
    'duracion_min', c.duracion_min,
    'client_name', split_part(coalesce(nullif(trim(c.contact_name), ''), cl_name, ''), ' ', 1),
    'titulo', c.titulo,
    'lugar', c.lugar,
    'client_confirmed_at', c.client_confirmed_at,
    'reschedule_count', c.reschedule_count,
    -- Una cita del sitio se mueve siempre (se reservó con los horarios de su asesor); una que capturó el
    -- equipo, solo si su asesor ofrece horarios en línea (si no, no hay a dónde moverla desde aquí).
    'can_reschedule', c.status = 'confirmada' and c.hora is not null and mins_until >= 120 and c.reschedule_count < 2
      and (c.source = 'sitio' or exists (select 1 from advisor_visit_settings s where s.advisor_id = c.advisor_id and s.enabled)),
    'can_cancel', c.status in ('confirmada', 'solicitada') and c.hora is not null and mins_until > 0,
    'can_confirm', c.status = 'confirmada' and c.hora is not null and mins_until > 0 and c.client_confirmed_at is null,
    'advisor', case when adv.id is null then null else
      jsonb_build_object('id', adv.id, 'name', adv.name, 'phone', adv.phone, 'whatsapp', adv.whatsapp, 'photo_url', adv.photo_url)
    end,
    'property', case when prop.id is null then null else
      jsonb_build_object('id', prop.id, 'title', prop.title, 'code', prop.code, 'address', prop.address, 'main_image', prop.main_image, 'lat', prop.lat, 'lng', prop.lng)
    end
  );
end;
$$;

revoke all on function get_booking(text) from public;
grant execute on function get_booking(text) to anon, authenticated;

-- ── Interno: avisar al asesor que el cliente movió o canceló su visita ──
-- Sin grant: solo lo llaman reschedule_booking / cancel_booking. Texto igual al
-- de buildBookingChangeMessage() en src/lib/visitSlots.js.
create or replace function visit_notify_change(p_cita agenda_citas, p_kind text, p_old_fecha date, p_old_hora time, p_detail text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  prop properties;
  cl record;
  label text;
  msg text;
begin
  select * into prop from properties where id = p_cita.property_id;
  select name, phone, email into cl from clients where id = p_cita.client_id;
  label := coalesce(case when prop.code is not null then trim(prop.title) || ' (' || prop.code || ')' else trim(prop.title) end, trim(p_cita.titulo));

  if p_kind = 'reprogramada' then
    msg := 'Visita reprogramada por el cliente — ' || label || E'.\nAntes: ' || to_char(p_old_fecha, 'DD/MM/YYYY') || ' a las ' || to_char(p_old_hora, 'HH24:MI')
      || E'\nAhora: ' || to_char(p_cita.fecha, 'DD/MM/YYYY') || ' a las ' || to_char(p_cita.hora, 'HH24:MI');
  else
    msg := 'Visita cancelada por el cliente — ' || label || E'.\nEra el ' || to_char(p_old_fecha, 'DD/MM/YYYY') || ' a las ' || to_char(p_old_hora, 'HH24:MI')
      || case when coalesce(trim(p_detail), '') <> '' then E'\nMotivo: ' || trim(p_detail) else '' end;
  end if;

  insert into contact_messages (name, email, phone, message, property_id, channel, details)
  values (
    coalesce(nullif(trim(p_cita.contact_name), ''), cl.name, '(sin nombre)'), coalesce(p_cita.contact_email, cl.email, ''), coalesce(p_cita.contact_phone, cl.phone), msg,
    p_cita.property_id, 'visita_cambio',
    jsonb_build_object('cita_id', p_cita.id, 'kind', p_kind, 'advisor_id', p_cita.advisor_id)
  );
end;
$$;

revoke all on function visit_notify_change(agenda_citas, text, date, time, text) from public;

-- ── Público (con token): horarios libres del asesor de ESTA visita, para moverla ──
-- Solo si la visita sigue confirmada. La propia cita no estorba (se puede correr
-- media hora). Mismo formato que get_visit_slots: { slots: [{fecha, hora}] }.
create or replace function get_booking_slots(p_token text, p_days int default 14)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  c agenda_citas;
  today date := (now() at time zone 'America/Mexico_City')::date;
  result jsonb;
begin
  select * into c from agenda_citas where booking_token = p_token and p_token ~ '^[0-9a-f]{32}$';
  if not found or c.status <> 'confirmada' then return jsonb_build_object('slots', '[]'::jsonb); end if;

  select coalesce(jsonb_agg(jsonb_build_object('fecha', f.fecha, 'hora', to_char(f.hora, 'HH24:MI')) order by f.fecha, f.hora), '[]'::jsonb)
  into result
  from visit_free_slots(c.advisor_id, today, today + greatest(least(coalesce(p_days, 14), 60), 1), c.id) f;

  return jsonb_build_object('slots', result);
end;
$$;

revoke all on function get_booking_slots(text, int) from public;
grant execute on function get_booking_slots(text, int) to anon, authenticated;

-- ── Público (con token): mover la visita a otro horario del mismo asesor ──
-- Errores: not_found, not_active, too_late (menos de 2 h), limit_reached
-- (2 cambios ya usados), slot_unavailable.
create or replace function reschedule_booking(p_token text, p_fecha date, p_hora time)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  c agenda_citas;
  now_mx timestamp := (now() at time zone 'America/Mexico_City');
  free boolean;
  old_fecha date;
  old_hora time;
begin
  select * into c from agenda_citas where booking_token = p_token and p_token ~ '^[0-9a-f]{32}$';
  if not found then return jsonb_build_object('error', 'not_found'); end if;
  if c.status <> 'confirmada' or c.hora is null then return jsonb_build_object('error', 'not_active'); end if;
  old_fecha := c.fecha;
  old_hora := c.hora;
  if (c.fecha + c.hora) - now_mx < interval '2 hours' then return jsonb_build_object('error', 'too_late'); end if;
  if c.reschedule_count >= 2 then return jsonb_build_object('error', 'limit_reached'); end if;
  if p_fecha is null or p_hora is null then return jsonb_build_object('error', 'slot_unavailable'); end if;

  perform pg_advisory_xact_lock(hashtextextended(c.advisor_id::text || p_fecha::text, 0));

  select exists (select 1 from visit_free_slots(c.advisor_id, p_fecha, p_fecha, c.id) f where f.hora = p_hora) into free;
  if not free then return jsonb_build_object('error', 'slot_unavailable'); end if;

  -- Se reinician los recordatorios y la confirmación de asistencia: la cita es otra.
  update agenda_citas
  set fecha = p_fecha, hora = p_hora, reschedule_count = reschedule_count + 1,
      reminder_sent_at = null, client_reminder_sent_at = null, client_confirmed_at = null,
      updated_at = now()
  where id = c.id
  returning * into c;

  perform visit_notify_change(c, 'reprogramada', old_fecha, old_hora);

  return jsonb_build_object('ok', true, 'fecha', c.fecha, 'hora', to_char(c.hora, 'HH24:MI'), 'reschedule_count', c.reschedule_count);
end;
$$;

revoke all on function reschedule_booking(text, date, time) from public;
grant execute on function reschedule_booking(text, date, time) to anon, authenticated;

-- ── Público (con token): cancelar la visita (hasta la hora de la cita) ──
create or replace function cancel_booking(p_token text, p_reason text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  c agenda_citas;
  now_mx timestamp := (now() at time zone 'America/Mexico_City');
begin
  select * into c from agenda_citas where booking_token = p_token and p_token ~ '^[0-9a-f]{32}$';
  if not found then return jsonb_build_object('error', 'not_found'); end if;
  if c.status not in ('confirmada', 'solicitada') then return jsonb_build_object('error', 'not_active'); end if;
  if c.hora is not null and (c.fecha + c.hora) <= now_mx then return jsonb_build_object('error', 'too_late'); end if;

  update agenda_citas
  set status = 'cancelada', cancelled_by = 'cliente', cancelled_reason = nullif(left(trim(coalesce(p_reason, '')), 300), ''), updated_at = now()
  where id = c.id;

  -- c sigue con la fecha y la hora originales (el update no la reasigna).
  perform visit_notify_change(c, 'cancelada', c.fecha, c.hora, left(trim(coalesce(p_reason, '')), 300));

  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function cancel_booking(text, text) from public;
grant execute on function cancel_booking(text, text) to anon, authenticated;

-- ── Público (con token): "sí voy a asistir" ──
create or replace function confirm_booking_attendance(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  c agenda_citas;
  now_mx timestamp := (now() at time zone 'America/Mexico_City');
begin
  select * into c from agenda_citas where booking_token = p_token and p_token ~ '^[0-9a-f]{32}$';
  if not found then return jsonb_build_object('error', 'not_found'); end if;
  if c.status <> 'confirmada' then return jsonb_build_object('error', 'not_active'); end if;
  if c.hora is not null and (c.fecha + c.hora) <= now_mx then return jsonb_build_object('error', 'too_late'); end if;

  update agenda_citas set client_confirmed_at = coalesce(client_confirmed_at, now()), updated_at = now() where id = c.id;
  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function confirm_booking_attendance(text) from public;
grant execute on function confirm_booking_attendance(text) to anon, authenticated;

-- ─────────────────────────────────────────────
-- Agendar visita con horarios reales, fase 5 (2026-11-03): correos y recordatorios.
-- A quien reservó desde el sitio (agenda_citas.source = 'sitio', con contact_email) se le manda
-- por correo (Resend):
--   · al reservar: confirmación, con el enlace /visita/<token> y el .ics adjunto;
--   · al cambiar el horario (el cliente desde /visita/<token> o el asesor desde la Agenda):
--     el nuevo horario, con el .ics actualizado;
--   · al cancelarse (el cliente o el asesor): aviso con el enlace para agendar otra;
--   · ~24 h antes: recordatorio con el botón para confirmar asistencia;
--   · ~2 h antes: recordatorio con el mapa.
-- Edge Functions (se despliegan con la verificación de JWT DESACTIVADA, como las demás de
-- Agenda; validan con el mismo x-cron-secret y usan la service role key):
--   · supabase/functions/visita-correo         — la llama el trigger de abajo (confirmación y cambios);
--   · supabase/functions/visita-recordatorios  — la llama pg_cron cada 15 minutos.
-- Variables de las funciones: RESEND_API_KEY (obligatoria; la misma de enviar-correo y de las
-- alertas), RESEND_FROM y SITE_URL (opcionales; por omisión avisos@aclpropiedades.com y
-- https://acl-propiedades.vercel.app).
-- · email_reminder_24h_at / email_reminder_2h_at: cada recordatorio se "reclama" antes de mandarse,
--   así dos corridas nunca lo duplican. Al cambiar la fecha u hora de una cita (por quien sea) se
--   reinician TODOS sus recordatorios (trg_agenda_citas_reset_reminders): son otra cita.
-- · El trigger de correo nunca hace fallar una reserva, un cambio ni una cancelación: si no se pudo
--   encolar el correo (falta un secreto de Vault, pg_net caído…) solo deja un WARNING en el log.
-- · El recordatorio de WhatsApp de la tarde anterior (agenda-recordatorio-cliente) ahora también
--   cubre estas visitas, salvo a quien ya confirmó su asistencia (client_confirmed_at).
-- (bloque re-ejecutable: cron.schedule con un nombre que ya existe actualiza ese job)
-- ─────────────────────────────────────────────

alter table agenda_citas add column if not exists email_reminder_24h_at timestamptz;
alter table agenda_citas add column if not exists email_reminder_2h_at timestamptz;

create or replace function agenda_citas_reset_reminders()
returns trigger
language plpgsql
as $$
begin
  if new.fecha is distinct from old.fecha or new.hora is distinct from old.hora then
    new.reminder_sent_at := null;
    new.client_reminder_sent_at := null;
    new.email_reminder_24h_at := null;
    new.email_reminder_2h_at := null;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_agenda_citas_reset_reminders on agenda_citas;
create trigger trg_agenda_citas_reset_reminders
before update on agenda_citas
for each row execute function agenda_citas_reset_reminders();

create or replace function notify_visit_email()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  kind text;
begin
  -- Solo reservas del sitio con correo. Las citas que crea el equipo a mano no mandan correo.
  if new.source is distinct from 'sitio' or coalesce(trim(new.contact_email), '') = '' then
    return new;
  end if;

  if tg_op = 'INSERT' then
    kind := case when new.status = 'solicitada' then 'solicitud' else 'confirmacion' end;
  elsif old.status in ('confirmada', 'solicitada') and new.status = 'cancelada' then
    kind := 'cancelacion';
  elsif old.status in ('cancelada', 'solicitada') and new.status = 'confirmada' then
    kind := 'confirmacion'; -- el asesor reactivó una visita cancelada o tomó una solicitud sin asesor
  elsif new.status = 'confirmada' and (new.fecha is distinct from old.fecha or new.hora is distinct from old.hora) then
    kind := 'reprogramada';
  else
    return new;
  end if;

  begin
    perform net.http_post(
      url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/visita-correo',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'publishable_key'),
        'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'agenda_cron_secret')
      ),
      body := jsonb_build_object('cita_id', new.id, 'kind', kind)
    );
  exception when others then
    raise warning 'notify_visit_email: no se pudo encolar el correo (%) de la cita %: %', kind, new.id, sqlerrm;
  end;

  return new;
end;
$$;

drop trigger if exists trg_notify_visit_email on agenda_citas;
create trigger trg_notify_visit_email
after insert or update on agenda_citas
for each row execute function notify_visit_email();

select cron.schedule(
  'visita-recordatorios',
  '*/15 * * * *',
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/visita-recordatorios',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'publishable_key'),
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'agenda_cron_secret')
    ),
    body := '{}'::jsonb
  );
  $$
);

-- ─────────────────────────────────────────────
-- Agendar visita con horarios reales, fase 6 (2026-11-03): cierre del ciclo.
-- · Quien reserva desde el sitio ya es un prospecto: book_visit llama a visit_promote_prospect, que
--   crea uno (fuente 'visita_agendada', etapa 'interesado', último contacto = ahora, seguimiento el
--   día DESPUÉS de la visita: ahí le toca al asesor llamar a preguntar qué le pareció) o, si ya hay un
--   prospecto ABIERTO con ese teléfono (últimos 10 dígitos) o correo, lo actualiza en vez de duplicarlo:
--   sube de 'nuevo'/'contactado' a 'interesado', anota la visita y adelanta el seguimiento si el que
--   tenía era anterior a hoy o posterior a la visita. Un prospecto cerrado o perdido no cuenta como
--   existente. agenda_citas.prospecto_id guarda la liga.
-- · trg_agenda_citas_sync_prospect mantiene ese seguimiento al día: si se mueve la visita, lo mueve
--   también (solo si seguía siendo la fecha automática, para no pisar una que el asesor cambió a
--   mano); si se cancela o el cliente no asiste, lo pone para mañana (recontactar pronto).
-- · property_visits.cita_id liga la visita registrada con la cita de la que salió ("Realizada" en la
--   Agenda abre el formulario ya prellenado): una cita no puede tener dos visitas (unique).
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

alter table property_visits add column if not exists cita_id uuid unique references agenda_citas(id) on delete set null;

-- p_requested = true cuando es una solicitud sin asesor (request_visit): el texto dice "Solicitó" y no
-- "Agendó", y el prospecto nace sin asesor (p_advisor_id null) hasta que alguien tome la visita.
drop function if exists visit_promote_prospect(uuid, uuid, text, text, text, date, time, uuid, text);

create or replace function visit_promote_prospect(
  p_property_id uuid,
  p_advisor_id uuid,
  p_name text,
  p_phone text,
  p_email text,
  p_fecha date,
  p_hora time,
  p_message_id uuid,
  p_note text default null,
  p_requested boolean default false
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  today date := (now() at time zone 'America/Mexico_City')::date;
  prop properties;
  label text;
  phone10 text := right(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), 10);
  email_l text := lower(trim(coalesce(p_email, '')));
  follow date := p_fecha + 1;
  line text;
  existing prospectos;
  new_id uuid;
begin
  select * into prop from properties where id = p_property_id;
  label := coalesce(case when prop.code is not null then trim(prop.title) || ' (' || prop.code || ')' else trim(prop.title) end, 'una propiedad');
  line := case when p_requested then 'Solicitó una visita a ' else 'Agendó una visita a ' end
    || label || ' el ' || to_char(p_fecha, 'DD/MM/YYYY') || ' a las ' || to_char(p_hora, 'HH24:MI')
    || case when coalesce(trim(p_note), '') <> '' then '. Nota: ' || trim(p_note) else '' end;

  select * into existing from prospectos
  where stage in ('nuevo', 'contactado', 'interesado', 'negociacion')
    and (
      (length(phone10) = 10 and right(regexp_replace(coalesce(phone, ''), '\D', '', 'g'), 10) = phone10)
      or (email_l <> '' and lower(trim(coalesce(email, ''))) = email_l)
    )
  order by created_at desc
  limit 1;

  if found then
    update prospectos
    set stage = case when stage in ('nuevo', 'contactado') then 'interesado' else stage end,
        last_contact_at = now(),
        next_followup_at = case when next_followup_at is null or next_followup_at < today or next_followup_at > follow then follow else next_followup_at end,
        property_id = coalesce(property_id, p_property_id),
        notes = case when coalesce(notes, '') = '' then line else notes || E'\n' || line end,
        updated_at = now()
    where id = existing.id;
    return existing.id;
  end if;

  insert into prospectos (name, phone, email, source, stage, advisor_id, property_id, message_id, notes, last_contact_at, next_followup_at, created_by)
  values (p_name, p_phone, p_email, 'visita_agendada', 'interesado', p_advisor_id, p_property_id, p_message_id, line, now(), follow, 'sitio')
  returning id into new_id;
  return new_id;
end;
$$;

revoke all on function visit_promote_prospect(uuid, uuid, text, text, text, date, time, uuid, text, boolean) from public;

create or replace function agenda_citas_sync_prospect()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  today date := (now() at time zone 'America/Mexico_City')::date;
begin
  if new.prospecto_id is null or new.source is distinct from 'sitio' then return new; end if;

  if new.status = 'confirmada' and new.fecha is distinct from old.fecha then
    update prospectos set next_followup_at = new.fecha + 1, updated_at = now()
    where id = new.prospecto_id and next_followup_at = old.fecha + 1 and stage in ('nuevo', 'contactado', 'interesado', 'negociacion');
  elsif old.status in ('confirmada', 'solicitada') and new.status in ('cancelada', 'no_asistio') then
    update prospectos set next_followup_at = today + 1, updated_at = now()
    where id = new.prospecto_id and next_followup_at = new.fecha + 1 and stage in ('nuevo', 'contactado', 'interesado', 'negociacion');
  end if;
  return new;
end;
$$;

drop trigger if exists trg_agenda_citas_sync_prospect on agenda_citas;
create trigger trg_agenda_citas_sync_prospect
after update on agenda_citas
for each row execute function agenda_citas_sync_prospect();

-- ─────────────────────────────────────────────
-- Agendar visita con horarios reales, fase 7 (2026-11-06): solicitudes de visita SIN asesor.
-- · get_visit_slots ahora dice, por cada horario, qué asesores de la propiedad están libres a esa hora
--   (nombre y foto; nada de contacto): la ficha los muestra al elegir la hora.
-- · Si ningún horario le acomoda al visitante (o la propiedad no tiene asesor con horario activo),
--   request_visit deja una SOLICITUD: una cita en estatus 'solicitada', sin asesor (advisor_id null),
--   con el día y la hora que pidió. Aparece en la Agenda de TODOS los asesores (y de administración)
--   hasta que alguien la toma con claim_visit_request: la primera persona que la toma se la queda
--   (queda 'confirmada', con su nombre) y al cliente le llega el correo de confirmación; quien llega
--   segundo recibe 'already_taken'. Mientras tanto el cliente puede cancelarla desde /visita/<token>.
-- · Una solicitud no manda recordatorios, no cuenta como visita agendada en las métricas y no ocupa
--   horario de nadie. Se crea también un contact_message (canal 'visita_solicitud') para reutilizar el
--   aviso por WhatsApp (asesores de la propiedad y oficina) y la notificación push a todo el equipo.
-- · Integridad: una cita sin asesor solo puede ser 'solicitada' o 'cancelada'.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

alter table agenda_citas alter column advisor_id drop not null;

-- Bases anteriores: si agenda_citas ya tenía una columna `status` (con 'pendiente' y sin 'no_asistio' ni
-- 'solicitada'), el "add column if not exists" de arriba no la tocó. 'pendiente' era "por atender": es
-- 'confirmada' en este modelo. También el valor por omisión de las citas capturadas a mano.
alter table agenda_citas drop constraint if exists agenda_citas_status_check;
update agenda_citas set status = 'confirmada' where status = 'pendiente';
alter table agenda_citas alter column status set default 'confirmada';
alter table agenda_citas add constraint agenda_citas_status_check
  check (status in ('confirmada', 'cancelada', 'realizada', 'no_asistio', 'solicitada'));

alter table agenda_citas drop constraint if exists agenda_citas_advisor_required;
alter table agenda_citas add constraint agenda_citas_advisor_required
  check (advisor_id is not null or status in ('solicitada', 'cancelada'));

-- Las solicitudes sin asesor las ve y las puede cancelar cualquiera con el apartado 'agenda'; para tomarlas
-- se usa claim_visit_request (la política de edición no deja que un asesor se asigne una cita ajena).
drop policy if exists "Ver citas propias o todas con agenda" on agenda_citas;
create policy "Ver citas propias o todas con agenda" on agenda_citas for select
  using (has_admin_section('agenda') and (my_advisor_id() is null or my_advisor_id() = advisor_id or (advisor_id is null and status = 'solicitada')));

drop policy if exists "Editar citas propias o todas con agenda" on agenda_citas;
create policy "Editar citas propias o todas con agenda" on agenda_citas for update
  using (has_admin_section('agenda') and (my_advisor_id() is null or my_advisor_id() = advisor_id or (advisor_id is null and status = 'solicitada')))
  with check (has_admin_section('agenda') and (my_advisor_id() is null or my_advisor_id() = advisor_id or (advisor_id is null and status in ('solicitada', 'cancelada'))));

-- ── Público: dejar una solicitud de visita sin asesor ──
-- Errores (jsonb {error}): invalid_name, invalid_email, invalid_phone, invalid_note, invalid_slot
-- (sin fecha u hora, en el pasado o a más de 90 días), property_unavailable, rate_limited, too_many_active.
create or replace function request_visit(
  p_property_id uuid,
  p_fecha date,
  p_hora time,
  p_name text,
  p_email text,
  p_phone text,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  now_mx timestamp := (now() at time zone 'America/Mexico_City');
  headers json;
  client_ip text;
  digits text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  prop properties;
  msg_id uuid;
  prospect_id uuid;
  cita agenda_citas;
  label text;
begin
  if coalesce(trim(p_name), '') = '' or length(trim(p_name)) > 120 then return jsonb_build_object('error', 'invalid_name'); end if;
  if coalesce(trim(p_email), '') !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' then return jsonb_build_object('error', 'invalid_email'); end if;
  if length(digits) < 10 or length(digits) > 15 then return jsonb_build_object('error', 'invalid_phone'); end if;
  if length(coalesce(p_note, '')) > 500 then return jsonb_build_object('error', 'invalid_note'); end if;
  if p_fecha is null or p_hora is null or (p_fecha + p_hora) < now_mx + interval '1 hour' or p_fecha > now_mx::date + 90 then
    return jsonb_build_object('error', 'invalid_slot');
  end if;

  select * into prop from properties where id = p_property_id;
  if not found or not prop.active or prop.status = 'vendida' then
    return jsonb_build_object('error', 'property_unavailable');
  end if;

  -- Mismo límite de abuso que book_visit: 5 intentos por teléfono y 10 por IP por hora.
  headers := nullif(current_setting('request.headers', true), '')::json;
  client_ip := nullif(trim(split_part(coalesce(headers ->> 'x-forwarded-for', headers ->> 'cf-connecting-ip', ''), ',', 1)), '');

  if (select count(*) from visit_booking_attempts where phone_digits = right(digits, 10) and created_at > now() - interval '1 hour') >= 5
     or (client_ip is not null and (select count(*) from visit_booking_attempts a where a.ip = client_ip and a.created_at > now() - interval '1 hour') >= 10) then
    return jsonb_build_object('error', 'rate_limited');
  end if;
  insert into visit_booking_attempts (phone_digits, ip) values (right(digits, 10), client_ip);

  if (
    select count(*) from agenda_citas c
    where c.source = 'sitio' and c.status in ('confirmada', 'solicitada') and c.fecha >= now_mx::date
      and right(regexp_replace(coalesce(c.contact_phone, ''), '\D', '', 'g'), 10) = right(digits, 10)
  ) >= 2 then
    return jsonb_build_object('error', 'too_many_active');
  end if;

  label := case when prop.code is not null then trim(prop.title) || ' (' || prop.code || ')' else trim(prop.title) end;

  insert into contact_messages (name, email, phone, message, property_id, channel, details)
  values (
    trim(p_name), trim(p_email), trim(p_phone),
    'Solicitud de visita sin asesor — ' || label || E'.\nFecha preferida: ' || to_char(p_fecha, 'DD/MM/YYYY') || ' a las ' || to_char(p_hora, 'HH24:MI')
      || case when coalesce(trim(p_note), '') <> '' then E'\nNota: ' || trim(p_note) else '' end
      || E'\nEstá en la Agenda de todos hasta que un asesor la tome.',
    p_property_id, 'visita_solicitud',
    jsonb_build_object('fecha', p_fecha, 'hora', to_char(p_hora, 'HH24:MI'), 'sin_asesor', true)
  )
  returning id into msg_id;

  prospect_id := visit_promote_prospect(p_property_id, null, trim(p_name), trim(p_phone), trim(p_email), p_fecha, p_hora, msg_id, p_note, true);

  insert into agenda_citas (
    advisor_id, property_id, titulo, fecha, hora, actividades, lugar,
    status, source, booking_token, contact_name, contact_phone, contact_email, message_id, prospecto_id
  )
  values (
    null, p_property_id, 'Visita: ' || label, p_fecha, p_hora,
    nullif(trim(coalesce(p_note, '')), ''), prop.address,
    'solicitada', 'sitio', replace(gen_random_uuid()::text, '-', ''),
    trim(p_name), trim(p_phone), trim(p_email), msg_id, prospect_id
  )
  returning * into cita;

  return jsonb_build_object(
    'ok', true,
    'token', cita.booking_token,
    'fecha', cita.fecha,
    'hora', to_char(cita.hora, 'HH24:MI'),
    'property', jsonb_build_object('id', prop.id, 'title', prop.title, 'code', prop.code, 'address', prop.address)
  );
end;
$$;

revoke all on function request_visit(uuid, date, time, text, text, text, text) from public;
grant execute on function request_visit(uuid, date, time, text, text, text, text) to anon, authenticated;

-- ── Con sesión: tomar una solicitud sin asesor ──
-- Un asesor la toma para sí mismo; administración (acceso sin asesor vinculado) la asigna a p_advisor_id.
-- Errores: not_authorized, advisor_required, invalid_advisor, not_found, already_taken (otro la tomó antes,
-- o el cliente la canceló). Al tomarla queda 'confirmada' (el trigger manda el correo de confirmación al
-- cliente) y el prospecto, si no tenía asesor, pasa a ser de quien la tomó.
create or replace function claim_visit_request(p_cita_id uuid, p_advisor_id uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  mine uuid := my_advisor_id();
  chosen uuid;
  cita agenda_citas;
  minutes int;
begin
  if not has_admin_section('agenda') then return jsonb_build_object('error', 'not_authorized'); end if;

  chosen := coalesce(mine, p_advisor_id);
  if chosen is null then return jsonb_build_object('error', 'advisor_required'); end if;
  if not exists (select 1 from advisors where id = chosen and active) then return jsonb_build_object('error', 'invalid_advisor'); end if;

  select slot_minutes into minutes from advisor_visit_settings where advisor_id = chosen;

  update agenda_citas
  set advisor_id = chosen,
      status = 'confirmada',
      duracion_min = coalesce(minutes, duracion_min),
      updated_at = now()
  where id = p_cita_id and status = 'solicitada' and advisor_id is null
  returning * into cita;

  if not found then
    if exists (select 1 from agenda_citas where id = p_cita_id) then return jsonb_build_object('error', 'already_taken'); end if;
    return jsonb_build_object('error', 'not_found');
  end if;

  update prospectos set advisor_id = chosen, updated_at = now() where id = cita.prospecto_id and advisor_id is null;

  return jsonb_build_object('ok', true, 'cita_id', cita.id, 'advisor_id', chosen);
end;
$$;

revoke all on function claim_visit_request(uuid, uuid) from public;
grant execute on function claim_visit_request(uuid, uuid) to authenticated;

-- ─────────────────────────────────────────────
-- Agendar visita con horarios reales, fase 8 (2026-11-06): enlace para TODAS las citas.
-- Hasta ahora solo las reservas del sitio tenían enlace /visita/<token>. Ahora toda cita de la Agenda lo
-- tiene —también las que captura el equipo a mano—, para que el asesor se lo mande al cliente por WhatsApp
-- (o lo copie) y el cliente confirme su asistencia, cambie el horario o cancele sin llamar.
-- · agenda_citas.booking_token se llena solo (valor por omisión) y se rellena en las citas que ya existían.
-- · get_booking también responde por esas citas: el nombre sale del cliente ligado, y trae el título y el
--   lugar de la cita (no todas tienen propiedad). Reprogramar solo se ofrece si el asesor tiene horarios en
--   línea (las del sitio siempre). Las citas capturadas a mano NO mandan correo automático.
-- · Cuando el cliente cancela o mueve su cita, el aviso por WhatsApp también le llega al asesor de ESA cita
--   (details.advisor_id del mensaje), no solo a los asesores de la propiedad: una cita capturada a mano
--   puede no tener propiedad.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

alter table agenda_citas alter column booking_token set default replace(gen_random_uuid()::text, '-', '');
update agenda_citas set booking_token = replace(gen_random_uuid()::text, '-', '') where booking_token is null;

create or replace function notify_new_contact_message() returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  advisor_phones jsonb := '[]'::jsonb;
  cita_advisor uuid;
  cita_phone text;
begin
  if new.property_id is not null then
    select coalesce(jsonb_agg(numero), '[]'::jsonb) into advisor_phones
    from (
      select coalesce(nullif(btrim(a.whatsapp), ''), nullif(btrim(a.phone), '')) as numero
      from property_advisors pa
      join advisors a on a.id = pa.advisor_id
      where pa.property_id = new.property_id
        and a.active
    ) s
    where numero is not null;
  end if;

  -- Mensajes ligados a una cita (reserva, cambio, solicitud): también va el asesor de la cita.
  if coalesce(new.details ->> 'advisor_id', '') ~ '^[0-9a-f-]{36}$' then
    cita_advisor := (new.details ->> 'advisor_id')::uuid;
    select coalesce(nullif(btrim(a.whatsapp), ''), nullif(btrim(a.phone), '')) into cita_phone
    from advisors a where a.id = cita_advisor and a.active;
    if cita_phone is not null and not advisor_phones ? cita_phone then
      advisor_phones := advisor_phones || to_jsonb(cita_phone);
    end if;
  end if;

  perform net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/mensaje-contacto-whatsapp',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'publishable_key'),
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'agenda_cron_secret')
    ),
    body := jsonb_build_object(
      'name', new.name,
      'phone', new.phone,
      'message', new.message,
      'advisorPhones', advisor_phones
    )
  );
  return new;
end;
$$;

-- ─────────────────────────────────────────────
-- Selección de propiedades en un solo enlace (2026-11-13)
-- El asesor elige varias propiedades (las que le encajan a un prospecto u otras) y
-- manda UN enlace: /seleccion/<token>, una página pública con todas, el botón de
-- WhatsApp del asesor y «Me interesa» por propiedad. La fila guarda las propiedades,
-- el mensaje y quién la mandó; además cuenta cuándo la abrió el cliente (primera y
-- última vez, y cuántas veces) para el seguimiento: la ficha del prospecto muestra
-- «Abrió la selección» y la línea de tiempo anota el momento.
--
-- Privacidad: el token (32 hex, nunca corto ni adivinable) es la llave; la tabla NO
-- se lee desde fuera (RLS: solo personal con Prospectos o Propiedades, y cada asesor
-- ve las suyas; la oficina ve todas). La página pública llama a selection_open(),
-- security definer, que devuelve solo lo que la página necesita —las propiedades en sí
-- son las mismas que ya lee el sitio público— y anota la apertura. Un enlace
-- vence a los 60 días y el asesor puede desactivarlo (revoked_at).
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

create table if not exists property_selections (
  id uuid primary key default gen_random_uuid(),
  token text not null unique default replace(gen_random_uuid()::text, '-', '')
    check (token ~ '^[0-9a-f]{32}$'),
  title text check (title is null or char_length(title) <= 120),
  note text check (note is null or char_length(note) <= 500),
  property_ids uuid[] not null check (cardinality(property_ids) between 1 and 12),
  advisor_id uuid references advisors(id) on delete set null,
  prospecto_id uuid references prospectos(id) on delete set null,
  created_by text,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '60 days',
  first_opened_at timestamptz,
  last_opened_at timestamptz,
  open_count integer not null default 0,
  revoked_at timestamptz
);

create index if not exists idx_property_selections_prospecto on property_selections(prospecto_id);
create index if not exists idx_property_selections_advisor on property_selections(advisor_id, created_at desc);

alter table property_selections enable row level security;

drop policy if exists "Ver selecciones propias o todas" on property_selections;
create policy "Ver selecciones propias o todas" on property_selections for select
  using ((has_admin_section('prospectos') or has_admin_section('propiedades')) and (my_advisor_id() is null or my_advisor_id() = advisor_id));

drop policy if exists "Crear selecciones propias o todas" on property_selections;
create policy "Crear selecciones propias o todas" on property_selections for insert
  with check ((has_admin_section('prospectos') or has_admin_section('propiedades')) and (my_advisor_id() is null or my_advisor_id() = advisor_id));

-- Editar solo sirve para desactivar el enlace (revoked_at): las aperturas las anota selection_open().
drop policy if exists "Editar selecciones propias o todas" on property_selections;
create policy "Editar selecciones propias o todas" on property_selections for update
  using ((has_admin_section('prospectos') or has_admin_section('propiedades')) and (my_advisor_id() is null or my_advisor_id() = advisor_id))
  with check ((has_admin_section('prospectos') or has_admin_section('propiedades')) and (my_advisor_id() is null or my_advisor_id() = advisor_id));

drop policy if exists "Borrar selecciones propias o todas" on property_selections;
create policy "Borrar selecciones propias o todas" on property_selections for delete
  using ((has_admin_section('prospectos') or has_admin_section('propiedades')) and (my_advisor_id() is null or my_advisor_id() = advisor_id));

-- Lo que consulta la página pública /seleccion/<token>. Token que no existe = null (la página
-- muestra «enlace no válido»). `status`: ok | expired | revoked; en los dos últimos no se anota
-- apertura y no hace falta mostrar propiedades, pero sí el asesor para que el cliente le escriba.
-- p_track = false para que el asesor vea la página como el cliente sin contar como apertura.
create or replace function selection_open(p_token text, p_track boolean default true)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  s property_selections%rowtype;
  st text;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{32}$' then
    return null;
  end if;

  select * into s from property_selections where token = p_token;
  if not found then
    return null;
  end if;

  st := case
    when s.revoked_at is not null then 'revoked'
    when s.expires_at < now() then 'expired'
    else 'ok'
  end;

  if st = 'ok' and coalesce(p_track, true) then
    update property_selections
    set open_count = open_count + 1,
        first_opened_at = coalesce(first_opened_at, now()),
        last_opened_at = now()
    where id = s.id;
  end if;

  return jsonb_build_object(
    'status', st,
    'title', s.title,
    'note', s.note,
    'advisor_id', s.advisor_id,
    'property_ids', case when st = 'ok' then to_jsonb(s.property_ids) else '[]'::jsonb end,
    'created_at', s.created_at,
    'expires_at', s.expires_at
  );
end;
$$;

revoke all on function selection_open(text, boolean) from public;
grant execute on function selection_open(text, boolean) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Plano en la ficha (2026-11)
-- ---------------------------------------------------------------------------
-- Imagen del plano de la propiedad que se muestra en la ficha pública. Se
-- publica desde Construcción («Publicar en la ficha») o se sube desde el
-- formulario de la propiedad. Vive en el bucket público `property-images`
-- (mismas políticas de subida que las fotos). Re-ejecutable.
alter table properties add column if not exists floor_plan_url text;

-- ─────────────────────────────────────────────
-- Listado y ficha: próximas visitas, reacciones en la selección e interés en línea (2026-11-17)
--
-- Tres piezas independientes (cada una se puede ignorar sin romper las demás):
--
-- 1. «Visítala mañana» en las tarjetas del listado: next_visit_slots() devuelve, de un golpe
--    para varias propiedades, el primer horario libre de cada una (reusa get_visit_slots).
--
-- 2. «Me gusta / no me gusta» y comentario por propiedad en la selección que manda el asesor
--    (/seleccion/<token>): property_selections.reactions (jsonb) + selection_react(). El
--    cliente solo puede reaccionar a las propiedades de SU selección, mientras el enlace
--    esté vigente. selection_open() ahora también devuelve las reacciones.
--
-- 3. Interés en línea en el informe del vendedor: property_events cuenta cuántas personas
--    guardaron la propiedad en favoritos y cuántas veces se compartió (las vistas ya las
--    cuenta property_views); _visit_report_payload() suma el resumen en `interest`. Solo se
--    publican cifras agregadas; las filas crudas (quién y cuándo) no las lee nadie con anon
--    ni authenticated, igual que property_views.
--
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor; necesita que antes
--  estén "Agendar visita con horarios reales", "Selección de propiedades en un solo enlace"
--  y "property_views")
-- ─────────────────────────────────────────────

-- ── 1. Próximo horario libre de varias propiedades ──
-- Como mucho 48 propiedades por llamada y 14 días de horizonte. Una propiedad sin horarios
-- (sin asesor con reserva activa, vendida, inactiva…) simplemente no sale en el resultado.
create or replace function next_visit_slots(p_property_ids uuid[], p_days int default 7)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  pid uuid;
  first_slot jsonb;
  result jsonb := '[]'::jsonb;
begin
  if p_property_ids is null then
    return result;
  end if;
  foreach pid in array p_property_ids[1:48] loop
    continue when pid is null;
    first_slot := (get_visit_slots(pid, null, least(greatest(coalesce(p_days, 7), 1), 14)) -> 'slots') -> 0;
    if first_slot is not null then
      result := result || jsonb_build_array(jsonb_build_object('property_id', pid, 'fecha', first_slot ->> 'fecha', 'hora', first_slot ->> 'hora'));
    end if;
  end loop;
  return result;
end;
$$;

revoke all on function next_visit_slots(uuid[], int) from public;
grant execute on function next_visit_slots(uuid[], int) to anon, authenticated;

-- ── 2. Reacciones del cliente en una selección ──
-- reactions = { "<property_id>": { "r": "like" | "dislike" | null, "c": "comentario" | null, "at": "…" } }
alter table property_selections add column if not exists reactions jsonb not null default '{}'::jsonb;

-- Errores (jsonb {error}): unavailable (enlace inexistente, vencido o desactivado),
-- invalid_property, invalid_reaction, invalid_comment. Sin reacción ni comentario = borra la entrada.
create or replace function selection_react(p_token text, p_property_id uuid, p_reaction text, p_comment text default null)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  s property_selections%rowtype;
  cleaned text := nullif(btrim(coalesce(p_comment, '')), '');
  next_reactions jsonb;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{32}$' then
    return jsonb_build_object('error', 'unavailable');
  end if;
  select * into s from property_selections where token = p_token;
  if not found or s.revoked_at is not null or s.expires_at < now() then
    return jsonb_build_object('error', 'unavailable');
  end if;
  if p_property_id is null or not (p_property_id = any (s.property_ids)) then
    return jsonb_build_object('error', 'invalid_property');
  end if;
  if p_reaction is not null and p_reaction not in ('like', 'dislike') then
    return jsonb_build_object('error', 'invalid_reaction');
  end if;
  if cleaned is not null and char_length(cleaned) > 300 then
    return jsonb_build_object('error', 'invalid_comment');
  end if;

  if p_reaction is null and cleaned is null then
    next_reactions := s.reactions - p_property_id::text;
  else
    next_reactions := jsonb_set(
      s.reactions,
      array[p_property_id::text],
      jsonb_build_object('r', p_reaction, 'c', cleaned, 'at', now())
    );
  end if;
  update property_selections set reactions = next_reactions where id = s.id;
  return jsonb_build_object('ok', true, 'reactions', next_reactions);
end;
$$;

revoke all on function selection_react(text, uuid, text, text) from public;
grant execute on function selection_react(text, uuid, text, text) to anon, authenticated;

-- Misma función de siempre, ahora con las reacciones.
create or replace function selection_open(p_token text, p_track boolean default true)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  s property_selections%rowtype;
  st text;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{32}$' then
    return null;
  end if;

  select * into s from property_selections where token = p_token;
  if not found then
    return null;
  end if;

  st := case
    when s.revoked_at is not null then 'revoked'
    when s.expires_at < now() then 'expired'
    else 'ok'
  end;

  if st = 'ok' and coalesce(p_track, true) then
    update property_selections
    set open_count = open_count + 1,
        first_opened_at = coalesce(first_opened_at, now()),
        last_opened_at = now()
    where id = s.id;
  end if;

  return jsonb_build_object(
    'status', st,
    'title', s.title,
    'note', s.note,
    'advisor_id', s.advisor_id,
    'property_ids', case when st = 'ok' then to_jsonb(s.property_ids) else '[]'::jsonb end,
    'created_at', s.created_at,
    'expires_at', s.expires_at,
    'reactions', case when st = 'ok' then s.reactions else '{}'::jsonb end
  );
end;
$$;

revoke all on function selection_open(text, boolean) from public;
grant execute on function selection_open(text, boolean) to anon, authenticated;

-- ── 3. Interés en línea: favoritos y veces compartida ──
create table if not exists property_events (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references properties(id) on delete cascade,
  visitor_id uuid not null,
  kind text not null check (kind in ('favorite', 'share')),
  event_on date not null default current_date,
  created_at timestamptz not null default now(),
  unique (property_id, visitor_id, kind, event_on)
);

create index if not exists idx_property_events_property on property_events(property_id, kind);

-- Sin políticas: nadie con anon/authenticated lee ni escribe la tabla directo.
alter table property_events enable row level security;

-- Una vez por visitante, evento y día (recargar o volver a tocar no infla la cifra). Una propiedad
-- que no existe o no está publicada se ignora sin error.
create or replace function track_property_event(p_property_id uuid, p_visitor_id uuid, p_kind text)
returns void
language plpgsql
volatile
security definer
set search_path = public
as $$
begin
  if p_kind is null or p_kind not in ('favorite', 'share') or p_visitor_id is null then
    return;
  end if;
  if not exists (select 1 from properties where id = p_property_id and active) then
    return;
  end if;
  insert into property_events (property_id, visitor_id, kind)
  values (p_property_id, p_visitor_id, p_kind)
  on conflict (property_id, visitor_id, kind, event_on) do nothing;
end;
$$;

revoke all on function track_property_event(uuid, uuid, text) from public;
grant execute on function track_property_event(uuid, uuid, text) to anon, authenticated;

-- El informe del vendedor, ahora con `interest`: vistas de la ficha (una por persona y día),
-- personas distintas, personas distintas en los últimos 7 días, personas que la guardaron en
-- favoritos y veces que se compartió. Mismos campos de siempre; solo se agrega ese objeto.
create or replace function _visit_report_payload(p_property_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'property', jsonb_build_object(
      'title', p.title,
      'code', p.code,
      'zone', p.zone,
      'status', p.status,
      'created_at', p.created_at,
      'main_image', p.main_image
    ),
    'sold_on', case when p.status = 'vendida' then (select v.fecha_venta from ventas v where v.property_id = p.id) end,
    'visits', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'visited_at', pv.visited_at,
          'interest', pv.interest,
          'reasons', to_jsonb(pv.reasons),
          'comments', nullif(btrim(pv.comments), '')
        )
        order by pv.visited_at desc
      )
      from property_visits pv
      where pv.property_id = p.id
    ), '[]'::jsonb),
    'interest', jsonb_build_object(
      'views', (select count(*) from property_views pv2 where pv2.property_id = p.id),
      'unique_visitors', (select count(distinct pv2.visitor_id) from property_views pv2 where pv2.property_id = p.id),
      'views_7d', (select count(distinct pv2.visitor_id) from property_views pv2 where pv2.property_id = p.id and pv2.viewed_on > current_date - 7),
      'favorites', (select count(distinct pe.visitor_id) from property_events pe where pe.property_id = p.id and pe.kind = 'favorite'),
      'shares', (select count(*) from property_events pe where pe.property_id = p.id and pe.kind = 'share')
    )
  )
  from properties p
  where p.id = p_property_id;
$$;

-- ─────────────────────────────────────────────
-- Avisos por correo al cliente del portal (2026-11-17)
--
-- Dos avisos automáticos para el cliente que tiene portal (/documentos/<token>):
--  · «Tu trámite avanzó»: cuando el asesor cambia la etapa del trámite, un trigger llama a la Edge
--    Function portal-avisos (pg_net), que le manda el correo.
--  · Recordatorios de documentos pendientes: pg_cron llama a esa misma función una vez al día
--    (10:30 hora de México); manda a lo más 3 recordatorios, uno cada 7 días como máximo, y solo si
--    todavía le falta algo por subir o corregir.
--
-- Son OPT-IN por cliente: el asesor los activa con «Avisar por correo» en el trámite del cliente
-- (client_tramites.notify_client, apagado por omisión), y solo se manda a quien tiene correo y un
-- enlace de portal vigente. Cada aviso se «reclama» en la base antes de enviarse (las funciones
-- portal_claim_*), así que dos corridas o un reintento nunca lo duplican.
--
-- Despliegue (en este orden):
--   1. Correr este bloque (re-ejecutable).
--   2. Desplegar la función:  supabase functions deploy portal-avisos --no-verify-jwt
--      (valida con su propio x-cron-secret, igual que visita-correo). Usa los secretos que ya existen:
--      CRON_SECRET, RESEND_API_KEY y, si los tienes, RESEND_FROM y SITE_URL.
--   3. Necesita los secretos de Vault que ya usan las demás funciones: project_url, publishable_key y
--      agenda_cron_secret.
-- (bloque re-ejecutable: cron.schedule con un nombre que ya existe actualiza ese job; necesita antes
--  el bloque «Portal del cliente: más documentos, lista de pendientes y estatus del trámite»)
-- ─────────────────────────────────────────────

alter table client_tramites add column if not exists notify_client boolean not null default false;
alter table client_tramites add column if not exists last_reminder_at timestamptz;
alter table client_tramites add column if not exists reminder_count integer not null default 0;
alter table client_tramites add column if not exists last_notified_stage text;

-- Los recordatorios empiezan de cero al activar los avisos, y al cambiar de etapa se espera una semana
-- (el cliente acaba de recibir el aviso de la etapa nueva).
create or replace function client_tramite_reset_reminders()
returns trigger
language plpgsql
as $$
begin
  if new.notify_client and not old.notify_client then
    new.reminder_count := 0;
    new.last_reminder_at := null;
  elsif new.stage is distinct from old.stage then
    new.reminder_count := 0;
    new.last_reminder_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists trg_client_tramite_reset_reminders on client_tramites;
create trigger trg_client_tramite_reset_reminders
before update on client_tramites
for each row execute function client_tramite_reset_reminders();

-- Cambio de etapa con avisos activados → portal-avisos (si no se puede encolar, el cambio de etapa se
-- guarda igual: solo se pierde el aviso).
create or replace function notify_client_stage()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not new.notify_client or new.stage is not distinct from old.stage then
    return new;
  end if;
  begin
    perform net.http_post(
      url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/portal-avisos',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'publishable_key'),
        'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'agenda_cron_secret')
      ),
      body := jsonb_build_object('kind', 'etapa', 'client_id', new.client_id)
    );
  exception when others then
    raise warning 'notify_client_stage: no se pudo encolar el aviso del cliente %: %', new.client_id, sqlerrm;
  end;
  return new;
end;
$$;

drop trigger if exists trg_client_tramite_notify on client_tramites;
create trigger trg_client_tramite_notify
after update of stage on client_tramites
for each row execute function notify_client_stage();

-- «Reclamos»: solo los usa la Edge Function (service_role); nadie más puede llamarlos.
-- Aviso de etapa: true si esta llamada lo reclamó (esa etapa aún no se había avisado).
create or replace function portal_claim_stage_notice(p_client_id uuid, p_stage text)
returns boolean
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  changed integer;
begin
  update client_tramites
  set last_notified_stage = p_stage
  where client_id = p_client_id and notify_client and stage = p_stage and last_notified_stage is distinct from p_stage;
  get diagnostics changed = row_count;
  return changed > 0;
end;
$$;

-- Recordatorio: { claimed, prev_at, prev_count }. No se reclama con avisos apagados, con el máximo ya
-- mandado ni antes de que pasen p_min_days desde el último. prev_* sirven para liberarlo si falla el envío.
create or replace function portal_claim_reminder(p_client_id uuid, p_min_days integer default 7, p_max integer default 3)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  prev record;
begin
  select last_reminder_at, reminder_count into prev
  from client_tramites
  where client_id = p_client_id and notify_client
  for update;
  if not found
     or prev.reminder_count >= p_max
     or (prev.last_reminder_at is not null and prev.last_reminder_at > now() - make_interval(days => p_min_days)) then
    return jsonb_build_object('claimed', false);
  end if;
  update client_tramites set last_reminder_at = now(), reminder_count = reminder_count + 1 where client_id = p_client_id;
  return jsonb_build_object('claimed', true, 'prev_at', prev.last_reminder_at, 'prev_count', prev.reminder_count);
end;
$$;

create or replace function portal_release_reminder(p_client_id uuid, p_prev_at timestamptz, p_prev_count integer)
returns void
language sql
volatile
security definer
set search_path = public
as $$
  update client_tramites set last_reminder_at = p_prev_at, reminder_count = coalesce(p_prev_count, 0) where client_id = p_client_id;
$$;

revoke all on function portal_claim_stage_notice(uuid, text) from public, anon, authenticated;
revoke all on function portal_claim_reminder(uuid, integer, integer) from public, anon, authenticated;
revoke all on function portal_release_reminder(uuid, timestamptz, integer) from public, anon, authenticated;
grant execute on function portal_claim_stage_notice(uuid, text) to service_role;
grant execute on function portal_claim_reminder(uuid, integer, integer) to service_role;
grant execute on function portal_release_reminder(uuid, timestamptz, integer) to service_role;

-- Recordatorios: una vez al día a las 10:30 hora de México (16:30 UTC; México ya no cambia de horario).
select cron.schedule(
  'portal-recordatorios',
  '30 16 * * *',
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/portal-avisos',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'publishable_key'),
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'agenda_cron_secret')
    ),
    body := jsonb_build_object('kind', 'recordatorios')
  );
  $$
);

-- ─────────────────────────────────────────────
-- Encuesta tras la visita y vendidas recientes con sus días (2026-11-17)
--
-- 1. «Vendidas recientemente» del inicio: public_sales_stats() ahora devuelve también `recent_sold`
--    ([{ property_id, days }]) para mostrar «Vendida en N días». Mismas reglas que el promedio: una venta
--    registrada el mismo día del alta (o antes) lleva days = null, nunca «0 días».
--
-- 2. Encuesta tras la visita: cuando el asesor marca «Realizada» una visita reservada desde el sitio (con
--    correo), el trigger de correo manda «¿Cómo te fue?» (visita-correo, kind 'encuesta') con el enlace
--    /opinion/<booking_token>. El cliente califica de 1 a 5 y puede dejar un comentario (máx. 500); una sola
--    respuesta por visita. get_visit_survey() y submit_visit_feedback() son públicas y se guían por el
--    mismo token de la visita; las respuestas (visit_feedback) solo las leen el asesor de esa visita y la
--    oficina (RLS). El correo se «reclama» (visit_claim_survey, solo service_role): marcar «Realizada» más de
--    una vez no lo manda otra vez.
--
-- Despliegue: correr este bloque (re-ejecutable) y volver a desplegar la función visita-correo
--   (supabase functions deploy visita-correo --no-verify-jwt). Sin eso, todo sigue como antes.
-- (bloque re-ejecutable: necesita antes "Agendar visita con horarios reales")
-- ─────────────────────────────────────────────

-- ── 1. Vendidas recientes con sus días ──
create or replace function public_sales_stats() returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'total', count(*),
    'last_12_months', count(*) filter (where v.fecha_venta >= current_date - 365),
    'avg_days_to_sell', round(avg(v.fecha_venta - p.created_at::date) filter (where v.fecha_venta - p.created_at::date > 0)),
    'recent_sold', coalesce((
      select jsonb_agg(jsonb_build_object('property_id', r.property_id, 'days', case when r.days > 0 then r.days end) order by r.fecha_venta desc)
      from (
        select v3.property_id, v3.fecha_venta, (v3.fecha_venta - p3.created_at::date) as days
        from ventas v3
        join properties p3 on p3.id = v3.property_id
        where p3.active
        order by v3.fecha_venta desc
        limit 6
      ) r
    ), '[]'::jsonb),
    'recent_property_ids', coalesce((
      select jsonb_agg(r.property_id)
      from (
        select v2.property_id
        from ventas v2
        join properties p2 on p2.id = v2.property_id
        where p2.active
        order by v2.fecha_venta desc
        limit 6
      ) r
    ), '[]'::jsonb)
  )
  from ventas v
  join properties p on p.id = v.property_id;
$$;

revoke all on function public_sales_stats() from public;
grant execute on function public_sales_stats() to anon, authenticated;

-- ── 2. Encuesta tras la visita ──
alter table agenda_citas add column if not exists survey_sent_at timestamptz;

create table if not exists visit_feedback (
  id uuid primary key default gen_random_uuid(),
  cita_id uuid not null unique references agenda_citas(id) on delete cascade,
  property_id uuid references properties(id) on delete set null,
  advisor_id uuid references advisors(id) on delete set null,
  rating smallint not null check (rating between 1 and 5),
  comment text check (comment is null or char_length(comment) <= 500),
  created_at timestamptz not null default now()
);

create index if not exists idx_visit_feedback_advisor on visit_feedback(advisor_id, created_at desc);

alter table visit_feedback enable row level security;

-- Solo lectura para el personal (el asesor de la visita, o la oficina). Nadie escribe directo: se hace por submit_visit_feedback().
drop policy if exists "Ver opiniones de visitas propias o todas con agenda" on visit_feedback;
create policy "Ver opiniones de visitas propias o todas con agenda" on visit_feedback for select
  using (has_admin_section('agenda') and (my_advisor_id() is null or my_advisor_id() = advisor_id));

-- Lo que consulta /opinion/<token>. status: invalido | ok | respondida | no_disponible (la visita aún no es «realizada»).
create or replace function get_visit_survey(p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  c agenda_citas;
  prop properties;
  answered boolean;
begin
  select * into c from agenda_citas where booking_token = p_token and p_token ~ '^[0-9a-f]{32}$';
  if not found then
    return jsonb_build_object('status', 'invalido');
  end if;
  select * into prop from properties where id = c.property_id;
  select exists (select 1 from visit_feedback where cita_id = c.id) into answered;
  return jsonb_build_object(
    'status', case when answered then 'respondida' when c.status = 'realizada' then 'ok' else 'no_disponible' end,
    'fecha', c.fecha,
    'property', case when prop.id is null then null else jsonb_build_object('title', prop.title, 'code', prop.code) end
  );
end;
$$;

-- Errores (jsonb {error}): invalid (token), not_ready, invalid_rating, invalid_comment, already_answered.
create or replace function submit_visit_feedback(p_token text, p_rating integer, p_comment text default null)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  c agenda_citas;
  cleaned text := nullif(btrim(coalesce(p_comment, '')), '');
  inserted integer;
begin
  select * into c from agenda_citas where booking_token = p_token and p_token ~ '^[0-9a-f]{32}$';
  if not found then return jsonb_build_object('error', 'invalid'); end if;
  if c.status <> 'realizada' then return jsonb_build_object('error', 'not_ready'); end if;
  if p_rating is null or p_rating < 1 or p_rating > 5 then return jsonb_build_object('error', 'invalid_rating'); end if;
  if cleaned is not null and char_length(cleaned) > 500 then return jsonb_build_object('error', 'invalid_comment'); end if;

  insert into visit_feedback (cita_id, property_id, advisor_id, rating, comment)
  values (c.id, c.property_id, c.advisor_id, p_rating, cleaned)
  on conflict (cita_id) do nothing;
  get diagnostics inserted = row_count;
  if inserted = 0 then return jsonb_build_object('error', 'already_answered'); end if;
  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function get_visit_survey(text) from public;
revoke all on function submit_visit_feedback(text, integer, text) from public;
grant execute on function get_visit_survey(text) to anon, authenticated;
grant execute on function submit_visit_feedback(text, integer, text) to anon, authenticated;

-- «Reclamo» del correo de la encuesta: true solo la primera vez (solo la usa la Edge Function, con service_role).
create or replace function visit_claim_survey(p_cita_id uuid)
returns boolean
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  changed integer;
begin
  update agenda_citas set survey_sent_at = now() where id = p_cita_id and status = 'realizada' and survey_sent_at is null;
  get diagnostics changed = row_count;
  return changed > 0;
end;
$$;

revoke all on function visit_claim_survey(uuid) from public, anon, authenticated;
grant execute on function visit_claim_survey(uuid) to service_role;

-- El trigger de correo de visitas, ahora también con la encuesta al marcar «Realizada».
create or replace function notify_visit_email()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  kind text;
begin
  -- Solo reservas del sitio con correo. Las citas que crea el equipo a mano no mandan correo.
  if new.source is distinct from 'sitio' or coalesce(trim(new.contact_email), '') = '' then
    return new;
  end if;

  if tg_op = 'INSERT' then
    kind := case when new.status = 'solicitada' then 'solicitud' else 'confirmacion' end;
  elsif old.status is distinct from 'realizada' and new.status = 'realizada' then
    kind := 'encuesta'; -- el asesor marcó la visita como realizada: se le pide su opinión
  elsif old.status in ('confirmada', 'solicitada') and new.status = 'cancelada' then
    kind := 'cancelacion';
  elsif old.status in ('cancelada', 'solicitada') and new.status = 'confirmada' then
    kind := 'confirmacion'; -- el asesor reactivó una visita cancelada o tomó una solicitud sin asesor
  elsif new.status = 'confirmada' and (new.fecha is distinct from old.fecha or new.hora is distinct from old.hora) then
    kind := 'reprogramada';
  else
    return new;
  end if;

  begin
    perform net.http_post(
      url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/visita-correo',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'publishable_key'),
        'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'agenda_cron_secret')
      ),
      body := jsonb_build_object('cita_id', new.id, 'kind', kind)
    );
  exception when others then
    raise warning 'notify_visit_email: no se pudo encolar el correo (%) de la cita %: %', kind, new.id, sqlerrm;
  end;

  return new;
end;
$$;

-- ─────────────────────────────────────────────
-- Ofertas y apartados por propiedad, y calendario suscribible de la Agenda (2026-11-17)
--
-- 1. property_offers: ofertas del cliente y contraofertas del propietario por propiedad (quién, cuánto, nota y
--    estado). Solo la ve y la maneja quien tiene el apartado Propiedades o Naves (mismo permiso que la propiedad).
-- 2. property_holds: apartados (monto, fecha límite, estado). A lo mucho UNO vigente por propiedad (índice
--    único parcial). El aviso de «por vencer» y «vencido» se calcula con la fecha: nada cambia solo en la base.
-- 3. agenda_feed_tokens + create_agenda_feed_token() + get_agenda_feed(): una URL secreta por persona del equipo
--    para suscribir la Agenda en Google/Apple/Outlook (SOLO lectura, un sentido: el calendario externo no
--    escribe en el sitio). El token es un secreto: quien tenga la URL ve las citas de esa persona; se puede
--    regenerar para invalidar la anterior. No expone teléfonos ni correos de clientes.

create table if not exists property_offers (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references properties(id) on delete cascade,
  party text not null check (party in ('cliente', 'propietario')),
  buyer_name text not null check (char_length(btrim(buyer_name)) between 1 and 120),
  amount numeric not null check (amount > 0),
  note text check (note is null or char_length(note) <= 300),
  status text not null default 'abierta' check (status in ('abierta', 'aceptada', 'rechazada', 'retirada')),
  created_by text default auth.email(),
  created_at timestamptz not null default now()
);

create index if not exists idx_property_offers_property on property_offers(property_id, created_at desc);

alter table property_offers enable row level security;

drop policy if exists "Rol con apartado propiedades o naves maneja property_offers" on property_offers;
create policy "Rol con apartado propiedades o naves maneja property_offers" on property_offers for all
  using (has_admin_section('propiedades') or has_admin_section('naves_industriales'))
  with check (has_admin_section('propiedades') or has_admin_section('naves_industriales'));

create table if not exists property_holds (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references properties(id) on delete cascade,
  advisor_id uuid references advisors(id) on delete set null default my_advisor_id(),
  buyer_name text not null check (char_length(btrim(buyer_name)) between 1 and 120),
  buyer_phone text check (buyer_phone is null or char_length(buyer_phone) <= 30),
  amount numeric not null check (amount >= 0),
  due_date date not null,
  note text check (note is null or char_length(note) <= 300),
  status text not null default 'vigente' check (status in ('vigente', 'concretado', 'cancelado')),
  created_by text default auth.email(),
  created_at timestamptz not null default now()
);

create index if not exists idx_property_holds_property on property_holds(property_id, created_at desc);
create index if not exists idx_property_holds_due on property_holds(due_date) where status = 'vigente';
-- Una propiedad no se aparta dos veces a la vez.
create unique index if not exists uniq_property_holds_vigente on property_holds(property_id) where status = 'vigente';

alter table property_holds enable row level security;

drop policy if exists "Rol con apartado propiedades o naves maneja property_holds" on property_holds;
create policy "Rol con apartado propiedades o naves maneja property_holds" on property_holds for all
  using (has_admin_section('propiedades') or has_admin_section('naves_industriales'))
  with check (has_admin_section('propiedades') or has_admin_section('naves_industriales'));

create table if not exists agenda_feed_tokens (
  email text primary key,
  advisor_id uuid references advisors(id) on delete cascade,
  token text not null unique check (token ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now()
);

alter table agenda_feed_tokens enable row level security;

-- Cada quien ve (y solo ve) su propio registro; nadie escribe directo: se hace por create_agenda_feed_token().
drop policy if exists "Ver mi propio token de calendario" on agenda_feed_tokens;
create policy "Ver mi propio token de calendario" on agenda_feed_tokens for select
  using (email = auth.email());

-- Crea o REGENERA el token de quien llama (la URL anterior deja de servir). Requiere el apartado Agenda.
create or replace function create_agenda_feed_token()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  new_token text := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
begin
  if auth.email() is null or not has_admin_section('agenda') then
    raise exception 'No tienes acceso a la Agenda' using errcode = '42501';
  end if;
  insert into agenda_feed_tokens (email, advisor_id, token)
  values (auth.email(), my_advisor_id(), new_token)
  on conflict (email) do update set token = excluded.token, advisor_id = excluded.advisor_id, created_at = now();
  return new_token;
end;
$$;

revoke all on function create_agenda_feed_token() from public, anon;
grant execute on function create_agenda_feed_token() to authenticated;

-- Lo que lee /api/agenda-ics con el token: las citas confirmadas de esa persona (o todas, si es de oficina) de la
-- última semana en adelante. Sin teléfonos ni correos del cliente. Token inválido → arreglo vacío (no revela nada).
create or replace function get_agenda_feed(p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  t agenda_feed_tokens;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{64}$' then
    return '[]'::jsonb;
  end if;
  select * into t from agenda_feed_tokens where token = p_token;
  if not found then
    return '[]'::jsonb;
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', c.id, 'titulo', c.titulo, 'fecha', c.fecha, 'hora', c.hora,
      'duracion_min', c.duracion_min, 'lugar', c.lugar, 'actividades', c.actividades
    ) order by c.fecha, c.hora)
    from (
      select * from agenda_citas
      where status = 'confirmada'
        and fecha >= current_date - 7
        and (t.advisor_id is null or advisor_id = t.advisor_id)
      order by fecha, hora
      limit 1000
    ) c
  ), '[]'::jsonb);
end;
$$;

revoke all on function get_agenda_feed(text) from public;
grant execute on function get_agenda_feed(text) to anon, authenticated;

-- ─────────────────────────────────────────────
-- Contratos de intermediación, comisiones por asesor y fusión de prospectos (2026-11-17)
--
-- 1. property_contracts: tipo (exclusiva o abierta) y fecha de vencimiento del contrato con el propietario, para
--    avisar antes de que venza. Va en una tabla APARTE de properties a propósito: properties se lee en público
--    (cualquiera puede consultarla), y esto es interno. Solo el personal con el apartado Propiedades o Naves.
-- 2. commissions: comisión de cada asesor por propiedad y concepto (captación o venta), con su estado
--    (pendiente o pagada) y la fecha de pago. Confidencial como las liquidaciones: la manejan solo los dos
--    socios; cada asesor puede LEER las suyas (no las de otros).
-- 3. merge_prospects(): fusiona dos prospectos duplicados en uno, sin perder su historia (etapas, contactos,
--    citas, selecciones y notas internas pasan al que se conserva).
-- 4. team_leaderboard(): lo que lleva cada asesor ACTIVO en el mes (contactos, visitas, prospectos captados, ventas) y
--    cuántas de sus metas ha cumplido, para la tabla de posiciones. Solo CONTEOS (nada de nombres de clientes ni
--    montos); las metas no se revelan, solo cuántas van cumplidas. Cualquier persona del equipo con Prospectos o Agenda.

create table if not exists property_contracts (
  property_id uuid primary key references properties(id) on delete cascade,
  kind text not null check (kind in ('exclusiva', 'abierta')),
  expires_on date not null,
  note text check (note is null or char_length(note) <= 300),
  updated_by text default auth.email(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_property_contracts_expires on property_contracts(expires_on);

alter table property_contracts enable row level security;

drop policy if exists "Rol con apartado propiedades o naves maneja property_contracts" on property_contracts;
create policy "Rol con apartado propiedades o naves maneja property_contracts" on property_contracts for all
  using (has_admin_section('propiedades') or has_admin_section('naves_industriales'))
  with check (has_admin_section('propiedades') or has_admin_section('naves_industriales'));

create table if not exists commissions (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references properties(id) on delete cascade,
  advisor_id uuid not null references advisors(id) on delete cascade,
  concept text not null check (concept in ('captacion', 'venta')),
  amount numeric not null check (amount >= 0),
  status text not null default 'pendiente' check (status in ('pendiente', 'pagada')),
  paid_on date,
  note text check (note is null or char_length(note) <= 300),
  updated_by text default auth.email(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (property_id, concept),
  -- Una comisión pagada lleva su fecha de pago; una pendiente no.
  constraint commissions_paid_has_date check ((status = 'pagada') = (paid_on is not null))
);

create index if not exists idx_commissions_advisor on commissions(advisor_id, status);

alter table commissions enable row level security;

drop policy if exists "Solo socios manejan commissions" on commissions;
create policy "Solo socios manejan commissions" on commissions for all
  using (auth.email() in ('inmobiliaria@aclpropiedades.com', 'mh@aclpropiedades.com'))
  with check (auth.email() in ('inmobiliaria@aclpropiedades.com', 'mh@aclpropiedades.com'));

drop policy if exists "Cada asesor lee sus commissions" on commissions;
create policy "Cada asesor lee sus commissions" on commissions for select
  using (advisor_id = my_advisor_id());

-- Fusiona p_remove dentro de p_keep (el que se conserva) y borra p_remove. Quien llama debe tener el apartado
-- Prospectos y, si es un asesor (no la oficina), ser dueño de los dos. Lo que el prospecto conservado ya tiene se
-- respeta; los huecos (teléfono, correo, qué busca, propiedad, visita, asesor) se llenan con los del otro; las
-- notas se juntan; la etapa es la más avanzada (perdido es la más baja); el seguimiento, el más próximo.
create or replace function merge_prospects(p_keep uuid, p_remove uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  k prospectos;
  r prospectos;
  me uuid := my_advisor_id();
  ranks text[] := array['perdido', 'nuevo', 'contactado', 'interesado', 'negociacion', 'cerrado'];
  new_stage text;
  merged_notes text;
begin
  if auth.email() is null or not has_admin_section('prospectos') then
    raise exception 'No tienes acceso a Prospectos' using errcode = '42501';
  end if;
  if p_keep is null or p_remove is null or p_keep = p_remove then
    return jsonb_build_object('error', 'invalid');
  end if;

  select * into k from prospectos where id = p_keep for update;
  if not found then return jsonb_build_object('error', 'not_found'); end if;
  select * into r from prospectos where id = p_remove for update;
  if not found then return jsonb_build_object('error', 'not_found'); end if;

  if me is not null and (k.advisor_id is distinct from me or r.advisor_id is distinct from me) then
    return jsonb_build_object('error', 'forbidden');
  end if;

  new_stage := case when array_position(ranks, r.stage) > array_position(ranks, k.stage) then r.stage else k.stage end;
  merged_notes := nullif(concat_ws(E'\n\n',
    nullif(btrim(coalesce(k.notes, '')), ''),
    case when nullif(btrim(coalesce(r.notes, '')), '') is not null then 'Fusionado con «' || r.name || '»: ' || btrim(r.notes) end
  ), '');

  -- visit_id es único: se libera en el que se borra antes de pasárselo al que se conserva.
  if r.visit_id is not null then
    update prospectos set visit_id = null where id = r.id;
  end if;

  update prospectos set
    phone = coalesce(nullif(btrim(coalesce(k.phone, '')), ''), r.phone),
    email = coalesce(nullif(btrim(coalesce(k.email, '')), ''), r.email),
    looking_for = coalesce(nullif(btrim(coalesce(k.looking_for, '')), ''), r.looking_for),
    property_id = coalesce(k.property_id, r.property_id),
    visit_id = coalesce(k.visit_id, r.visit_id),
    advisor_id = coalesce(k.advisor_id, r.advisor_id),
    notes = merged_notes,
    stage = new_stage,
    lost_reason = case when new_stage = 'perdido' then coalesce(k.lost_reason, r.lost_reason) else null end,
    last_contact_at = greatest(k.last_contact_at, r.last_contact_at),
    next_followup_at = least(k.next_followup_at, r.next_followup_at),
    created_at = least(k.created_at, r.created_at),
    updated_at = now()
  where id = k.id;

  update prospecto_etapas set prospecto_id = k.id where prospecto_id = r.id;
  update prospecto_contactos set prospecto_id = k.id where prospecto_id = r.id;
  update agenda_citas set prospecto_id = k.id where prospecto_id = r.id;
  update property_selections set prospecto_id = k.id where prospecto_id = r.id;
  update internal_notes set entity_id = k.id where entity_type = 'prospect' and entity_id = r.id;

  delete from prospectos where id = r.id;
  return jsonb_build_object('ok', true, 'kept', k.id);
end;
$$;

revoke all on function merge_prospects(uuid, uuid) from public, anon;
grant execute on function merge_prospects(uuid, uuid) to authenticated;

create or replace function team_leaderboard()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  month_start timestamptz := date_trunc('month', now());
begin
  if auth.email() is null or not (has_admin_section('prospectos') or has_admin_section('agenda')) then
    raise exception 'No tienes acceso al equipo' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(to_jsonb(r) order by r.name)
    from (
      select
        a.id as advisor_id,
        a.name,
        c.contacts, v.visits, p.new_prospects, s.sales,
        coalesce((g.contacts > 0)::int + (g.visits > 0)::int + (g.new_prospects > 0)::int + (g.sales > 0)::int, 0) as goals_set,
        coalesce((g.contacts > 0 and c.contacts >= g.contacts)::int + (g.visits > 0 and v.visits >= g.visits)::int
          + (g.new_prospects > 0 and p.new_prospects >= g.new_prospects)::int + (g.sales > 0 and s.sales >= g.sales)::int, 0) as goals_met
      from advisors a
      left join advisor_goals g on g.advisor_id = a.id
      cross join lateral (select count(*)::int as contacts from prospecto_contactos pc join prospectos pr on pr.id = pc.prospecto_id where pr.advisor_id = a.id and pc.at >= month_start) c
      cross join lateral (select count(*)::int as visits from property_visits pv where pv.advisor_id = a.id and pv.visited_at >= month_start) v
      cross join lateral (select count(*)::int as new_prospects from prospectos pr where pr.advisor_id = a.id and pr.created_at >= month_start) p
      cross join lateral (select count(*)::int as sales from ventas ve where ve.advisor_id = a.id and ve.fecha_venta >= month_start::date) s
      where a.active
    ) r
  ), '[]'::jsonb);
end;
$$;

revoke all on function team_leaderboard() from public, anon;
grant execute on function team_leaderboard() to authenticated;

-- ─────────────────────────────────────────────
-- Freno de envíos públicos en el servidor (2026-11-18)
-- Hasta ahora el freno del formulario de contacto (campo trampa y espera de 60 s) vivía solo en el navegador: quien
-- llamara a la API directo podía mandar mensajes sin límite (cada uno dispara un aviso por WhatsApp). Ahora la base
-- cuenta los envíos anónimos por conexión (IP) y en total, y rechaza el exceso. Aplica a:
--   · contact_messages (formulario de Contacto, solicitudes de visita y de información) — 10 por hora por IP, 200 por hora en total
--   · property_alerts  (suscripción a avisos, que manda correos/WhatsApp a terceros)    — 10 por hora por IP, 100 por hora en total
-- Solo cuenta a quien entra como anónimo (rol «anon»): el personal con sesión, el SQL Editor y las funciones del
-- servidor (service role) no se frenan. Las reservas de visita ya tenían su propio freno (visit_booking_attempts).
-- Limitaciones (a propósito): quien rote de IP puede seguir mandando hasta el tope global; y detrás de una misma red
-- (oficina, datos móviles compartidos) varias personas comparten el cupo. Para frenar bots de verdad (no solo exceso)
-- el siguiente paso sería Cloudflare Turnstile, que necesita una cuenta y llaves propias.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

create table if not exists public_rate_hits (
  id bigserial primary key,
  bucket text not null,
  ip text,
  created_at timestamptz not null default now()
);
create index if not exists idx_public_rate_hits_bucket_ip on public_rate_hits(bucket, ip, created_at desc);
create index if not exists idx_public_rate_hits_bucket_time on public_rate_hits(bucket, created_at desc);

-- Sin políticas: solo las funciones de abajo (security definer) leen y escriben.
alter table public_rate_hits enable row level security;

-- IP de quien llama, tal como la reporta el proxy de Supabase (primer valor de x-forwarded-for). null si no hay.
create or replace function request_client_ip()
returns text
language plpgsql
stable
as $$
declare
  headers json;
begin
  begin
    headers := nullif(current_setting('request.headers', true), '')::json;
  exception when others then
    return null;
  end;
  if headers is null then return null; end if;
  return nullif(trim(split_part(coalesce(headers ->> 'x-forwarded-for', headers ->> 'cf-connecting-ip', ''), ',', 1)), '');
end;
$$;

-- Cuenta un envío anónimo en `p_bucket` y lo rechaza (error 54429) si esa IP ya llegó a su tope o si el total pasó el suyo.
create or replace function enforce_public_rate_limit(p_bucket text, p_ip_limit int, p_global_limit int, p_window interval default interval '1 hour')
returns void
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  caller_ip text;
begin
  -- Solo se frena a quien entra como anónimo.
  if coalesce(auth.role(), '') <> 'anon' then
    return;
  end if;

  caller_ip := request_client_ip();

  if caller_ip is not null
     and (select count(*) from public_rate_hits h where h.bucket = p_bucket and h.ip = caller_ip and h.created_at > now() - p_window) >= p_ip_limit then
    raise exception 'Demasiados envíos desde tu conexión. Inténtalo de nuevo más tarde.' using errcode = '54429';
  end if;

  if (select count(*) from public_rate_hits h where h.bucket = p_bucket and h.created_at > now() - p_window) >= p_global_limit then
    raise exception 'Estamos recibiendo demasiados envíos. Inténtalo de nuevo más tarde.' using errcode = '54429';
  end if;

  insert into public_rate_hits (bucket, ip) values (p_bucket, caller_ip);

  -- Limpieza de pasada: casi nunca, y solo lo viejo.
  if random() < 0.02 then
    delete from public_rate_hits where created_at < now() - interval '2 days';
  end if;
end;
$$;

revoke all on function enforce_public_rate_limit(text, int, int, interval) from public, anon, authenticated;
revoke all on function request_client_ip() from public;
grant execute on function request_client_ip() to anon, authenticated;

create or replace function trg_limit_contact_messages()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform enforce_public_rate_limit('contact_messages', 10, 200);
  return new;
end;
$$;

drop trigger if exists trg_limit_contact_messages on contact_messages;
create trigger trg_limit_contact_messages
before insert on contact_messages
for each row execute function trg_limit_contact_messages();

create or replace function trg_limit_property_alerts()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform enforce_public_rate_limit('property_alerts', 10, 100);
  return new;
end;
$$;

drop trigger if exists trg_limit_property_alerts on property_alerts;
create trigger trg_limit_property_alerts
before insert on property_alerts
for each row execute function trg_limit_property_alerts();

-- ─────────────────────────────────────────────
-- Verificación en dos pasos y dispositivos del panel (2026-11-18)
-- 1) mfa_ok(): verdadero si la sesión ya confirmó su código (aal2) o si la persona NO tiene la verificación activada.
--    Así nadie queda fuera por no haberla activado todavía, pero quien SÍ la activó ya no puede leer los datos sensibles con
--    una sesión que solo tenga la contraseña (aal1). Se aplica como política «restrictive» (se suma a las que ya existen) a:
--      · clients (INE/CURP/contraseña del portal), client_documents y perfilamientos_comprador
--      · el bucket privado de archivos de clientes (client-documents)
--    Alcance: acceso directo a tablas y archivos. Las funciones del servidor (security definer) no pasan por aquí.
-- 2) admin_devices: dispositivos que han entrado al panel (el navegador se registra solo al iniciar sesión).
--    Supabase no deja a la app listar las sesiones reales, así que esta lista es de «dispositivos vistos»; cerrar las demás
--    sesiones sí es real (signOut con scope «others») y además borra de la lista a los otros dispositivos.
-- Requiere activar MFA (TOTP) en Supabase: Authentication → Sign In / Providers → Multi-Factor.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

create or replace function mfa_ok()
returns boolean
language sql
stable
security definer
set search_path = public, auth
as $$
  select coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
    or not exists (select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified');
$$;

revoke all on function mfa_ok() from public;
grant execute on function mfa_ok() to authenticated;

drop policy if exists "Dos pasos para datos sensibles" on clients;
create policy "Dos pasos para datos sensibles" on clients as restrictive for all to authenticated
  using (mfa_ok()) with check (mfa_ok());

drop policy if exists "Dos pasos para datos sensibles" on client_documents;
create policy "Dos pasos para datos sensibles" on client_documents as restrictive for all to authenticated
  using (mfa_ok()) with check (mfa_ok());

do $$
begin
  if to_regclass('public.perfilamientos_comprador') is not null then
    execute 'drop policy if exists "Dos pasos para datos sensibles" on perfilamientos_comprador';
    execute 'create policy "Dos pasos para datos sensibles" on perfilamientos_comprador as restrictive for all to authenticated using (mfa_ok()) with check (mfa_ok())';
  end if;
end $$;

drop policy if exists "Dos pasos para archivos de clientes" on storage.objects;
create policy "Dos pasos para archivos de clientes" on storage.objects as restrictive for all to authenticated
  using (bucket_id <> 'client-documents' or mfa_ok())
  with check (bucket_id <> 'client-documents' or mfa_ok());

create table if not exists admin_devices (
  user_id uuid not null,
  device_id text not null check (length(device_id) between 8 and 80),
  label text not null default '' check (length(label) <= 120),
  first_seen timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  primary key (user_id, device_id)
);

alter table admin_devices enable row level security;

drop policy if exists "Cada quien ve sus dispositivos" on admin_devices;
create policy "Cada quien ve sus dispositivos" on admin_devices for select to authenticated
  using (user_id = auth.uid());

create or replace function touch_admin_device(p_device_id text, p_label text default '')
returns void
language plpgsql
volatile
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or p_device_id is null or length(p_device_id) not between 8 and 80 then
    return;
  end if;
  insert into admin_devices (user_id, device_id, label)
  values (auth.uid(), p_device_id, left(coalesce(p_label, ''), 120))
  on conflict (user_id, device_id) do update set last_seen = now(), label = excluded.label;
  -- Sin acumular: solo los 20 más recientes de cada persona.
  delete from admin_devices d
  where d.user_id = auth.uid()
    and d.device_id in (select device_id from admin_devices where user_id = auth.uid() order by last_seen desc offset 20);
end;
$$;

create or replace function forget_other_admin_devices(p_device_id text)
returns int
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  removed int;
begin
  if auth.uid() is null then return 0; end if;
  delete from admin_devices where user_id = auth.uid() and device_id <> coalesce(p_device_id, '');
  get diagnostics removed = row_count;
  return removed;
end;
$$;

revoke all on function touch_admin_device(text, text) from public, anon;
revoke all on function forget_other_admin_devices(text) from public, anon;
grant execute on function touch_admin_device(text, text) to authenticated;
grant execute on function forget_other_admin_devices(text) to authenticated;

-- ─────────────────────────────────────────────
-- Monitoreo de errores del navegador (2026-11-18)
-- Hasta ahora un fallo en producción no avisaba a nadie. El sitio manda cada error del navegador (mensaje, pila, ruta sin
-- datos personales ni enlaces secretos, navegador y versión) a report_client_error; se agrupan por «huella» (el mismo
-- error cuenta como uno con su número de veces) y los administradores (apartado «roles») los ven en /admin/errores.
-- La Edge Function errores-aviso, disparada por pg_cron cada 30 minutos, manda UN correo con los errores nuevos
-- (o que reaparecieron tras marcarse como resueltos). Sin servicios de terceros.
-- report_client_error es público (los visitantes no tienen cuenta) y usa el freno de envíos públicos de arriba
-- (60 por hora por IP, 600 por hora en total). Requiere los secretos CRON_SECRET, RESEND_API_KEY (y opcional RESEND_FROM,
-- SITE_URL, ERRORS_REPORT_TO) de la función; desplegarla con la verificación de JWT desactivada.
-- (bloque re-ejecutable: cron.schedule con un nombre que ya existe actualiza ese job)
-- ─────────────────────────────────────────────

create table if not exists client_errors (
  id uuid primary key default gen_random_uuid(),
  fingerprint text not null unique,
  message text not null,
  stack text,
  source text not null default 'window',
  url text,
  user_agent text,
  release text,
  count int not null default 1,
  status text not null default 'nuevo' check (status in ('nuevo', 'resuelto', 'ignorado')),
  first_seen timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  notified_at timestamptz
);

create index if not exists idx_client_errors_status_seen on client_errors(status, last_seen desc);

alter table client_errors enable row level security;

drop policy if exists "Administradores leen errores" on client_errors;
create policy "Administradores leen errores" on client_errors for select
  using (has_admin_section('roles'));

drop policy if exists "Administradores actualizan errores" on client_errors;
create policy "Administradores actualizan errores" on client_errors for update
  using (has_admin_section('roles')) with check (has_admin_section('roles'));

drop policy if exists "Administradores borran errores" on client_errors;
create policy "Administradores borran errores" on client_errors for delete
  using (has_admin_section('roles'));

create or replace function report_client_error(
  p_fingerprint text,
  p_message text,
  p_stack text default null,
  p_url text default null,
  p_user_agent text default null,
  p_release text default null,
  p_source text default 'window'
)
returns void
language plpgsql
volatile
security definer
set search_path = public
as $$
begin
  if p_fingerprint is null or p_fingerprint !~ '^[0-9a-f]{8}$' or coalesce(trim(p_message), '') = '' then
    return;
  end if;

  perform enforce_public_rate_limit('client_errors', 60, 600);

  insert into client_errors (fingerprint, message, stack, source, url, user_agent, release)
  values (
    p_fingerprint,
    left(p_message, 500),
    left(p_stack, 4000),
    case when p_source in ('window', 'promise', 'react') then p_source else 'window' end,
    left(p_url, 300),
    left(p_user_agent, 300),
    left(p_release, 40)
  )
  on conflict (fingerprint) do update set
    count = client_errors.count + 1,
    last_seen = now(),
    url = excluded.url,
    user_agent = excluded.user_agent,
    release = excluded.release,
    -- Si ya estaba resuelto y vuelve a pasar, reaparece como nuevo y se avisa otra vez.
    status = case when client_errors.status = 'resuelto' then 'nuevo' else client_errors.status end,
    notified_at = case when client_errors.status = 'resuelto' then null else client_errors.notified_at end;
end;
$$;

revoke all on function report_client_error(text, text, text, text, text, text, text) from public;
grant execute on function report_client_error(text, text, text, text, text, text, text) to anon, authenticated;

select cron.schedule(
  'errores-aviso',
  '*/30 * * * *',
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/errores-aviso',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'publishable_key'),
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'agenda_cron_secret')
    ),
    body := '{}'::jsonb
  );
  $$
);

-- ─────────────────────────────────────────────
-- Tiempo real del panel (2026-11-18)
-- Mensajes de contacto y prospectos nuevos aparecen en el panel al instante, sin recargar ni cambiar de pantalla
-- (Supabase Realtime, solo a las personas con sesión; las políticas de lectura de cada tabla siguen mandando: quien no puede
-- leer una fila tampoco recibe su aviso). Solo hay que agregar las tablas a la publicación «supabase_realtime».
-- Es lo único que hace este bloque; si prefieres, también se puede activar en el panel de Supabase:
-- Database → Replication.
-- (bloque re-ejecutable: no repite una tabla que ya está en la publicación)
-- ─────────────────────────────────────────────

do $$
declare
  t text;
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    return; -- fuera de Supabase (o con Realtime apagado): nada que hacer
  end if;
  foreach t in array array['contact_messages', 'prospectos'] loop
    if to_regclass('public.' || t) is not null
       and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- ─────────────────────────────────────────────
-- Conteo de propiedades por tipo, sin bajar el catálogo (2026-11-18)
-- El encabezado y el inicio del sitio bajaban TODAS las propiedades activas solo para contar cuántas hay de cada tipo (y el
-- inicio, además, para elegir las destacadas). Ahora piden este número ya contado. Cuenta las propiedades activas (con
-- cualquier estatus), igual que antes. Función de solo lectura que respeta las políticas de la tabla.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

create or replace function public_type_counts()
returns jsonb
language sql
stable
as $$
  select coalesce(jsonb_object_agg(type, n), '{}'::jsonb)
  from (select type, count(*)::int as n from properties where active group by type) t;
$$;

revoke all on function public_type_counts() from public;
grant execute on function public_type_counts() to anon, authenticated;

-- ─────────────────────────────────────────────
-- Reportes de problemas del equipo desde el panel (2026-11-18)
-- (Explica aquí qué cambia y por qué.)
-- (bloque re-ejecutable: usa «if not exists», «create or replace», «drop policy if exists»…)
-- ─────────────────────────────────────────────

-- Las personas del equipo con sesión pueden avisar de un problema que notaron (algo que no sale bien, un dato raro, un botón
-- que no hace lo que debe) con el botón «Reportar un problema» del panel. El reporte se guarda en la MISMA tabla que los
-- errores del navegador (client_errors) para verse juntos en /admin/errores, pero con origen «usuario» y la etiqueta de QUIÉN lo
-- mandó (reported_by = su correo, tomado de la sesión: no lo escribe la persona). Cada reporte es independiente (no se agrupa) y
-- NO se avisa por correo (errores-aviso los excluye): se consultan solo en /admin/errores. Solo el personal con sesión puede mandarlos: máximo
-- 10 por hora por persona. No cambia nada de lo anterior.
-- (bloque re-ejecutable)

alter table client_errors add column if not exists reported_by text;

create or replace function report_user_problem(
  p_message text,
  p_url text default null,
  p_user_agent text default null,
  p_release text default null
)
returns void
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  who text := auth.email();
  msg text := left(trim(coalesce(p_message, '')), 1000);
  recent int;
begin
  if who is null then
    raise exception 'Inicia sesión para reportar un problema' using errcode = '42501';
  end if;
  if length(msg) < 10 then
    raise exception 'Cuéntanos un poco más: escribe al menos 10 caracteres' using errcode = '22023';
  end if;

  select count(*) into recent from client_errors
   where source = 'usuario' and reported_by = who and first_seen > now() - interval '1 hour';
  if recent >= 10 then
    raise exception 'Ya mandaste varios reportes seguidos. Inténtalo de nuevo en un rato.' using errcode = '54429';
  end if;

  insert into client_errors (fingerprint, message, source, url, user_agent, release, reported_by)
  values (
    substr(md5(random()::text || clock_timestamp()::text || who), 1, 8),
    msg,
    'usuario',
    left(p_url, 300),
    left(p_user_agent, 300),
    left(p_release, 40),
    who
  )
  on conflict (fingerprint) do nothing;
end;
$$;

revoke all on function report_user_problem(text, text, text, text) from public, anon;
grant execute on function report_user_problem(text, text, text, text) to authenticated;

-- ─────────────────────────────────────────────
-- Enlace para que el cliente mismo capture sus datos (2026-11-19)
-- El asesor genera un enlace (/registro/<token>) desde Clientes y se lo manda al cliente por WhatsApp o correo. El asesor
-- decide ANTES si es comprador, vendedor o ambos (el cliente no lo elige); el cliente, sin iniciar sesión, llena nombre,
-- teléfono, correo y sus datos personales, acepta el aviso de privacidad y al enviar se crea el cliente en el panel.
-- · client_intake_links: un enlace por cliente nuevo, de un solo uso, vence a los 7 días (el asesor puede desactivarlo).
-- · client_intake_status(token): qué mostrar en la página pública (sin datos de nadie).
-- · client_intake_submit(token, datos, versión del aviso): valida, crea la fila en clients, marca el enlace como usado y
--   deja constancia del consentimiento (privacy_consents, con IP y navegador). Solo acepta una lista fija de campos: NO se
--   pide la contraseña del portal de crédito ni nada del trámite; eso lo captura el equipo.
-- · Freno de envíos: 10 por hora por IP y 100 por hora en total (enforce_public_rate_limit, bloque «Freno de envíos públicos»).
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

create table if not exists client_intake_links (
  id uuid primary key default gen_random_uuid(),
  token text not null unique check (token ~ '^[0-9a-f]{32}$'),
  type text not null check (type in ('comprador', 'vendedor', 'ambos')),
  label text check (label is null or char_length(label) <= 120),   -- nota interna del asesor («Pareja de Juan»)
  created_by text,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '7 days'),
  revoked_at timestamptz,
  submitted_at timestamptz,
  client_id uuid references clients(id) on delete set null
);

create index if not exists idx_client_intake_links_created on client_intake_links(created_at desc);

alter table client_intake_links enable row level security;

drop policy if exists "Rol con apartado clientes maneja client_intake_links" on client_intake_links;
create policy "Rol con apartado clientes maneja client_intake_links" on client_intake_links for all
  using (has_admin_section('clientes')) with check (has_admin_section('clientes'));

-- La constancia de consentimiento también puede venir de un enlace de registro (no solo del portal de documentos).
alter table privacy_consents add column if not exists intake_link_id uuid references client_intake_links(id) on delete set null;

-- ── Público (con token): qué mostrar ──
create or replace function client_intake_status(p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  l client_intake_links;
begin
  select * into l from client_intake_links where token = p_token;
  if not found then return jsonb_build_object('status', 'invalido'); end if;
  if l.revoked_at is not null then return jsonb_build_object('status', 'revocado'); end if;
  if l.submitted_at is not null then return jsonb_build_object('status', 'usado'); end if;
  if now() > l.expires_at then return jsonb_build_object('status', 'expirado'); end if;
  return jsonb_build_object('status', 'activo', 'type', l.type);
end;
$$;

revoke all on function client_intake_status(text) from public;
grant execute on function client_intake_status(text) to anon, authenticated;

-- ── Público (con token): el cliente envía sus datos ──
-- Regresa { ok: true } o { ok: false, error: '<código>' } (la pantalla lo traduce). Un enlace que ya no sirve responde con el
-- mismo estado que client_intake_status. Un campo en blanco queda en null; RFC y CURP se guardan en mayúsculas.
create or replace function client_intake_submit(p_token text, p_data jsonb, p_consent_version text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  l client_intake_links;
  d jsonb := coalesce(p_data, '{}'::jsonb);
  nm text := left(btrim(coalesce(d ->> 'name', '')), 120);
  ph text := left(btrim(coalesce(d ->> 'phone', '')), 30);
  em text := lower(left(btrim(coalesce(d ->> 'email', '')), 160));
  bd_text text := btrim(coalesce(d ->> 'fecha_nacimiento', ''));
  bd date;
  civil text := btrim(coalesce(d ->> 'estado_civil', ''));
  v_rfc text := upper(btrim(coalesce(d ->> 'rfc', '')));
  v_curp text := upper(btrim(coalesce(d ->> 'curp', '')));
  buyer boolean;
  seller boolean;
  new_id uuid;
  headers json;
  ip text;
  agent text;
begin
  perform enforce_public_rate_limit('client_intake', 10, 100);

  select * into l from client_intake_links where token = p_token for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'invalido'); end if;
  if l.revoked_at is not null then return jsonb_build_object('ok', false, 'error', 'revocado'); end if;
  if l.submitted_at is not null then return jsonb_build_object('ok', false, 'error', 'usado'); end if;
  if now() > l.expires_at then return jsonb_build_object('ok', false, 'error', 'expirado'); end if;

  if coalesce(btrim(p_consent_version), '') = '' then return jsonb_build_object('ok', false, 'error', 'consent_required'); end if;
  if char_length(nm) < 3 then return jsonb_build_object('ok', false, 'error', 'name_required'); end if;
  if char_length(regexp_replace(ph, '\D', '', 'g')) < 10 then return jsonb_build_object('ok', false, 'error', 'phone_invalid'); end if;
  if em <> '' and em !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then return jsonb_build_object('ok', false, 'error', 'email_invalid'); end if;
  if v_rfc <> '' and v_rfc !~ '^[A-ZÑ&]{4}[0-9]{6}[A-Z0-9]{3}$' then return jsonb_build_object('ok', false, 'error', 'rfc_invalid'); end if;
  if v_curp <> '' and v_curp !~ '^[A-Z]{4}[0-9]{6}[HM][A-Z]{5}[A-Z0-9]{2}$' then return jsonb_build_object('ok', false, 'error', 'curp_invalid'); end if;
  if civil <> '' and civil not in ('Soltero', 'Casado', 'Divorciado', 'Viudo', 'Unión libre') then return jsonb_build_object('ok', false, 'error', 'civil_invalid'); end if;
  if bd_text <> '' then
    begin
      bd := bd_text::date;
    exception when others then
      return jsonb_build_object('ok', false, 'error', 'date_invalid');
    end;
    if bd > current_date or bd < date '1900-01-01' then return jsonb_build_object('ok', false, 'error', 'date_invalid'); end if;
  end if;

  buyer := l.type <> 'vendedor';
  seller := l.type <> 'comprador';

  insert into clients (
    name, type, email, phone, notes, active,
    fecha_nacimiento, estado_civil, domicilio, rfc, curp, identificacion_oficial,
    nss, razon_social, registro_patronal, tel_empresa,
    referencia1_nombre, referencia1_telefono, referencia1_correo, referencia1_direccion,
    referencia2_nombre, referencia2_telefono, referencia2_correo, referencia2_direccion,
    numero_credito
  ) values (
    nm, l.type, nullif(em, ''), ph,
    'Datos capturados por el cliente desde el enlace de registro' || case when l.label is null then '.' else ' («' || l.label || '»).' end,
    true,
    bd, nullif(civil, ''),
    nullif(left(btrim(coalesce(d ->> 'domicilio', '')), 300), ''),
    nullif(v_rfc, ''), nullif(v_curp, ''),
    nullif(left(btrim(coalesce(d ->> 'identificacion_oficial', '')), 60), ''),
    case when buyer then nullif(left(btrim(coalesce(d ->> 'nss', '')), 20), '') end,
    case when buyer then nullif(left(btrim(coalesce(d ->> 'razon_social', '')), 160), '') end,
    case when buyer then nullif(left(btrim(coalesce(d ->> 'registro_patronal', '')), 40), '') end,
    case when buyer then nullif(left(btrim(coalesce(d ->> 'tel_empresa', '')), 30), '') end,
    case when buyer then nullif(left(btrim(coalesce(d ->> 'referencia1_nombre', '')), 120), '') end,
    case when buyer then nullif(left(btrim(coalesce(d ->> 'referencia1_telefono', '')), 30), '') end,
    case when buyer then nullif(left(btrim(coalesce(d ->> 'referencia1_correo', '')), 160), '') end,
    case when buyer then nullif(left(btrim(coalesce(d ->> 'referencia1_direccion', '')), 300), '') end,
    case when buyer then nullif(left(btrim(coalesce(d ->> 'referencia2_nombre', '')), 120), '') end,
    case when buyer then nullif(left(btrim(coalesce(d ->> 'referencia2_telefono', '')), 30), '') end,
    case when buyer then nullif(left(btrim(coalesce(d ->> 'referencia2_correo', '')), 160), '') end,
    case when buyer then nullif(left(btrim(coalesce(d ->> 'referencia2_direccion', '')), 300), '') end,
    case when seller then nullif(left(btrim(coalesce(d ->> 'numero_credito', '')), 40), '') end
  ) returning id into new_id;

  update client_intake_links set submitted_at = now(), client_id = new_id where id = l.id;

  headers := nullif(current_setting('request.headers', true), '')::json;
  ip := nullif(trim(split_part(coalesce(headers ->> 'x-forwarded-for', headers ->> 'cf-connecting-ip', ''), ',', 1)), '');
  agent := left(coalesce(headers ->> 'user-agent', ''), 300);
  insert into privacy_consents (client_id, intake_link_id, consent_version, accepted_ip, accepted_agent)
  values (new_id, l.id, p_consent_version, ip, agent);

  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function client_intake_submit(text, jsonb, text) from public;
grant execute on function client_intake_submit(text, jsonb, text) to anon, authenticated;

-- ─────────────────────────────────────────────
-- Aviso al asesor cuando el cliente llena su registro (2026-11-19)
-- Cuando el cliente envía su registro (migración 0116) el equipo se entera:
-- · client_intake_links.advisor_id: el asesor que generó el enlace (lo manda el panel). Sin asesor (lo generó la oficina) el aviso
--   va a la oficina. También sirve para que, al terminar, el cliente pueda escribirle por WhatsApp a ese asesor.
-- · client_intake_links.seen_at: se llena cuando el equipo abre «Enlace de registro» en Clientes; mientras esté vacío, el registro
--   cuenta como pendiente en la campana y en «Pendientes de hoy».
-- · client_intake_status también regresa advisor_id (dato que ya es público: los asesores se ven en el sitio).
-- · Aviso push (Edge Function enviar-push, igual que los mensajes de contacto): al asesor del enlace, o a la oficina si no tiene.
--   Quien no haya activado las notificaciones en su dispositivo lo ve solo dentro del panel. Un fallo del aviso NUNCA impide que el
--   cliente quede registrado.
-- · client_intake_links entra a la publicación de tiempo real: la campana se actualiza sola, sin recargar.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

alter table client_intake_links add column if not exists advisor_id uuid references advisors(id) on delete set null;
alter table client_intake_links add column if not exists seen_at timestamptz;

-- Los registros que ya estaban llenos antes de este bloque no se vuelven «pendientes».
update client_intake_links set seen_at = now() where submitted_at is not null and seen_at is null;

create or replace function client_intake_status(p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  l client_intake_links;
begin
  select * into l from client_intake_links where token = p_token;
  if not found then return jsonb_build_object('status', 'invalido'); end if;
  if l.revoked_at is not null then return jsonb_build_object('status', 'revocado'); end if;
  if l.submitted_at is not null then return jsonb_build_object('status', 'usado'); end if;
  if now() > l.expires_at then return jsonb_build_object('status', 'expirado'); end if;
  return jsonb_build_object('status', 'activo', 'type', l.type, 'advisor_id', l.advisor_id);
end;
$$;

revoke all on function client_intake_status(text) from public;
grant execute on function client_intake_status(text) to anon, authenticated;

-- Push al asesor (o a la oficina) cuando un enlace pasa a «ya lo llenó».
create or replace function notify_client_intake_submitted()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  who text;
  body jsonb;
begin
  if old.submitted_at is not null or new.submitted_at is null then
    return new;
  end if;

  begin
    select name into who from clients where id = new.client_id;
    body := jsonb_build_object(
      'title', 'Cliente nuevo: ' || coalesce(who, 'sin nombre'),
      'body', 'Llenó su registro como ' || case new.type when 'comprador' then 'comprador' when 'vendedor' then 'vendedor' else 'comprador y vendedor' end || '.',
      'url', '/admin/clientes?registros=1'
    );
    if new.advisor_id is not null then
      body := body || jsonb_build_object('advisorId', new.advisor_id);
    else
      body := body || jsonb_build_object('section', 'clientes', 'office', true);
    end if;

    perform net.http_post(
      url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/enviar-push',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'publishable_key'),
        'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'agenda_cron_secret')
      ),
      body := body
    );
  exception when others then
    -- Sin push (secretos sin configurar, pg_net apagado…) el cliente queda registrado igual; el aviso sale en el panel.
    null;
  end;
  return new;
end;
$$;

drop trigger if exists trg_notify_client_intake_submitted on client_intake_links;
create trigger trg_notify_client_intake_submitted
after update of submitted_at on client_intake_links
for each row execute function notify_client_intake_submitted();

-- Tiempo real: la campana del panel se entera al instante.
do $$
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    return; -- fuera de Supabase (o con Realtime apagado): nada que hacer
  end if;
  if to_regclass('public.client_intake_links') is not null
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'client_intake_links') then
    alter publication supabase_realtime add table public.client_intake_links;
  end if;
end $$;

-- ─────────────────────────────────────────────
-- Rol de visita solo lectura (2026-12-02)
--
-- Para quien viene a ver el panel sin tocar nada (por ejemplo, un abogado que revisa cómo está armada la administración):
-- un rol marcado `read_only` que puede MIRAR los apartados que se le den, pero la base de datos no le deja escribir en
-- ninguna tabla ni archivo, aunque alguien llamara a la API de Supabase directo saltándose la pantalla.
--
-- Cuatro piezas:
--   1) `admin_roles.read_only`: la bandera. Se marca desde /admin/roles.
--   2) Un rol de solo lectura SOLO puede tener apartados de la lista de abajo (propiedades, naves, zonas, asesores, blog y
--      testimonios). Nunca clientes, prospectos, mensajes, liquidaciones/comisiones, gastos, reportes, documentos legales,
--      agenda, visitas, roles…: así no hay forma de darle por error algo sensible ni algo que escriba por funciones.
--      Si algún día se agrega un apartado a esa lista, se cambia aquí Y en READ_ONLY_SECTION_KEYS de
--      src/lib/accessControl.js (una prueba revisa que coincidan).
--   3) Una política RESTRICTIVA de insert/update/delete en TODAS las tablas de `public` y en `storage.objects`: se suma («y»)
--      a las políticas de cada apartado, así que aunque el rol tuviera 'propiedades', escribir en properties le da error.
--      Una prueba de SQL (supabase/testdb/tests/09_rol_solo_lectura.sql) falla si alguna tabla nueva se queda sin ella.
--   4) Lo único del lado de lectura que cualquier cuenta con sesión alcanzaba y no es de un apartado —las notas internas del
--      equipo y la lista de correos con acceso— se le cierra al rol de solo lectura (puede ver solo su propio acceso).
--
-- Se crea además el rol «Visita» (solo lectura) ya listo; solo falta darle el correo de la persona en /admin/roles.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

alter table admin_roles add column if not exists read_only boolean not null default false;

-- El rol «admin» nunca es de solo lectura (es el único que puede gestionar accesos), y uno de solo lectura solo puede
-- tener los apartados de la lista (ver arriba).
alter table admin_roles drop constraint if exists admin_roles_read_only_check;
alter table admin_roles add constraint admin_roles_read_only_check check (
  not read_only
  or (slug <> 'admin' and sections <@ array['propiedades', 'naves_industriales', 'zonas', 'asesores', 'blog', 'testimonios']::text[])
);

-- ¿La cuenta que hace la llamada tiene un rol de solo lectura? Misma forma que has_admin_section() (security definer para
-- poder consultar admin_access/admin_roles desde las políticas sin recursión).
create or replace function is_read_only_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from admin_access aa
    join admin_roles ar on ar.id = aa.role_id
    where aa.email = auth.email()
      and ar.read_only
  );
$$;

revoke all on function is_read_only_admin() from public;
grant execute on function is_read_only_admin() to authenticated;

-- Una política restrictiva por comando en cada tabla (insert/update/delete no admiten una sola política «for all» sin
-- también restringir el select). `(select …)` hace que la función se evalúe una sola vez por consulta, no por fila.
-- Las funciones `security definer` (avisos, registro de dispositivos, reporte de errores…) y las claves de servicio no pasan
-- por RLS, así que lo propio de la cuenta que ya iba por ahí sigue funcionando.
do $$
declare
  t record;
begin
  for t in
    select c.relname as name
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relispartition
  loop
    execute format('drop policy if exists "Solo lectura: no inserta" on public.%I', t.name);
    execute format('create policy "Solo lectura: no inserta" on public.%I as restrictive for insert to authenticated with check (not (select is_read_only_admin()))', t.name);

    execute format('drop policy if exists "Solo lectura: no modifica" on public.%I', t.name);
    execute format('create policy "Solo lectura: no modifica" on public.%I as restrictive for update to authenticated using (not (select is_read_only_admin())) with check (not (select is_read_only_admin()))', t.name);

    execute format('drop policy if exists "Solo lectura: no borra" on public.%I', t.name);
    execute format('create policy "Solo lectura: no borra" on public.%I as restrictive for delete to authenticated using (not (select is_read_only_admin()))', t.name);
  end loop;
end $$;

-- Archivos (fotos, videos, documentos): tampoco se suben, reemplazan ni borran.
drop policy if exists "Solo lectura: no sube archivos" on storage.objects;
create policy "Solo lectura: no sube archivos" on storage.objects as restrictive for insert to authenticated
  with check (not (select is_read_only_admin()));

drop policy if exists "Solo lectura: no reemplaza archivos" on storage.objects;
create policy "Solo lectura: no reemplaza archivos" on storage.objects as restrictive for update to authenticated
  using (not (select is_read_only_admin())) with check (not (select is_read_only_admin()));

drop policy if exists "Solo lectura: no borra archivos" on storage.objects;
create policy "Solo lectura: no borra archivos" on storage.objects as restrictive for delete to authenticated
  using (not (select is_read_only_admin()));

-- Lectura: las notas internas eran de «cualquier cuenta con sesión» y la lista de accesos también. Al rol de solo lectura
-- se le cierran (de la lista de accesos conserva su propia fila: es como la app sabe qué rol tiene).
drop policy if exists "Solo lectura: sin notas internas" on internal_notes;
create policy "Solo lectura: sin notas internas" on internal_notes as restrictive for select to authenticated
  using (not (select is_read_only_admin()));

drop policy if exists "Solo lectura: solo su propio acceso" on admin_access;
create policy "Solo lectura: solo su propio acceso" on admin_access as restrictive for select to authenticated
  using (not (select is_read_only_admin()) or email = auth.email());

-- El rol ya listo. Lo único que falta es darle el correo de la persona en /admin/roles → Accesos.
insert into admin_roles (slug, name, sections, read_only)
values ('visita', 'Visita', array['propiedades', 'naves_industriales', 'zonas', 'asesores', 'blog', 'testimonios'], true)
on conflict (slug) do nothing;
-- ─────────────────────────────────────────────
-- Rol de visita con cualquier apartado (2026-12-03)
--
-- En 0118 un rol de solo lectura solo podía tener 6 apartados «seguros». Ahora quien administra los roles puede darle
-- CUALQUIER apartado (clientes, prospectos, liquidaciones, documentos legales…): lo verá, pero no podrá modificar nada.
-- Que no escriba lo garantiza la base de datos, no la pantalla:
--   1) Las políticas restrictivas de 0118 (insert/update/delete en todas las tablas y en storage.objects) no dependen del
--      apartado, así que siguen cerrando la escritura con cualquier apartado que tenga.
--   2) Lo que 0118 cerraba «en bloque» al rol de solo lectura (notas internas y lista de accesos) ahora depende del apartado:
--      ve las notas de lo que sí tiene (clientes, prospectos, propiedades) y la lista de accesos solo si tiene «roles».
--   3) Las funciones `security definer` NO pasan por RLS, así que las que escriben y son de un apartado (reclamar una solicitud
--      de visita, enlace de agenda, fusionar prospectos, crear/regenerar firmas) ahora rechazan a un rol de solo lectura.
--      Las propias de la cuenta (dispositivos, reporte de problemas) no cambian. Una prueba de SQL falla si alguna función
--      nueva con sesión que escribe no tiene el candado ni está en la lista de excepciones.
--   4) Se quita la restricción de apartados de `admin_roles_read_only_check`; solo queda que el rol «admin» no sea de solo lectura.
-- (bloque re-ejecutable: usa «create or replace», «drop policy if exists»…)
-- ─────────────────────────────────────────────

-- 4) Cualquier apartado; el administrador sigue sin poder ser de solo lectura.
alter table admin_roles drop constraint if exists admin_roles_read_only_check;
alter table admin_roles add constraint admin_roles_read_only_check check (not read_only or slug <> 'admin');

-- 2) Lectura que depende del apartado.
drop policy if exists "Solo lectura: sin notas internas" on internal_notes;
drop policy if exists "Solo lectura: notas de lo que sí tiene" on internal_notes;
create policy "Solo lectura: notas de lo que sí tiene" on internal_notes as restrictive for select to authenticated
  using (
    not (select is_read_only_admin())
    or has_admin_section(case entity_type when 'client' then 'clientes' when 'prospect' then 'prospectos' else 'propiedades' end)
  );

drop policy if exists "Solo lectura: solo su propio acceso" on admin_access;
create policy "Solo lectura: solo su propio acceso" on admin_access as restrictive for select to authenticated
  using (not (select is_read_only_admin()) or email = auth.email() or has_admin_section('roles'));

-- 3) Candado en las funciones que escriben saltándose RLS. Se inserta como primera instrucción del cuerpo (después del primer
-- «begin»), así que cualquier cambio futuro del cuerpo hay que hacerlo conservando esa línea (la prueba 09 lo revisa).
do $$
declare
  fn text;
  def text;
  guard constant text := E'begin\n  if is_read_only_admin() then raise exception ''Tu rol es de solo lectura'' using errcode = ''42501''; end if;';
begin
  foreach fn in array array['claim_visit_request', 'create_agenda_feed_token', 'merge_prospects', 'signing_create', 'signing_regenerate_code']
  loop
    select pg_get_functiondef(p.oid) into def
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = fn;
    assert def is not null, 'no existe la función ' || fn;

    if def !~ 'is_read_only_admin' then
      -- Primer «begin» al inicio de línea después del «as $function$» (las declaraciones quedan antes). Tolera sangría,
      -- espacios al final y saltos de línea de Windows (\r\n), que quedan en el cuerpo si la función se pegó desde allí.
      def := regexp_replace(def, E'\n[ \t]*begin[ \t]*\r?\n', E'\n' || guard || E'\n', 'i');
      assert def ~ 'is_read_only_admin', 'no se pudo poner el candado de solo lectura en ' || fn;
      execute def;
    end if;
  end loop;
end $$;

-- ─────────────────────────────────────────────
-- Seguridad: lectura pública mínima, correo del staff y límites por IP
-- (auditoría, puntos 101–104 y 112; bloque re-ejecutable)
-- ─────────────────────────────────────────────
-- ORDEN DE DESPLIEGUE: primero publicar el sitio (ya pide solo columnas públicas de asesores y lee el
-- contacto del equipo / de una selección por función) y después correr este bloque. Al revés, el sitio
-- viejo pide `advisors(*)` y la base le negaría las columnas privadas.

-- 102: la API pública ya no devuelve propiedades desactivadas (borradores). El personal con sesión sigue
-- viéndolas todas, igual que antes: su vista previa de un borrador y las pantallas del panel no cambian.
drop policy if exists "Public can read active properties" on properties;
create policy "Public can read active properties" on properties for select
  using (active = true or auth.role() = 'authenticated');

drop policy if exists "Public can read property_advisors" on property_advisors;
create policy "Public can read property_advisors" on property_advisors for select
  using (
    auth.role() = 'authenticated'
    or exists (select 1 from properties p where p.id = property_advisors.property_id and p.active = true)
  );

-- 103: de los asesores, el público solo lee los activos y solo nombre, foto y puesto. Teléfono, correo y
-- WhatsApp salen únicamente por las funciones de abajo: los del equipo publicado en /nosotros
-- (show_in_team) y el del asesor que mandó una selección, a quien tenga el enlace.
drop policy if exists "Public can read active advisors" on advisors;
create policy "Public can read active advisors" on advisors for select
  using (active = true or auth.role() = 'authenticated');

revoke select on advisors from anon;
grant select (id, name, photo_url, bio, active, show_in_team, created_at) on advisors to anon;

create or replace function team_advisors()
returns table (id uuid, name text, photo_url text, bio text, phone text, email text, whatsapp text)
language sql
stable
security definer
set search_path = public
as $$
  select a.id, a.name, a.photo_url, a.bio, a.phone, a.email, a.whatsapp
  from advisors a
  where a.active = true and a.show_in_team = true
  order by a.name;
$$;

revoke all on function team_advisors() from public;
grant execute on function team_advisors() to anon, authenticated;

-- Responde también con la selección vencida o retirada: la página pública le muestra al cliente a quién escribirle
-- para pedir otra (igual que antes, cuando leía la fila del asesor directo). Lo único que da acceso es el token.
create or replace function selection_advisor(p_token text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select to_jsonb(x)
  from (
    select a.id, a.name, a.photo_url, a.phone, a.whatsapp
    from property_selections s
    join advisors a on a.id = s.advisor_id
    where p_token ~ '^[0-9a-f]{32}$'
      and s.token = p_token
      and a.active = true
  ) x;
$$;

revoke all on function selection_advisor(text) from public;
grant execute on function selection_advisor(text) to anon, authenticated;

-- 104: el tope del chat también por IP (guardada como huella, no en claro), para que rotar el id de sesión
-- del navegador no baste para agotar el cupo diario de todos.
alter table chat_rate_limits add column if not exists ip_hash text;
create index if not exists idx_chat_rate_limits_ip on chat_rate_limits(ip_hash, created_at desc);

-- 101: registro de correos mandados desde el panel (Edge Function enviar-correo), para limitar por hora y
-- poder auditar. Sin políticas: solo la service role (la función) la lee y escribe.
create table if not exists email_send_log (
  id uuid primary key default gen_random_uuid(),
  user_email text not null,
  to_email text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_email_send_log_user on email_send_log(user_email, created_at desc);
alter table email_send_log enable row level security;

-- 112: las cubetas públicas aceptan solo imágenes y con tope de tamaño (las privadas ya lo tenían). Solo
-- aplica a subidas nuevas; lo ya guardado no se toca.
update storage.buckets
set file_size_limit = 15728640,
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif']
where id in ('property-images', 'advisor-photos', 'blog-images');

update storage.buckets
set file_size_limit = 31457280,
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp']
where id = 'property-360';

-- ─────────────────────────────────────────────
-- Plantilla membretada solo para roles con acceso (2026-11-25)
-- La hoja membretada (logotipo, marca de agua y pie) con la que se arman los PDF deja de ser un archivo público: ahora la entrega
-- /api/plantilla únicamente a quien tenga sesión y el apartado `membrete` en su rol. No hay tabla nueva: solo se agrega el apartado.
-- Se le da al rol Administrador; para los asesores se activa desde Roles y accesos (casilla «Plantilla membretada»). Quien no la
-- tenga sigue generando sus PDF, pero sobre una hoja en blanco.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

update admin_roles
set sections = array_append(sections, 'membrete')
where slug = 'admin' and not ('membrete' = any(sections));

-- ─────────────────────────────────────────────
-- Ubicación aproximada por propiedad (2026-11-25)
-- Para una casa vacía o de un vendedor que no quiere que su dirección exacta circule, el mapa público muestra solo una zona
-- (círculo de 500 m) en vez del punto. Ocultarlo en la pantalla no bastaría: la API pública devolvería las coordenadas exactas.
-- Por eso, con `location_approximate`:
-- · `properties.lat/lng` (lo único que lee el público) guardan una coordenada DIFUMINADA, desplazada hasta ~350 m de forma estable
--   (depende del id de la propiedad, así que guardar de nuevo no cambia el punto y no se puede promediar volviendo a pedirla);
-- · las coordenadas EXACTAS viven en `property_exact_location`, que solo leen y escriben los roles con Propiedades o Naves.
-- El formulario del panel sigue mostrando y guardando las exactas: un disparador las separa. Una propiedad sin la casilla se
-- queda igual que siempre. El texto de «Dirección» sí se publica tal cual: en estas propiedades conviene capturar solo la colonia.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

alter table properties add column if not exists location_approximate boolean not null default false;

create table if not exists property_exact_location (
  property_id uuid primary key references properties(id) on delete cascade deferrable initially deferred,
  lat double precision not null,
  lng double precision not null,
  updated_at timestamptz not null default now()
);

alter table property_exact_location enable row level security;

drop policy if exists "Rol con apartado propiedades o naves_industriales maneja property_exact_location" on property_exact_location;
create policy "Rol con apartado propiedades o naves_industriales maneja property_exact_location" on property_exact_location for all
  using (has_admin_section('propiedades') or has_admin_section('naves_industriales'))
  with check (has_admin_section('propiedades') or has_admin_section('naves_industriales'));

-- Coordenada difuminada, estable por propiedad: hasta ±250 m en latitud y en longitud (≈ 350 m en diagonal).
create or replace function blur_coordinates(p_id uuid, p_lat double precision, p_lng double precision)
returns double precision[]
language sql
immutable
set search_path = public
as $$
  select array[
    p_lat + ((('x' || substr(md5(p_id::text || 'lat'), 1, 8))::bit(32)::bigint)::double precision / 4294967295.0 - 0.5) * 2 * 0.00225,
    p_lng + ((('x' || substr(md5(p_id::text || 'lng'), 1, 8))::bit(32)::bigint)::double precision / 4294967295.0 - 0.5) * 2 * 0.00225
      / greatest(cos(radians(p_lat)), 0.2)
  ];
$$;

create or replace function properties_split_location()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  coords_changed boolean;
  was_approximate boolean := tg_op = 'UPDATE' and old.location_approximate;
  blurred double precision[];
  exact_row property_exact_location%rowtype;
begin
  coords_changed := tg_op = 'INSERT' or new.lat is distinct from old.lat or new.lng is distinct from old.lng;

  if new.location_approximate then
    -- Se parte de las coordenadas exactas cuando son nuevas (alta, cambio en el formulario) o cuando recién se activa la casilla.
    -- Si ya era aproximada y las coordenadas no cambiaron, lo guardado es el punto difuminado: no se toca nada.
    if coords_changed or not was_approximate then
      insert into property_exact_location (property_id, lat, lng) values (new.id, new.lat, new.lng)
      on conflict (property_id) do update set lat = excluded.lat, lng = excluded.lng, updated_at = now();
      blurred := blur_coordinates(new.id, new.lat, new.lng);
      new.lat := blurred[1];
      new.lng := blurred[2];
    end if;
  elsif was_approximate then
    -- Se apaga la casilla: si no mandaron coordenadas nuevas, se recuperan las exactas guardadas.
    if not coords_changed then
      select * into exact_row from property_exact_location where property_id = new.id;
      if found then
        new.lat := exact_row.lat;
        new.lng := exact_row.lng;
      end if;
    end if;
    delete from property_exact_location where property_id = new.id;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_properties_split_location on properties;
create trigger trg_properties_split_location
before insert or update of lat, lng, location_approximate on properties
for each row execute function properties_split_location();

-- ─────────────────────────────────────────────
-- Enlaces con token: vigencia visible para el cliente y enlace del informe con vencimiento (2026-11-25)
-- Los enlaces que se mandan por WhatsApp (selección, firma, documentos, registro, informe del vendedor) dan acceso a algo de una
-- persona. Que cada quien sepa hasta cuándo sirve su enlace, y que ninguno viva para siempre:
-- · signing_info, portal_token_status y client_intake_status ahora también regresan `expires_at` (el resto de lo que devolvían
--   queda igual), para que la página pública diga «Este enlace vence el …». La selección ya lo mostraba. client_intake_status
--   además trae `advisor` (nombre, foto y teléfono/WhatsApp del asesor que mandó el enlace): la página de registro lo leía directo
--   de la tabla de asesores, que desde la migración 0120 ya no entrega esas columnas al público.
-- · El enlace del informe de visitas (/informe/<token>) no vencía nunca y solo se podía regenerar o desactivar a mano. Ahora
--   `property_report_links.expires_at` (180 días desde que se crea o se regenera; los que ya existen cuentan desde hoy) y
--   visit_report_by_token no responde con uno vencido. El informe además trae `link_expires_at` para mostrarlo.
-- Revocar desde el panel ya existía en las selecciones, las firmas (cancelar), el portal de documentos, el enlace de registro y el
-- informe (desactivar/regenerar): no cambia.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

alter table property_report_links add column if not exists expires_at timestamptz not null default (now() + interval '180 days');

create or replace function visit_report_by_token(p_token text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select _visit_report_payload(l.property_id) || jsonb_build_object('link_expires_at', l.expires_at)
  from property_report_links l
  where l.token = p_token
    and l.expires_at > now();
$$;

revoke all on function visit_report_by_token(text) from public;
grant execute on function visit_report_by_token(text) to anon, authenticated;

create or replace function signing_info(p_token text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'title', title,
    'expires_at', expires_at,
    'status', case
      when status = 'pendiente' and now() > expires_at then 'expirado'
      when status = 'pendiente' and failed_attempts >= 5 then 'bloqueado'
      else status end)
  from signing_requests where token = p_token;
$$;

create or replace function portal_token_status(p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  t client_portal_tokens;
  c clients;
  tr client_tramites;
  docs jsonb;
  office_docs jsonb;
begin
  select * into t from client_portal_tokens where token = p_token;
  if not found then
    return jsonb_build_object('status', 'invalido');
  end if;
  if not t.active then
    return jsonb_build_object('status', 'desactivado');
  end if;
  if now() > t.expires_at then
    return jsonb_build_object('status', 'expirado');
  end if;

  select * into c from clients where id = t.client_id;
  select * into tr from client_tramites where client_id = t.client_id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', d.id,
    'doc_type', d.doc_type,
    'file_kind', d.file_kind,
    'review_status', d.review_status,
    'review_notes', d.review_notes,
    'extracted_data', d.extracted_data,
    'qr_validated', d.qr_validated,
    'client_confirmed', d.client_confirmed,
    'captured_at', d.captured_at
  ) order by d.captured_at desc), '[]'::jsonb)
  into docs
  from client_documents d
  where d.client_id = t.client_id and d.source = 'client_portal';

  select coalesce(jsonb_agg(jsonb_build_object('doc_type', d.doc_type, 'captured_at', d.captured_at) order by d.captured_at desc), '[]'::jsonb)
  into office_docs
  from client_documents d
  where d.client_id = t.client_id and d.source = 'admin_capture';

  return jsonb_build_object(
    'status', 'activo',
    'expires_at', t.expires_at,
    'client_name', split_part(c.name, ' ', 1),
    'client_type', c.type,
    'financiamiento', c.financiamiento,
    'tramite', case when tr.client_id is null then null else jsonb_build_object(
      'stage', tr.stage,
      'note', tr.note,
      'requested_docs', to_jsonb(tr.requested_docs),
      'updated_at', tr.updated_at
    ) end,
    'documents', docs,
    'office_documents', office_docs
  );
end;
$$;

create or replace function client_intake_status(p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  l client_intake_links;
begin
  select * into l from client_intake_links where token = p_token;
  if not found then return jsonb_build_object('status', 'invalido'); end if;
  if l.revoked_at is not null then return jsonb_build_object('status', 'revocado'); end if;
  if l.submitted_at is not null then return jsonb_build_object('status', 'usado'); end if;
  if now() > l.expires_at then return jsonb_build_object('status', 'expirado'); end if;
  return jsonb_build_object(
    'status', 'activo', 'type', l.type, 'advisor_id', l.advisor_id, 'expires_at', l.expires_at,
    -- El contacto del asesor que mandó el enlace (para «avísale por WhatsApp» al terminar): quien tiene el enlace lo recibe aquí,
    -- porque el público ya no puede leer el teléfono directo de la tabla de asesores (migración 0120).
    'advisor', (select to_jsonb(x) from (select a.id, a.name, a.photo_url, a.phone, a.whatsapp from advisors a where a.id = l.advisor_id and a.active = true) x));
end;
$$;

revoke all on function portal_token_status(text) from public;
grant execute on function portal_token_status(text) to anon, authenticated;
revoke all on function client_intake_status(text) from public;
grant execute on function client_intake_status(text) to anon, authenticated;

-- ─────────────────────────────────────────────
-- Un secreto distinto por función programada (2026-11-25)
-- Las 12 funciones de Edge que dispara la base (pg_cron y los triggers vía pg_net) compartían UN secreto en el encabezado
-- `x-cron-secret`: si se filtraba el de una llamada, servía para disparar cualquiera. Ahora cada función recibe el suyo, derivado del
-- secreto maestro (Vault `agenda_cron_secret`, que sigue siendo el mismo CRON_SECRET de las funciones):
--     secreto de la función = HMAC-SHA256(llave = secreto maestro, mensaje = nombre de la función), en hexadecimal.
-- El maestro ya no viaja en ninguna llamada y el de una función no sirve para otra. No hay secretos nuevos que sembrar.
-- · cron_secret_for('<función>') calcula ese valor (solo lo ejecutan los roles internos de la base, nunca el público).
-- · Los trabajos de pg_cron y las funciones de trigger que mandaban el secreto maestro se reescriben para mandar el de su función. Se
--   toma el nombre de la función de la propia URL (`/functions/v1/<nombre>`); lo que no tenga exactamente una, no se toca.
-- · Las funciones de Edge aceptan los dos secretos mientras CRON_ACCEPT_SHARED_SECRET no valga «false» (ver
--   supabase/functions/_shared/cronAuth.js): desplegar primero las funciones, aplicar esta migración y, cuando todo funcione, apagar
--   la transición con `supabase secrets set CRON_ACCEPT_SHARED_SECRET=false`.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

create or replace function cron_secret_for(p_function text)
returns text
language sql
stable
security definer
set search_path = public, extensions
as $$
  select encode(extensions.hmac(convert_to(p_function, 'UTF8'), convert_to(s.decrypted_secret, 'UTF8'), 'sha256'), 'hex')
  from vault.decrypted_secrets s
  where s.name = 'agenda_cron_secret';
$$;

revoke all on function cron_secret_for(text) from public, anon, authenticated;

do $$
declare
  shared constant text := '(select decrypted_secret from vault.decrypted_secrets where name = ''agenda_cron_secret'')';
  f record;
  j record;
  fns text[];
begin
  -- Funciones de trigger (aviso de mensajes, de prospectos sin atender, de visitas, del portal, del registro…).
  for f in
    select p.oid, pg_get_functiondef(p.oid) as def
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prokind = 'f' and p.prosrc like '%agenda_cron_secret%'
  loop
    select array_agg(distinct m[1]) into fns from regexp_matches(f.def, '/functions/v1/([a-z0-9-]+)', 'g') as m;
    if fns is not null and cardinality(fns) = 1 and position(shared in f.def) > 0 then
      execute replace(f.def, shared, format('cron_secret_for(%L)', fns[1]));
    end if;
  end loop;

  -- Trabajos programados de pg_cron.
  for j in select jobname, schedule, command from cron.job where jobname is not null and command like '%agenda_cron_secret%' loop
    select array_agg(distinct m[1]) into fns from regexp_matches(j.command, '/functions/v1/([a-z0-9-]+)', 'g') as m;
    if fns is not null and cardinality(fns) = 1 and position(shared in j.command) > 0 then
      perform cron.schedule(j.jobname, j.schedule, replace(j.command, shared, format('cron_secret_for(%L)', fns[1])));
    end if;
  end loop;
end $$;

-- ─────────────────────────────────────────────
-- La papelería de los clientes dura 3 años (2026-11-25)
-- Regla del negocio: los documentos de un cliente (INE, CURP, comprobantes, constancia fiscal, acta, expedientes de avalúo) se
-- conservan 3 años y después se depuran. Los 3 años se cuentan desde la ÚLTIMA ACTIVIDAD con ese cliente: lo más reciente entre
-- que se dio de alta o se editó, el último documento capturado, el último movimiento de su trámite y su última cita en la Agenda.
-- Mientras haya actividad la papelería no vence; un cliente que lleva 3 años sin movimiento sí.
-- · papeleria_retention(): el plazo (3 años) en un solo lugar.
-- · papeleria_vencida(): los documentos que ya cumplieron el plazo (solo la service role y quien tiene el apartado Roles).
-- · papeleria_resumen(): cuántos hay y qué pasó en la última corrida (para la tarjeta de Roles y accesos).
-- · retention_purge_log: bitácora de cada corrida de la depuración.
-- · La función de Edge `depurar-papeleria` corre el día 1 de cada mes (pg_cron). POR OMISIÓN ES UN SIMULACRO: solo cuenta y registra lo
--   que borraría. Borra de verdad únicamente con `supabase secrets set RETENTION_PURGE_ENABLED=true`.
-- No se borra nada más que archivos y filas de documentos; el cliente, sus ventas y su historial no se tocan.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

create or replace function papeleria_retention()
returns interval
language sql
immutable
as $$ select interval '3 years' $$;

create table if not exists retention_purge_log (
  id uuid primary key default gen_random_uuid(),
  ran_at timestamptz not null default now(),
  dry_run boolean not null,
  documents_due integer not null default 0,
  documents_deleted integer not null default 0,
  files_failed integer not null default 0,
  detail jsonb
);

alter table retention_purge_log enable row level security;

drop policy if exists "Rol con apartado roles lee retention_purge_log" on retention_purge_log;
create policy "Rol con apartado roles lee retention_purge_log" on retention_purge_log for select
  using (has_admin_section('roles'));

-- Última actividad con un cliente.
create or replace function _client_last_activity(p_client_id uuid)
returns timestamptz
language sql
stable
security definer
set search_path = public
as $$
  select greatest(
    c.created_at,
    c.updated_at,
    (select max(d.captured_at) from client_documents d where d.client_id = c.id),
    (select t.updated_at from client_tramites t where t.client_id = c.id),
    (select max(a.fecha)::timestamptz from agenda_citas a where a.client_id = c.id)
  )
  from clients c
  where c.id = p_client_id;
$$;

revoke all on function _client_last_activity(uuid) from public, anon, authenticated;

create or replace function papeleria_vencida()
returns table (kind text, id uuid, client_id uuid, bucket text, file_path text, last_activity timestamptz)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if coalesce(auth.role(), current_user) not in ('service_role', 'postgres') and not has_admin_section('roles') then
    raise exception 'Sin acceso' using errcode = '42501';
  end if;

  return query
  select 'documento'::text, d.id, d.client_id, 'client-documents'::text, d.file_path, _client_last_activity(d.client_id)
  from client_documents d
  where _client_last_activity(d.client_id) < now() - papeleria_retention()
  union all
  -- Expedientes de avalúo de la Agenda: con cliente, cuenta su actividad; sin cliente, la fecha de la cita (o de la subida).
  select 'expediente'::text, e.id, a.client_id, 'agenda-expedientes'::text, e.file_path,
         case when a.client_id is not null then greatest(_client_last_activity(a.client_id), a.fecha::timestamptz) else greatest(e.created_at, a.fecha::timestamptz) end
  from agenda_expedientes e
  join agenda_citas a on a.id = e.cita_id
  where case when a.client_id is not null then greatest(_client_last_activity(a.client_id), a.fecha::timestamptz) else greatest(e.created_at, a.fecha::timestamptz) end
        < now() - papeleria_retention();
end;
$$;

revoke all on function papeleria_vencida() from public, anon;
grant execute on function papeleria_vencida() to authenticated, service_role;

create or replace function papeleria_resumen()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  due record;
  last_run retention_purge_log;
begin
  if not has_admin_section('roles') then
    raise exception 'Sin acceso' using errcode = '42501';
  end if;
  select count(*) as documents, count(distinct v.client_id) as clients, min(v.last_activity) as oldest into due from papeleria_vencida() v;
  select * into last_run from retention_purge_log order by ran_at desc limit 1;
  return jsonb_build_object(
    'retention_years', 3,
    'documents', due.documents,
    'clients', due.clients,
    'oldest_activity', due.oldest,
    'last_run', case when last_run.id is null then null else jsonb_build_object(
      'ran_at', last_run.ran_at, 'dry_run', last_run.dry_run, 'documents_due', last_run.documents_due,
      'documents_deleted', last_run.documents_deleted, 'files_failed', last_run.files_failed) end
  );
end;
$$;

revoke all on function papeleria_resumen() from public, anon;
grant execute on function papeleria_resumen() to authenticated;

-- Corrida mensual (día 1, 09:00 UTC). El secreto es el de SU función (migración 0124).
select cron.schedule(
  'depurar-papeleria',
  '0 9 1 * *',
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/depurar-papeleria',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'publishable_key'),
      'x-cron-secret', cron_secret_for('depurar-papeleria')
    ),
    body := '{}'::jsonb
  );
  $$
);

-- ─────────────────────────────────────────────
-- Vistas por IP, límites de tamaño en mensajes, novedades sin la llave maestra y conteos sin vendidas (2026-11-26)
-- · record_property_view contaba cualquier visitor_id inventado: con un script se inflaba el «N personas la vieron» y las vistas del
--   informe al vendedor. Ahora cada vista nueva guarda la huella de la IP (sin la IP) y una misma IP no puede sumar más de 40 vistas
--   nuevas por hora. Lo que pase del tope simplemente no se anota (la ficha sigue funcionando y devuelve el conteo).
-- · contact_messages aceptaba nombre, mensaje y `details` de cualquier tamaño y un `channel` cualquiera de quien llamara a la API: un bot
--   podía guardar megabytes por envío. Límites: nombre 200, correo 254, teléfono 40, mensaje 5,000 caracteres, `details` 16 KB y channel
--   en minúsculas/guion bajo de hasta 30. Es NOT VALID a propósito: vale para lo que se escriba de ahora en adelante, no revisa lo viejo.
-- · El flujo de GitHub «Novedades» guardaba la llave service_role (acceso total a la base) solo para insertar una fila. Ahora llama a
--   registrar_novedad(token, …), que solo inserta en site_updates y solo con el secreto `novedades_token` de Vault (ver
--   .github/workflows/log-site-update.yml). Una filtración de ese token ya no abre la base: lo máximo es escribir una novedad.
-- · public_type_counts (conteos del inicio y del menú) contaba también las propiedades vendidas como si estuvieran a la venta.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

-- ── Vistas por IP ──
alter table property_views add column if not exists ip_hash text;
create index if not exists idx_property_views_ip on property_views(ip_hash, created_at desc);

create or replace function record_property_view(p_property_id uuid, p_visitor_id uuid, p_days int default 3)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ip text := request_client_ip();
  v_hash text := case when v_ip is null then null else md5('acl-views:' || v_ip) end;
begin
  if v_hash is null
     or (select count(*) from property_views where ip_hash = v_hash and created_at > now() - interval '1 hour') < 40 then
    insert into property_views (property_id, visitor_id, ip_hash)
    values (p_property_id, p_visitor_id, v_hash)
    on conflict (property_id, visitor_id, viewed_on) do nothing;
  end if;

  return (
    select count(distinct visitor_id)
    from property_views
    where property_id = p_property_id
      and viewed_on > current_date - p_days
  );
end;
$$;

revoke all on function record_property_view(uuid, uuid, int) from public;
grant execute on function record_property_view(uuid, uuid, int) to anon, authenticated;

-- ── Límites de tamaño en contact_messages ──
alter table contact_messages drop constraint if exists contact_messages_limits;
alter table contact_messages add constraint contact_messages_limits check (
  char_length(name) <= 200
  and char_length(email) <= 254
  and char_length(coalesce(phone, '')) <= 40
  and char_length(message) <= 5000
  and (details is null or pg_column_size(details) <= 16384)
  and channel ~ '^[a-z_]{1,30}$'
) not valid;

-- ── Novedades sin la llave maestra ──
-- Para activarlo: guardar en Vault un secreto largo y aleatorio llamado `novedades_token` (select vault.create_secret('<token>', 'novedades_token');)
-- y poner el mismo valor en el secreto NOVEDADES_TOKEN del repositorio de GitHub.
create or replace function registrar_novedad(p_token text, p_title text, p_body text, p_author text default null)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  expected text;
begin
  select decrypted_secret into expected from vault.decrypted_secrets where name = 'novedades_token';
  if expected is null or length(expected) < 20 or p_token is null or p_token <> expected then
    return jsonb_build_object('error', 'unauthorized');
  end if;
  if nullif(trim(coalesce(p_title, '')), '') is null or nullif(trim(coalesce(p_body, '')), '') is null then
    return jsonb_build_object('error', 'invalid');
  end if;
  insert into site_updates (title, body, created_by)
  values (left(trim(p_title), 300), left(trim(p_body), 10000), left(nullif(trim(coalesce(p_author, '')), ''), 100));
  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function registrar_novedad(text, text, text, text) from public;
grant execute on function registrar_novedad(text, text, text, text) to anon, authenticated;

-- ── Conteos del inicio y del menú sin las vendidas ──
create or replace function public_type_counts()
returns jsonb
language sql
stable
as $$
  select coalesce(jsonb_object_agg(type, n), '{}'::jsonb)
  from (select type, count(*)::int as n from properties where active and status <> 'vendida' group by type) t;
$$;

revoke all on function public_type_counts() from public;
grant execute on function public_type_counts() to anon, authenticated;
-- ─────────────────────────────────────────────
-- Derechos ARCO: consultar y borrar los datos de una persona (2026-11-25)
-- La ley mexicana (LFPDPPP) da a cada persona el derecho de Acceso, Rectificación, Cancelación y Oposición sobre sus datos. Hasta
-- hoy atender una solicitud era buscar a mano en 6 pantallas. Esta migración deja una herramienta para quien tenga el apartado `arco`
-- (se le da al rol Administrador; a otros roles desde Roles y accesos). La persona se identifica por teléfono (10 dígitos) o por
-- correo completo — nunca por nombre, para no mezclar a dos personas distintas.
--
-- · arco_buscar(consulta, registrar): ACCESO. Junta todo lo que hay de esa persona en mensajes de contacto, prospectos, alertas,
--   apartados, citas, visitas y clientes. Con `registrar = true` deja constancia (sin guardar el dato en claro).
-- · arco_cancelar(consulta, confirmar): CANCELACIÓN. Borra mensajes, prospectos (con sus etapas y contactos) y alertas; en citas,
--   visitas y apartados deja el registro pero quita nombre, teléfono y correo. NO toca a los CLIENTES: sus documentos se conservan
--   3 años por obligación (ver 0125) y se avisan como «retenidos». También quita el nombre del registro de actividad.
-- · arco_requests: constancia de cada solicitud atendida (qué tipo, cuándo, quién y cuántos registros), con la identificación
--   guardada solo como huella SHA-256. Rectificación y Oposición se atienden con las pantallas normales (editar / quitar la alerta).
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

update admin_roles
set sections = array_append(sections, 'arco')
where slug = 'admin' and not ('arco' = any(sections));

create table if not exists arco_requests (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  kind text not null check (kind in ('acceso', 'cancelacion')),
  subject_hash text not null,
  performed_by text,
  result jsonb not null default '{}'::jsonb
);

alter table arco_requests enable row level security;
revoke all on arco_requests from anon, authenticated;
grant select on arco_requests to authenticated;
drop policy if exists "Roles con apartado arco ven las solicitudes" on arco_requests;
create policy "Roles con apartado arco ven las solicitudes" on arco_requests for select to authenticated
  using (has_admin_section('arco'));

-- Una sola identificación: correo completo o teléfono con al menos 10 dígitos (se comparan los últimos 10).
create or replace function arco_parse(p_query text, out o_email text, out o_phone text)
language plpgsql
immutable
as $$
declare
  q text := btrim(coalesce(p_query, ''));
  digits text;
begin
  if q ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    o_email := lower(q);
  else
    digits := regexp_replace(q, '\D', '', 'g');
    if length(digits) >= 10 then
      o_phone := right(digits, 10);
    else
      raise exception 'Escribe el correo completo o el teléfono a 10 dígitos de la persona' using errcode = '22023';
    end if;
  end if;
end;
$$;

-- Condición SQL «esta fila es de esa persona» para una tabla con columnas de correo y/o teléfono.
create or replace function arco_cond(p_ecol text, p_pcol text, p_email text, p_phone text)
returns text
language sql
immutable
as $$
  select coalesce(nullif(concat_ws(' or ',
    case when p_ecol is not null and p_email is not null then format('lower(btrim(%I)) = %L', p_ecol, p_email) end,
    case when p_pcol is not null and p_phone is not null
      then format('right(regexp_replace(coalesce(%I, ''''), ''\D'', '''', ''g''), 10) = %L', p_pcol, p_phone) end
  ), ''), 'false')
$$;

-- Las fuentes de datos personales: tabla, columna de correo, de teléfono, qué hacer al cancelar y, si se anonimiza, qué columnas.
create or replace function arco_sources()
returns table (tbl text, ecol text, pcol text, act text, scrub text)
language sql
immutable
as $$
  select * from (values
    ('agenda_citas',      'contact_email', 'contact_phone', 'scrub',    'contact_name = null, contact_phone = null, contact_email = null'),
    ('property_visits',   null,            'prospect_phone', 'scrub',   'prospect_name = null, prospect_phone = null'),
    ('property_holds',    null,            'buyer_phone',   'scrub',    'buyer_name = ''Anonimizado'', buyer_phone = null'),
    ('contact_messages',  'email',         'phone',         'delete',   null),
    ('prospectos',        'email',         'phone',         'delete',   null),
    ('property_alerts',   'email',         'phone',         'delete',   null),
    ('clients',           'email',         'phone',         'retain',   null)
  ) as s(tbl, ecol, pcol, act, scrub)
$$;

create or replace function arco_guard()
returns void
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if coalesce(auth.role(), current_user) not in ('service_role', 'postgres') and not has_admin_section('arco') then
    raise exception 'No tienes acceso a esta herramienta' using errcode = '42501';
  end if;
end;
$$;

create or replace function arco_actor()
returns text
language sql
stable
as $$ select coalesce(nullif(auth.jwt() ->> 'email', ''), current_user) $$;

create or replace function arco_buscar(p_query text, p_registrar boolean default false)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  e text;
  p text;
  s record;
  cond text;
  rows_json jsonb;
  result jsonb := '{}'::jsonb;
  counts jsonb := '{}'::jsonb;
begin
  perform arco_guard();
  select o_email, o_phone into e, p from arco_parse(p_query);

  for s in select * from arco_sources() loop
    cond := arco_cond(s.ecol, s.pcol, e, p);
    if s.tbl = 'agenda_citas' then
      cond := cond
        || format(' or prospecto_id in (select id from prospectos where %s)', arco_cond('email', 'phone', e, p))
        || format(' or message_id in (select id from contact_messages where %s)', arco_cond('email', 'phone', e, p));
    end if;
    -- A los clientes nunca se les exporta la contraseña del portal ni el NSS: son del cliente, no se reparten por esta vía.
    execute format(
      'select coalesce(jsonb_agg(to_jsonb(t) %s), ''[]''::jsonb) from %I t where %s',
      case when s.tbl = 'clients' then '- ''contrasena_portal'' - ''nss''' else '' end, s.tbl, cond
    ) into rows_json;
    result := result || jsonb_build_object(s.tbl, jsonb_build_object('accion', s.act, 'filas', rows_json));
    counts := counts || jsonb_build_object(s.tbl, jsonb_array_length(rows_json));
  end loop;

  if p_registrar then
    insert into arco_requests (kind, subject_hash, performed_by, result)
    values ('acceso', encode(sha256(convert_to(coalesce(e, p), 'utf8')), 'hex'), arco_actor(), counts);
  end if;
  return result;
end;
$$;

create or replace function arco_cancelar(p_query text, p_confirmar boolean default false)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  e text;
  p text;
  s record;
  cond text;
  ids text[];
  counts jsonb := '{}'::jsonb;
begin
  perform arco_guard();
  if p_confirmar is not true then
    raise exception 'Falta confirmar la cancelación' using errcode = '22023';
  end if;
  select o_email, o_phone into e, p from arco_parse(p_query);

  -- Primero lo que cuelga de otras filas (citas), después las filas que se borran, para poder seguir el enlace a su dueño.
  for s in select * from arco_sources() loop
    cond := arco_cond(s.ecol, s.pcol, e, p);
    if s.tbl = 'agenda_citas' then
      cond := cond
        || format(' or prospecto_id in (select id from prospectos where %s)', arco_cond('email', 'phone', e, p))
        || format(' or message_id in (select id from contact_messages where %s)', arco_cond('email', 'phone', e, p));
    end if;

    if s.act = 'delete' then
      execute format('with d as (delete from %I where %s returning id) select coalesce(array_agg(id::text), ''{}'') from d', s.tbl, cond) into ids;
    elsif s.act = 'scrub' then
      execute format('with u as (update %I set %s where %s returning id) select coalesce(array_agg(id::text), ''{}'') from u', s.tbl, s.scrub, cond) into ids;
    else
      execute format('select coalesce(array_agg(id::text), ''{}'') from %I where %s', s.tbl, cond) into ids;
    end if;

    counts := counts || jsonb_build_object(case when s.act = 'retain' then 'retenidos' else s.tbl end, coalesce(array_length(ids, 1), 0));
    -- El registro de actividad guarda el nombre de la persona como etiqueta: se quita de las filas que acabamos de borrar o anonimizar.
    if s.act <> 'retain' and coalesce(array_length(ids, 1), 0) > 0 then
      update audit_log set label = null where table_name = s.tbl and row_id = any(ids);
    end if;
  end loop;

  insert into arco_requests (kind, subject_hash, performed_by, result)
  values ('cancelacion', encode(sha256(convert_to(coalesce(e, p), 'utf8')), 'hex'), arco_actor(), counts);
  return counts;
end;
$$;

revoke execute on function arco_parse(text), arco_cond(text, text, text, text), arco_sources(), arco_guard(), arco_actor() from public, anon, authenticated;
revoke execute on function arco_buscar(text, boolean), arco_cancelar(text, boolean) from public, anon;
grant execute on function arco_buscar(text, boolean), arco_cancelar(text, boolean) to authenticated;
-- ─────────────────────────────────────────────
-- Estatus «rentada» para las propiedades en renta (2026-11-26)
-- Una propiedad rentada solo podía marcarse «vendida», y eso la metía en las cifras de ventas. Ahora hay un estatus propio:
-- · `rentada` se agrega a los estatus permitidos. NO cuenta como venta (ventas y «vendidas en N días» siguen siendo solo `vendida`).
-- · Como una vendida, ya no se ofrece en el listado por omisión, no cuenta como «disponible» en el inicio y el menú, y no se puede
--   pedir ni agendar visita (book_visit, request_visit y get_visit_slots la rechazan igual que a una vendida).
-- «En pausa» y «retirada» no necesitan estatus: se desactiva la propiedad (casilla «Activa») y deja de verse en el sitio.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

alter table properties drop constraint if exists properties_status_check;
alter table properties add constraint properties_status_check check (status in ('disponible', 'apartada', 'vendida', 'rentada'));

create or replace function public_type_counts()
returns jsonb
language sql
stable
as $$
  select coalesce(jsonb_object_agg(type, n), '{}'::jsonb)
  from (select type, count(*)::int as n from properties where active and status in ('disponible', 'apartada') group by type) t;
$$;

CREATE OR REPLACE FUNCTION public.book_visit(p_property_id uuid, p_fecha date, p_hora time without time zone, p_name text, p_email text, p_phone text, p_note text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  now_mx timestamp := (now() at time zone 'America/Mexico_City');
  headers json;
  client_ip text;
  digits text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  prop properties;
  candidate record;
  chosen uuid;
  chosen_adv advisors;
  free boolean;
  msg_id uuid;
  prospect_id uuid;
  cita agenda_citas;
  label text;
  fecha_txt text;
begin
  if coalesce(trim(p_name), '') = '' or length(trim(p_name)) > 120 then return jsonb_build_object('error', 'invalid_name'); end if;
  if coalesce(trim(p_email), '') !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' then return jsonb_build_object('error', 'invalid_email'); end if;
  if length(digits) < 10 or length(digits) > 15 then return jsonb_build_object('error', 'invalid_phone'); end if;
  if length(coalesce(p_note, '')) > 500 then return jsonb_build_object('error', 'invalid_note'); end if;
  if p_fecha is null or p_hora is null then return jsonb_build_object('error', 'invalid_slot'); end if;

  select * into prop from properties where id = p_property_id;
  if not found or not prop.active or prop.status in ('vendida', 'rentada') then
    return jsonb_build_object('error', 'property_unavailable');
  end if;

  -- Límite de abuso: 5 intentos por teléfono y 10 por IP en la última hora, y
  -- máximo 2 visitas futuras activas por teléfono (últimos 10 dígitos).
  headers := nullif(current_setting('request.headers', true), '')::json;
  client_ip := nullif(trim(split_part(coalesce(headers ->> 'x-forwarded-for', headers ->> 'cf-connecting-ip', ''), ',', 1)), '');

  if (select count(*) from visit_booking_attempts where phone_digits = right(digits, 10) and created_at > now() - interval '1 hour') >= 5
     or (client_ip is not null and (select count(*) from visit_booking_attempts a where a.ip = client_ip and a.created_at > now() - interval '1 hour') >= 10) then
    return jsonb_build_object('error', 'rate_limited');
  end if;
  insert into visit_booking_attempts (phone_digits, ip) values (right(digits, 10), client_ip);

  if (
    select count(*) from agenda_citas c
    where c.source = 'sitio' and c.status in ('confirmada', 'solicitada') and c.fecha >= now_mx::date
      and right(regexp_replace(coalesce(c.contact_phone, ''), '\D', '', 'g'), 10) = right(digits, 10)
  ) >= 2 then
    return jsonb_build_object('error', 'too_many_active');
  end if;

  -- Candado por asesor y día, siempre en el mismo orden (sin interbloqueos):
  -- dos reservas del mismo horario se forman en fila y la segunda ya ve la primera.
  for candidate in
    select a.id from property_advisors pa join advisors a on a.id = pa.advisor_id and a.active
    where pa.property_id = p_property_id order by a.id
  loop
    perform pg_advisory_xact_lock(hashtextextended(candidate.id::text || p_fecha::text, 0));
  end loop;

  -- Entre los asesores libres a esa hora, el de menos citas ese día (empate: menor id).
  for candidate in
    select a.id from property_advisors pa join advisors a on a.id = pa.advisor_id and a.active
    where pa.property_id = p_property_id order by a.id
  loop
    select exists (select 1 from visit_free_slots(candidate.id, p_fecha, p_fecha) f where f.hora = p_hora) into free;
    if free then
      if chosen is null or
         (select count(*) from agenda_citas c where c.advisor_id = candidate.id and c.fecha = p_fecha and c.status <> 'cancelada')
         < (select count(*) from agenda_citas c where c.advisor_id = chosen and c.fecha = p_fecha and c.status <> 'cancelada') then
        chosen := candidate.id;
      end if;
    end if;
  end loop;

  if chosen is null then return jsonb_build_object('error', 'slot_unavailable'); end if;
  select * into chosen_adv from advisors where id = chosen;

  label := case when prop.code is not null then trim(prop.title) || ' (' || prop.code || ')' else trim(prop.title) end;
  fecha_txt := to_char(p_fecha, 'DD/MM/YYYY');

  insert into contact_messages (name, email, phone, message, property_id, channel, details)
  values (
    trim(p_name), trim(p_email), trim(p_phone),
    'Visita agendada — ' || label || E'.\nFecha: ' || fecha_txt || ' a las ' || to_char(p_hora, 'HH24:MI')
      || case when coalesce(trim(p_note), '') <> '' then E'\nNota: ' || trim(p_note) else '' end,
    p_property_id, 'visita',
    jsonb_build_object('fecha', p_fecha, 'hora', to_char(p_hora, 'HH24:MI'), 'advisor_id', chosen)
  )
  returning id into msg_id;

  -- Fase 6: quien reserva ya es un prospecto (interesado, con seguimiento al día siguiente de la visita);
  -- si ya hay uno abierto con ese teléfono o correo se actualiza en vez de duplicarlo.
  prospect_id := visit_promote_prospect(p_property_id, chosen, trim(p_name), trim(p_phone), trim(p_email), p_fecha, p_hora, msg_id, p_note);

  insert into agenda_citas (
    advisor_id, property_id, titulo, fecha, hora, duracion_min, actividades, lugar,
    status, source, booking_token, contact_name, contact_phone, contact_email, message_id, prospecto_id
  )
  values (
    chosen, p_property_id, 'Visita: ' || label, p_fecha, p_hora,
    (select slot_minutes from advisor_visit_settings where advisor_id = chosen),
    nullif(trim(coalesce(p_note, '')), ''), prop.address,
    'confirmada', 'sitio', replace(gen_random_uuid()::text, '-', ''),
    trim(p_name), trim(p_phone), trim(p_email), msg_id, prospect_id
  )
  returning * into cita;

  return jsonb_build_object(
    'ok', true,
    'token', cita.booking_token,
    'fecha', cita.fecha,
    'hora', to_char(cita.hora, 'HH24:MI'),
    'duracion_min', cita.duracion_min,
    'advisor', jsonb_build_object('id', chosen_adv.id, 'name', chosen_adv.name, 'phone', chosen_adv.phone, 'whatsapp', chosen_adv.whatsapp, 'photo_url', chosen_adv.photo_url),
    'property', jsonb_build_object('id', prop.id, 'title', prop.title, 'code', prop.code, 'address', prop.address)
  );
end;
$function$;

CREATE OR REPLACE FUNCTION public.get_visit_slots(p_property_id uuid, p_from date DEFAULT NULL::date, p_days integer DEFAULT 14)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  prop properties;
  today date := (now() at time zone 'America/Mexico_City')::date;
  d_from date;
  d_to date;
  result jsonb;
begin
  select * into prop from properties where id = p_property_id;
  if not found or not prop.active or prop.status in ('vendida', 'rentada') then
    return jsonb_build_object('slots', '[]'::jsonb);
  end if;

  d_from := greatest(coalesce(p_from, today), today);
  d_to := d_from + greatest(least(coalesce(p_days, 14), 60), 1);

  select coalesce(jsonb_agg(jsonb_build_object('fecha', x.fecha, 'hora', to_char(x.hora, 'HH24:MI'), 'advisors', x.advisors) order by x.fecha, x.hora), '[]'::jsonb)
  into result
  from (
    select f.fecha, f.hora,
           jsonb_agg(jsonb_build_object('id', a.id, 'name', a.name, 'photo_url', a.photo_url) order by a.name, a.id) as advisors
    from property_advisors pa
    join advisors a on a.id = pa.advisor_id and a.active
    cross join lateral visit_free_slots(a.id, d_from, d_to) f
    where pa.property_id = p_property_id
    group by f.fecha, f.hora
  ) x;

  return jsonb_build_object('slots', result);
end;
$function$;

CREATE OR REPLACE FUNCTION public.request_visit(p_property_id uuid, p_fecha date, p_hora time without time zone, p_name text, p_email text, p_phone text, p_note text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  now_mx timestamp := (now() at time zone 'America/Mexico_City');
  headers json;
  client_ip text;
  digits text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  prop properties;
  msg_id uuid;
  prospect_id uuid;
  cita agenda_citas;
  label text;
begin
  if coalesce(trim(p_name), '') = '' or length(trim(p_name)) > 120 then return jsonb_build_object('error', 'invalid_name'); end if;
  if coalesce(trim(p_email), '') !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' then return jsonb_build_object('error', 'invalid_email'); end if;
  if length(digits) < 10 or length(digits) > 15 then return jsonb_build_object('error', 'invalid_phone'); end if;
  if length(coalesce(p_note, '')) > 500 then return jsonb_build_object('error', 'invalid_note'); end if;
  if p_fecha is null or p_hora is null or (p_fecha + p_hora) < now_mx + interval '1 hour' or p_fecha > now_mx::date + 90 then
    return jsonb_build_object('error', 'invalid_slot');
  end if;

  select * into prop from properties where id = p_property_id;
  if not found or not prop.active or prop.status in ('vendida', 'rentada') then
    return jsonb_build_object('error', 'property_unavailable');
  end if;

  -- Mismo límite de abuso que book_visit: 5 intentos por teléfono y 10 por IP por hora.
  headers := nullif(current_setting('request.headers', true), '')::json;
  client_ip := nullif(trim(split_part(coalesce(headers ->> 'x-forwarded-for', headers ->> 'cf-connecting-ip', ''), ',', 1)), '');

  if (select count(*) from visit_booking_attempts where phone_digits = right(digits, 10) and created_at > now() - interval '1 hour') >= 5
     or (client_ip is not null and (select count(*) from visit_booking_attempts a where a.ip = client_ip and a.created_at > now() - interval '1 hour') >= 10) then
    return jsonb_build_object('error', 'rate_limited');
  end if;
  insert into visit_booking_attempts (phone_digits, ip) values (right(digits, 10), client_ip);

  if (
    select count(*) from agenda_citas c
    where c.source = 'sitio' and c.status in ('confirmada', 'solicitada') and c.fecha >= now_mx::date
      and right(regexp_replace(coalesce(c.contact_phone, ''), '\D', '', 'g'), 10) = right(digits, 10)
  ) >= 2 then
    return jsonb_build_object('error', 'too_many_active');
  end if;

  label := case when prop.code is not null then trim(prop.title) || ' (' || prop.code || ')' else trim(prop.title) end;

  insert into contact_messages (name, email, phone, message, property_id, channel, details)
  values (
    trim(p_name), trim(p_email), trim(p_phone),
    'Solicitud de visita sin asesor — ' || label || E'.\nFecha preferida: ' || to_char(p_fecha, 'DD/MM/YYYY') || ' a las ' || to_char(p_hora, 'HH24:MI')
      || case when coalesce(trim(p_note), '') <> '' then E'\nNota: ' || trim(p_note) else '' end
      || E'\nEstá en la Agenda de todos hasta que un asesor la tome.',
    p_property_id, 'visita_solicitud',
    jsonb_build_object('fecha', p_fecha, 'hora', to_char(p_hora, 'HH24:MI'), 'sin_asesor', true)
  )
  returning id into msg_id;

  prospect_id := visit_promote_prospect(p_property_id, null, trim(p_name), trim(p_phone), trim(p_email), p_fecha, p_hora, msg_id, p_note, true);

  insert into agenda_citas (
    advisor_id, property_id, titulo, fecha, hora, actividades, lugar,
    status, source, booking_token, contact_name, contact_phone, contact_email, message_id, prospecto_id
  )
  values (
    null, p_property_id, 'Visita: ' || label, p_fecha, p_hora,
    nullif(trim(coalesce(p_note, '')), ''), prop.address,
    'solicitada', 'sitio', replace(gen_random_uuid()::text, '-', ''),
    trim(p_name), trim(p_phone), trim(p_email), msg_id, prospect_id
  )
  returning * into cita;

  return jsonb_build_object(
    'ok', true,
    'token', cita.booking_token,
    'fecha', cita.fecha,
    'hora', to_char(cita.hora, 'HH24:MI'),
    'property', jsonb_build_object('id', prop.id, 'title', prop.title, 'code', prop.code, 'address', prop.address)
  );
end;
$function$;
-- ─────────────────────────────────────────────
-- Depuración de datos personales: chats, mensajes, prospectos y contratos (2026-11-26)
-- Reglas del negocio (decididas por el dueño):
--   · chats        1 semana   — chat_rate_limits: lo único que el chat guarda (sesión y huella de la IP; el texto de la conversación no se guarda).
--   · mensajes     1 semana   — contact_messages (los del formulario de contacto, atendidos o no).
--   · prospectos   1 mes      — prospectos, contado desde su ÚLTIMA ACTIVIDAD (alta, edición, contacto, cambio de etapa). Un prospecto con un
--                               seguimiento programado a futuro no vence mientras esa fecha no pase.
--   · contratos    6 meses    — signing_requests (documento enviado a firma, su firma, IP y huella), contados desde lo más reciente entre
--                               que se creó, se firmó o se selló.
-- Cada día corre `depurar_datos()` (pg_cron). Los chats se borran de una vez (es solo bitácora de límites); las otras tres reglas
-- ARRANCAN COMO SIMULACRO: cuentan y registran lo que borrarían, sin borrar. Se activan una por una desde la tarjeta «Depuración de
-- datos» de Roles y accesos (o con datos_activar) cuando se revisó el simulacro.
-- Al borrar se quita también el nombre del registro de actividad (audit_log). Las citas y visitas conservan su historial: para quitar
-- los datos de una persona concreta está la herramienta de Derechos ARCO (0127).
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

create table if not exists retention_rules (
  kind text primary key check (kind in ('chats', 'mensajes', 'prospectos', 'contratos')),
  retention interval not null check (retention >= interval '1 day'),
  enabled boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by text
);

insert into retention_rules (kind, retention, enabled) values
  ('chats', interval '7 days', true),
  ('mensajes', interval '7 days', false),
  ('prospectos', interval '1 month', false),
  ('contratos', interval '6 months', false)
on conflict (kind) do nothing;

create table if not exists datos_purge_log (
  id uuid primary key default gen_random_uuid(),
  ran_at timestamptz not null default now(),
  kind text not null,
  dry_run boolean not null,
  due integer not null default 0,
  deleted integer not null default 0
);
create index if not exists idx_datos_purge_log_ran on datos_purge_log(ran_at desc);

alter table retention_rules enable row level security;
alter table datos_purge_log enable row level security;
revoke all on retention_rules, datos_purge_log from anon, authenticated;
grant select on retention_rules, datos_purge_log to authenticated;
drop policy if exists "Rol con apartado roles lee retention_rules" on retention_rules;
create policy "Rol con apartado roles lee retention_rules" on retention_rules for select to authenticated using (has_admin_section('roles'));
drop policy if exists "Rol con apartado roles lee datos_purge_log" on datos_purge_log;
create policy "Rol con apartado roles lee datos_purge_log" on datos_purge_log for select to authenticated using (has_admin_section('roles'));

-- Los ids (como texto) de lo que ya cumplió su plazo en cada regla.
create or replace function datos_vencidos(p_kind text)
returns table (id text)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  r interval;
begin
  select retention into r from retention_rules where kind = p_kind;
  if r is null then return; end if;

  if p_kind = 'chats' then
    return query select c.id::text from chat_rate_limits c where c.created_at < now() - r;
  elsif p_kind = 'mensajes' then
    return query select m.id::text from contact_messages m where m.created_at < now() - r;
  elsif p_kind = 'prospectos' then
    return query
      select p.id::text
      from prospectos p
      where greatest(
              p.created_at, p.updated_at, p.last_contact_at,
              (select max(e.at) from prospecto_etapas e where e.prospecto_id = p.id),
              (select max(k.at) from prospecto_contactos k where k.prospecto_id = p.id)
            ) < now() - r
        and (p.next_followup_at is null or p.next_followup_at < current_date);
  elsif p_kind = 'contratos' then
    return query
      select s.id::text
      from signing_requests s
      where greatest(s.created_at, s.signed_at, s.sealed_at, s.fingerprint_at) < now() - r;
  end if;
end;
$$;

revoke all on function datos_vencidos(text) from public, anon, authenticated;

create or replace function datos_borrar(p_kind text, p_ids text[])
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  n integer := 0;
  tbl text;
begin
  if coalesce(array_length(p_ids, 1), 0) = 0 then return 0; end if;
  if p_kind = 'chats' then
    delete from chat_rate_limits where id::text = any(p_ids);
    get diagnostics n = row_count;
    return n;
  elsif p_kind = 'mensajes' then
    delete from contact_messages where id::text = any(p_ids);
    tbl := 'contact_messages';
  elsif p_kind = 'prospectos' then
    delete from prospectos where id::text = any(p_ids);
    tbl := 'prospectos';
  elsif p_kind = 'contratos' then
    delete from signing_requests where id::text = any(p_ids);
    tbl := 'signing_requests';
  else
    return 0;
  end if;
  get diagnostics n = row_count;
  -- El registro de actividad guarda el nombre como etiqueta: se quita de lo que se borró.
  update audit_log set label = null where table_name = tbl and row_id = any(p_ids);
  return n;
end;
$$;

revoke all on function datos_borrar(text, text[]) from public, anon, authenticated;

-- La corrida diaria. Solo la service role (o el dueño de la base, desde pg_cron).
create or replace function depurar_datos()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  rule retention_rules;
  ids text[];
  due integer;
  deleted integer;
  result jsonb := '{}'::jsonb;
begin
  if coalesce(auth.role(), current_user) not in ('service_role', 'postgres') then
    raise exception 'Sin acceso' using errcode = '42501';
  end if;

  for rule in select * from retention_rules order by kind loop
    select coalesce(array_agg(v.id), '{}') into ids from datos_vencidos(rule.kind) v;
    due := coalesce(array_length(ids, 1), 0);
    deleted := case when rule.enabled then datos_borrar(rule.kind, ids) else 0 end;
    insert into datos_purge_log (kind, dry_run, due, deleted) values (rule.kind, not rule.enabled, due, deleted);
    result := result || jsonb_build_object(rule.kind, jsonb_build_object('due', due, 'deleted', deleted, 'dry_run', not rule.enabled));
  end loop;

  -- La bitácora de corridas no crece sin fin: se queda un año.
  delete from datos_purge_log where ran_at < now() - interval '1 year';
  return result;
end;
$$;

revoke all on function depurar_datos() from public, anon, authenticated;
grant execute on function depurar_datos() to service_role;

-- Resumen para la tarjeta de Roles y accesos.
create or replace function datos_resumen()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  rule retention_rules;
  last_run datos_purge_log;
  due integer;
  result jsonb := '[]'::jsonb;
begin
  if not has_admin_section('roles') then
    raise exception 'Sin acceso' using errcode = '42501';
  end if;
  for rule in select * from retention_rules order by kind loop
    select count(*) into due from datos_vencidos(rule.kind);
    select * into last_run from datos_purge_log where kind = rule.kind order by ran_at desc limit 1;
    result := result || jsonb_build_object(
      'kind', rule.kind,
      'retention', rule.retention::text,
      'enabled', rule.enabled,
      'due', due,
      'last_run', case when last_run.id is null then null else jsonb_build_object(
        'ran_at', last_run.ran_at, 'dry_run', last_run.dry_run, 'due', last_run.due, 'deleted', last_run.deleted) end
    );
  end loop;
  return result;
end;
$$;

revoke all on function datos_resumen() from public, anon;
grant execute on function datos_resumen() to authenticated;

-- Activar o apagar el borrado de una regla (de simulacro a real y de regreso).
create or replace function datos_activar(p_kind text, p_enabled boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not has_admin_section('roles') then
    raise exception 'Sin acceso' using errcode = '42501';
  end if;
  update retention_rules set enabled = coalesce(p_enabled, false), updated_at = now(), updated_by = coalesce(nullif(auth.jwt() ->> 'email', ''), current_user)
  where kind = p_kind;
  if not found then
    raise exception 'Regla desconocida' using errcode = '22023';
  end if;
end;
$$;

revoke all on function datos_activar(text, boolean) from public, anon;
grant execute on function datos_activar(text, boolean) to authenticated;

-- Corrida diaria (07:30 UTC). Llama directo a la función de la base: no pasa por la red ni necesita secretos.
do $$
begin
  if exists (select 1 from cron.job where jobname = 'depurar-datos') then
    perform cron.unschedule('depurar-datos');
  end if;
  perform cron.schedule('depurar-datos', '30 7 * * *', 'select depurar_datos()');
end $$;
-- ─────────────────────────────────────────────
-- Las vistas de una ficha no cuentan al equipo ni a los robots (2026-11-26)
-- «N personas la vieron» (y las vistas del informe al vendedor) contaban también a los asesores enseñando la ficha con su sesión
-- iniciada y a los robots que ejecutan JavaScript (Googlebot, vistas previas de WhatsApp o Facebook, Lighthouse, navegadores sin
-- cabeza). Ahora record_property_view no anota la vista si quien llama tiene sesión del panel (rol `authenticated`) o si su
-- User-Agent es de un robot; igual devuelve el conteo, para que la ficha se vea igual.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

create or replace function request_user_agent()
returns text
language plpgsql
stable
as $$
declare
  headers json;
begin
  begin
    headers := nullif(current_setting('request.headers', true), '')::json;
  exception when others then
    return null;
  end;
  return headers ->> 'user-agent';
end;
$$;

create or replace function record_property_view(p_property_id uuid, p_visitor_id uuid, p_days int default 3)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ip text := request_client_ip();
  v_hash text := case when v_ip is null then null else md5('acl-views:' || v_ip) end;
  v_ua text := coalesce(request_user_agent(), '');
  v_counts boolean;
begin
  -- No cuenta: el equipo con sesión del panel y los robots (por su User-Agent).
  v_counts := coalesce(auth.role(), 'anon') <> 'authenticated'
              and v_ua !~* '(bot|crawl|spider|slurp|headless|lighthouse|facebookexternalhit|whatsapp|preview|python-requests|curl/|wget)';

  if v_counts and (v_hash is null
     or (select count(*) from property_views where ip_hash = v_hash and created_at > now() - interval '1 hour') < 40) then
    insert into property_views (property_id, visitor_id, ip_hash)
    values (p_property_id, p_visitor_id, v_hash)
    on conflict (property_id, visitor_id, viewed_on) do nothing;
  end if;

  return (
    select count(distinct visitor_id)
    from property_views
    where property_id = p_property_id
      and viewed_on > current_date - p_days
  );
end;
$$;

revoke all on function request_user_agent() from public;
grant execute on function record_property_view(uuid, uuid, int) to anon, authenticated;
-- ─────────────────────────────────────────────
-- Índices para lo que más se consulta (2026-11-26)
-- · properties: el listado público filtra por activa + estatus y ordena por fecha o precio; el panel ordena por fecha.
-- · contact_messages y prospectos: las listas del panel ordenan por fecha de creación (y las limpiezas diarias de 0129 las recorren).
-- · prospectos(phone): detección de duplicados y búsqueda por teléfono.
-- Son solo índices (no cambian datos); `if not exists` los hace re-ejecutables.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

create index if not exists idx_properties_active_status on properties(active, status);
create index if not exists idx_properties_price on properties(price);
create index if not exists idx_properties_created_at on properties(created_at desc);
create index if not exists idx_contact_messages_created_at on contact_messages(created_at desc);
create index if not exists idx_prospectos_created_at on prospectos(created_at desc);
create index if not exists idx_prospectos_phone on prospectos(phone);
-- ─────────────────────────────────────────────
-- `updated_at` de propiedades lo pone la base (2026-11-26)
-- Antes lo llenaba el navegador del asesor: cambios hechos por otro camino (marcar vendida, edición en lote, una función) no lo
-- actualizaban y «Actualizada el…», los informes y el orden por fecha quedaban viejos. Ahora un disparador lo fija a la hora de la base
-- en cada UPDATE (solo si la fila cambió de verdad).
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

create or replace function properties_touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  if to_jsonb(new) - 'updated_at' is distinct from to_jsonb(old) - 'updated_at' then
    new.updated_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists trg_properties_touch_updated_at on properties;
create trigger trg_properties_touch_updated_at
  before update on properties
  for each row execute function properties_touch_updated_at();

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

-- Una columna calculada todavía no trae su valor nuevo dentro de un disparador BEFORE: sin esto, `properties_touch_updated_at` (0132)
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

-- ─────────────────────────────────────────────
-- Propiedades: destacar a mano, papelera, archivar vendidas, propietario ligado y preguntas propias (2026-12-02)
-- Auditoría 455, 454, 412, 426 y 311.
-- · 455 `featured_at`: una propiedad «fijada» sale primero en las destacadas del inicio (las demás siguen eligiéndose solas).
-- · 454 `deleted_at`: borrar manda a la papelera (queda inactiva, así que el público no la ve) y se puede restaurar; el borrado
--   definitivo sigue existiendo, pero desde la papelera.
-- · 412 `archived_at` y la regla `property_archive_rule`: las vendidas con más de N días se archivan solas (inactivas, con marca). Viene
--   APAGADA: el equipo la activa cuando quiera. Un archivo no borra nada; se restaura desde el panel.
-- · 426 `property_owners`: el cliente vendedor ligado a la propiedad. Tabla aparte, solo para el personal: la API pública lee
--   `properties` completa y no debe saber quién es el dueño.
-- · 311 `faqs`: preguntas y respuestas propias de la propiedad (hasta 10), que la ficha suma a las que arma sola.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

alter table properties add column if not exists featured_at timestamptz;
alter table properties add column if not exists deleted_at timestamptz;
alter table properties add column if not exists archived_at timestamptz;
alter table properties add column if not exists faqs jsonb not null default '[]'::jsonb;

alter table properties drop constraint if exists properties_faqs_check;
alter table properties add constraint properties_faqs_check
  check (jsonb_typeof(faqs) = 'array' and jsonb_array_length(faqs) <= 10);

create index if not exists idx_properties_featured on properties (featured_at desc) where featured_at is not null;
create index if not exists idx_properties_deleted on properties (deleted_at) where deleted_at is not null;
create index if not exists idx_properties_archived on properties (archived_at) where archived_at is not null;

-- Propietario (cliente vendedor) de cada propiedad. Una propiedad, un propietario.
create table if not exists property_owners (
  property_id uuid primary key references properties(id) on delete cascade,
  client_id uuid not null references clients(id) on delete cascade,
  updated_at timestamptz not null default now()
);
create index if not exists idx_property_owners_client on property_owners (client_id);

alter table property_owners enable row level security;
revoke all on property_owners from anon;
drop policy if exists "Rol con apartado propiedades o clientes maneja property_owners" on property_owners;
create policy "Rol con apartado propiedades o clientes maneja property_owners" on property_owners for all to authenticated
  using (has_admin_section('propiedades') or has_admin_section('clientes'))
  with check (has_admin_section('propiedades') or has_admin_section('clientes'));

-- Regla de archivo automático de vendidas (una sola fila).
create table if not exists property_archive_rule (
  id boolean primary key default true check (id),
  enabled boolean not null default false,
  days integer not null default 180 check (days between 30 and 3650),
  updated_at timestamptz not null default now(),
  updated_by text
);
insert into property_archive_rule (id) values (true) on conflict (id) do nothing;

alter table property_archive_rule enable row level security;
revoke all on property_archive_rule from anon;
drop policy if exists "Rol con apartado propiedades maneja property_archive_rule" on property_archive_rule;
create policy "Rol con apartado propiedades maneja property_archive_rule" on property_archive_rule for all to authenticated
  using (has_admin_section('propiedades')) with check (has_admin_section('propiedades'));

-- Qué propiedades vendidas ya cumplieron el plazo (para el aviso «se archivarían N» y para la corrida).
-- La fecha es la de la venta registrada; sin venta registrada, la última vez que cambió la propiedad.
create or replace function ventas_por_archivar(p_days integer)
returns table (id uuid)
language sql
stable
security definer
set search_path = public
as $$
  select p.id
  from properties p
  left join ventas v on v.property_id = p.id
  where p.status = 'vendida'
    and p.active
    and p.deleted_at is null
    and coalesce(v.fecha_venta, p.updated_at::date) < (now() - make_interval(days => p_days))::date;
$$;

revoke all on function ventas_por_archivar(integer) from public, anon;
grant execute on function ventas_por_archivar(integer) to authenticated, service_role;

-- La corrida diaria: archiva (inactiva y marca) las vencidas, solo si la regla está encendida. Solo la service role o el dueño de la base.
create or replace function archivar_vendidas()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  rule property_archive_rule;
  n integer := 0;
begin
  if coalesce(auth.role(), current_user) not in ('service_role', 'postgres') then
    raise exception 'Sin acceso' using errcode = '42501';
  end if;
  select * into rule from property_archive_rule where id;
  if not found or not rule.enabled then
    return 0;
  end if;
  update properties set active = false, archived_at = now()
  where id in (select v.id from ventas_por_archivar(rule.days) v);
  get diagnostics n = row_count;
  return n;
end;
$$;

revoke all on function archivar_vendidas() from public, anon, authenticated;
grant execute on function archivar_vendidas() to service_role;

do $$
begin
  if exists (select 1 from cron.job where jobname = 'archivar-vendidas') then
    perform cron.unschedule('archivar-vendidas');
  end if;
  perform cron.schedule('archivar-vendidas', '10 8 * * *', 'select archivar_vendidas()');
end $$;

-- ─────────────────────────────────────────────
-- Conteo de propiedades por zona y nombres en inglés de amenidades y tipos (2026-12-02)
-- Auditoría 401 y 172.
-- · 401 `public_zone_counts()`: cuántas propiedades ofrecidas (activas, disponibles o apartadas) hay en cada zona y de cada tipo —
--   { zona: { casa: 2, nave_industrial: 1 } }— para el filtro («Senderos (4)»). Por tipo porque cada sección del sitio (propiedades,
--   naves, terrenos) lista solo los suyos y el número debe coincidir con lo que se ve. Es un conteo en la base: sin esto cada número
--   pediría el catálogo completo. Solo devuelve nombres de zona, tipos y totales, nada de las propiedades.
-- · 172 `label_en`: el nombre en inglés de cada amenidad y de cada tipo de propiedad que da de alta el equipo (los cuatro tipos de fábrica
--   ya se traducen en el sitio). Vacío = se muestra el nombre en español en inglés también.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

alter table amenities_catalog add column if not exists label_en text;
alter table property_types add column if not exists label_en text;

create or replace function public_zone_counts()
returns jsonb
language sql
stable
as $$
  select coalesce(jsonb_object_agg(zone, by_type), '{}'::jsonb)
  from (
    select zone, jsonb_object_agg(type, n) as by_type
    from (
      select zone, type, count(*)::int as n
      from properties
      where active and status in ('disponible', 'apartada')
      group by zone, type
    ) per_type
    group by zone
  ) per_zone;
$$;

revoke all on function public_zone_counts() from public;
grant execute on function public_zone_counts() to anon, authenticated;

-- ─────────────────────────────────────────────
-- Fotos con descripción y espacio, y tipo de cita en la agenda (2026-12-02)
-- Auditoría 256, 468 y 433.
-- · 256/468 `properties.image_meta`: { «clave de la foto»: { alt, space } } con la descripción (texto alternativo) y el espacio
--   (fachada, cocina, recámara…) de cada foto. La clave es una huella corta de la dirección de la foto, no la dirección entera.
-- · 433 `agenda_citas.kind`: visita, firma, avalúo, entrega u otro, para ponerle color a cada cita. Las que ya existen quedan como
--   «visita» si traen propiedad y como «otro» si no; las nuevas que crean las funciones de visitas son «visita» (el valor por omisión)
--   y las que captura el equipo eligen su tipo.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

alter table properties add column if not exists image_meta jsonb not null default '{}'::jsonb;
alter table properties drop constraint if exists properties_image_meta_check;
alter table properties add constraint properties_image_meta_check check (jsonb_typeof(image_meta) = 'object');

do $$
begin
  if not exists (select 1 from information_schema.columns where table_name = 'agenda_citas' and column_name = 'kind') then
    alter table agenda_citas add column kind text not null default 'visita';
    -- Lo que ya existía sin propiedad es de otro tipo (firma, reunión…): se marca «otro» una sola vez, al crear la columna.
    update agenda_citas set kind = 'otro' where property_id is null;
  end if;
end $$;

alter table agenda_citas drop constraint if exists agenda_citas_kind_check;
alter table agenda_citas add constraint agenda_citas_kind_check check (kind in ('visita', 'firma', 'avaluo', 'entrega', 'otro'));

-- ─────────────────────────────────────────────
-- Blog: categoría, etiquetas, autor, SEO, versión en inglés y publicación programada (2026-12-02)
-- Auditoría 200 y 418.
-- · `category`, `tags` y `author_name`: para filtrar el blog, mostrar quién lo escribió y sugerir artículos parecidos.
-- · `meta_title` y `meta_description`: el título y la descripción que ve Google (si están vacíos se usan el título y el extracto).
-- · `title_en`, `excerpt_en` y `body_en`: la versión en inglés; sin ella el artículo se muestra en español.
-- · Publicación programada: un artículo publicado con `published_at` en el futuro NO se ve en el sitio hasta esa fecha. La política de
--   lectura pública ahora exige `published_at <= now()` además de `published`; el formulario del panel ya guarda la fecha elegida.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

alter table blog_posts add column if not exists category text;
alter table blog_posts add column if not exists tags text[] not null default '{}';
alter table blog_posts add column if not exists author_name text;
alter table blog_posts add column if not exists meta_title text;
alter table blog_posts add column if not exists meta_description text;
alter table blog_posts add column if not exists title_en text;
alter table blog_posts add column if not exists excerpt_en text;
alter table blog_posts add column if not exists body_en text;

alter table blog_posts drop constraint if exists blog_posts_tags_check;
alter table blog_posts add constraint blog_posts_tags_check check (coalesce(array_length(tags, 1), 0) <= 8);

create index if not exists idx_blog_posts_category on blog_posts (category) where published;

drop policy if exists "Public lee blog publicado" on blog_posts;
create policy "Public lee blog publicado" on blog_posts for select
  using (published = true and (published_at is null or published_at <= now()));

-- ─────────────────────────────────────────────
-- Testimonios con foto, video, fecha, origen y propiedad (2026-12-02)
-- Auditoría 374 y 419.
-- · `photo_url`: foto de quien da el testimonio (bucket público `testimonial-photos`; solo el equipo con el apartado «testimonios» sube y borra).
-- · `video_url`: enlace al video (YouTube, Vimeo, Facebook… o un archivo de video). Es solo un enlace: el sitio no sube videos.
-- · `source`: de dónde viene (directo, Google, WhatsApp, Facebook, Instagram).
-- · `testimonial_date`: cuándo lo dijo; el sitio muestra mes y año.
-- · `property_id`: la propiedad que compró o rentó. Si la propiedad se borra, el testimonio se queda sin ese dato.
-- · Lectura pública: antes se podía leer TODO (también los desactivados, que el sitio ya ocultaba). Ahora solo los activos; el equipo con
--   el apartado «testimonios» sigue viéndolos todos.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

alter table testimonials add column if not exists photo_url text;
alter table testimonials add column if not exists video_url text;
alter table testimonials add column if not exists source text not null default 'directo';
alter table testimonials add column if not exists testimonial_date date;
alter table testimonials add column if not exists property_id uuid references properties(id) on delete set null;

alter table testimonials drop constraint if exists testimonials_source_check;
alter table testimonials add constraint testimonials_source_check check (source in ('directo', 'google', 'whatsapp', 'facebook', 'instagram'));

alter table testimonials drop constraint if exists testimonials_video_url_check;
alter table testimonials add constraint testimonials_video_url_check check (video_url is null or video_url ~* '^https://');

create index if not exists idx_testimonials_property on testimonials (property_id) where property_id is not null;

drop policy if exists "Public can read testimonials" on testimonials;
create policy "Public can read testimonials" on testimonials for select using (active = true);

insert into storage.buckets (id, name, public)
values ('testimonial-photos', 'testimonial-photos', true)
on conflict (id) do nothing;

drop policy if exists "Public can view testimonial photos" on storage.objects;
create policy "Public can view testimonial photos" on storage.objects
  for select using (bucket_id = 'testimonial-photos');

drop policy if exists "Rol con apartado testimonios sube fotos de testimonios" on storage.objects;
create policy "Rol con apartado testimonios sube fotos de testimonios" on storage.objects
  for insert with check (bucket_id = 'testimonial-photos' and has_admin_section('testimonios'));

drop policy if exists "Rol con apartado testimonios borra fotos de testimonios" on storage.objects;
create policy "Rol con apartado testimonios borra fotos de testimonios" on storage.objects
  for delete using (bucket_id = 'testimonial-photos' and has_admin_section('testimonios'));

-- ─────────────────────────────────────────────
-- Clientes con etiquetas y fecha de compra (2026-12-02)
-- Auditoría 435 y 436.
-- · `tags`: etiquetas libres por cliente (inversionista, primera vivienda, reubicación…), hasta 8, para buscar y filtrar.
-- · `purchase_date`: cuándo compró (o rentó) con nosotros; sirve para recordar el aniversario de compra y dar seguimiento posventa.
--   El cumpleaños ya existía (`fecha_nacimiento`).
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

alter table clients add column if not exists tags text[] not null default '{}';
alter table clients add column if not exists purchase_date date;

alter table clients drop constraint if exists clients_tags_check;
alter table clients add constraint clients_tags_check check (coalesce(array_length(tags, 1), 0) <= 8);

create index if not exists idx_clients_tags on clients using gin (tags);

-- ─────────────────────────────────────────────
-- Prospectos con tipo de crédito, monto preaprobado, urgencia y varias zonas (2026-12-02)
-- Auditoría 413. Cuatro datos nuevos y opcionales del prospecto:
-- · `credit_type`: cómo piensa pagar (infonavit, fovissste, bancario, contado, mixto).
-- · `preapproved_amount`: el monto que ya le autorizaron (MXN).
-- · `purchase_urgency`: en cuánto tiempo quiere comprar (inmediata, 1 a 3 meses, 3 a 6 meses, sin prisa).
-- · `interest_zones`: otras zonas que le interesan además de la principal de «qué busca» (hasta 6).
-- Van como columnas aparte (no dentro de `search_criteria`) para que un prospecto con solo uno de estos datos no cuente como «con criterios
-- de búsqueda» y empiece a coincidir con todas las propiedades.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

alter table prospectos add column if not exists credit_type text;
alter table prospectos add column if not exists preapproved_amount numeric;
alter table prospectos add column if not exists purchase_urgency text;
alter table prospectos add column if not exists interest_zones text[] not null default '{}';

alter table prospectos drop constraint if exists prospectos_credit_type_check;
alter table prospectos add constraint prospectos_credit_type_check
  check (credit_type is null or credit_type in ('infonavit', 'fovissste', 'bancario', 'contado', 'mixto'));

alter table prospectos drop constraint if exists prospectos_preapproved_amount_check;
alter table prospectos add constraint prospectos_preapproved_amount_check check (preapproved_amount is null or preapproved_amount >= 0);

alter table prospectos drop constraint if exists prospectos_purchase_urgency_check;
alter table prospectos add constraint prospectos_purchase_urgency_check
  check (purchase_urgency is null or purchase_urgency in ('inmediata', '1_3_meses', '3_6_meses', 'sin_prisa'));

alter table prospectos drop constraint if exists prospectos_interest_zones_check;
alter table prospectos add constraint prospectos_interest_zones_check check (coalesce(array_length(interest_zones, 1), 0) <= 6);

create index if not exists idx_prospectos_urgency on prospectos (purchase_urgency) where purchase_urgency is not null;
-- ─────────────────────────────────────────────
-- Mensajes: spam y bloqueo, plantillas de respuesta editables y novedades sin leer (2026-12-02)
-- Auditoría 428, 473 y 471.
-- · 428: `blocked_contacts` guarda los correos y teléfonos bloqueados. Un mensaje nuevo de un contacto bloqueado entra con estado
--   «spam» (no se borra, para poder revisarlo) y NO dispara el aviso por WhatsApp ni la notificación push. Los teléfonos se comparan
--   por sus últimos 10 dígitos y los correos en minúsculas. La bandeja del panel esconde el spam y el contador del menú no lo cuenta.
-- · 473: `message_templates` guarda el texto editado de cada plantilla de respuesta rápida (si no hay fila, vale el texto de siempre).
-- · 471: `site_updates_seen` guarda hasta qué momento leyó cada persona las Novedades del sitio, para avisar de las que no ha visto.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

-- ── 428: contactos bloqueados ──
create table if not exists blocked_contacts (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('email', 'phone')),
  value text not null check (char_length(value) between 1 and 254),
  reason text check (reason is null or char_length(reason) <= 300),
  hits integer not null default 0,
  last_hit_at timestamptz,
  created_by text,
  created_at timestamptz not null default now(),
  unique (kind, value)
);

alter table blocked_contacts enable row level security;

drop policy if exists "Rol con apartado mensajes administra blocked_contacts" on blocked_contacts;
create policy "Rol con apartado mensajes administra blocked_contacts" on blocked_contacts for all
  using (has_admin_section('mensajes')) with check (has_admin_section('mensajes'));

-- Cómo se comparan (las mismas reglas que src/lib/contactBlocking.js): correo en minúsculas; teléfono por sus últimos 10 dígitos
-- (menos de 7 dígitos no cuenta como teléfono).
create or replace function normalize_contact_email(p text) returns text
language sql immutable
as $$ select nullif(lower(btrim(coalesce(p, ''))), '') $$;

create or replace function normalize_contact_phone(p text) returns text
language sql immutable
as $$
  select case when length(regexp_replace(coalesce(p, ''), '\D', '', 'g')) >= 7 then right(regexp_replace(p, '\D', '', 'g'), 10) end
$$;

-- Antes de guardar un mensaje: si el correo o el teléfono están bloqueados, entra como «spam» y se cuenta el intento.
create or replace function flag_blocked_contact() returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text := normalize_contact_email(new.email);
  v_phone text := normalize_contact_phone(new.phone);
  v_hits integer;
begin
  if v_email is null and v_phone is null then return new; end if;
  update blocked_contacts
  set hits = hits + 1, last_hit_at = now()
  where (kind = 'email' and value = v_email) or (kind = 'phone' and value = v_phone);
  get diagnostics v_hits = row_count;
  if v_hits > 0 then new.status := 'spam'; end if;
  return new;
end;
$$;

drop trigger if exists trg_flag_blocked_contact on contact_messages;
create trigger trg_flag_blocked_contact
before insert on contact_messages
for each row execute function flag_blocked_contact();

-- El spam no avisa a nadie: los dos avisos por evento (WhatsApp y push) solo corren si el mensaje no quedó como spam.
drop trigger if exists trg_notify_new_contact_message on contact_messages;
create trigger trg_notify_new_contact_message
after insert on contact_messages
for each row when (new.status is distinct from 'spam') execute function notify_new_contact_message();

drop trigger if exists trg_notify_new_contact_message_push on contact_messages;
create trigger trg_notify_new_contact_message_push
after insert on contact_messages
for each row when (new.status is distinct from 'spam') execute function notify_new_contact_message_push();

-- ── 473: plantillas de respuesta editables ──
create table if not exists message_templates (
  key text primary key check (key ~ '^[a-z_]{1,40}$'),
  body text not null check (char_length(btrim(body)) between 1 and 1500),
  updated_by text,
  updated_at timestamptz not null default now()
);

alter table message_templates enable row level security;

drop policy if exists "Rol con apartado mensajes administra message_templates" on message_templates;
create policy "Rol con apartado mensajes administra message_templates" on message_templates for all
  using (has_admin_section('mensajes')) with check (has_admin_section('mensajes'));

-- ── 471: novedades leídas por persona ──
create table if not exists site_updates_seen (
  email text primary key,
  seen_at timestamptz not null default now()
);

alter table site_updates_seen enable row level security;

drop policy if exists "Cada quien ve cuándo leyó las novedades" on site_updates_seen;
create policy "Cada quien ve cuándo leyó las novedades" on site_updates_seen for select using (auth.email() = email);
drop policy if exists "Cada quien registra que leyó las novedades" on site_updates_seen;
create policy "Cada quien registra que leyó las novedades" on site_updates_seen for insert with check (auth.email() = email);
drop policy if exists "Cada quien actualiza cuándo leyó las novedades" on site_updates_seen;
create policy "Cada quien actualiza cuándo leyó las novedades" on site_updates_seen for update using (auth.email() = email) with check (auth.email() = email);
-- ─────────────────────────────────────────────
-- Ventas con fuente y precio de cierre (2026-12-02)
-- Auditoría 441 y «precio final de cierre».
-- · `source`: de dónde vino la venta (sitio, Facebook, portales, referido, letrero/QR u otro), para el reporte «Ventas por fuente».
-- · `final_price`: en cuánto se cerró de verdad (puede ser menos que el precio de lista); el reporte usa este monto cuando existe.
-- Las dos son opcionales: las ventas que ya estaban siguen sin fuente («sin dato») y con el precio de lista.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

alter table ventas add column if not exists source text;
alter table ventas add column if not exists final_price numeric;

alter table ventas drop constraint if exists ventas_source_check;
alter table ventas add constraint ventas_source_check check (source is null or source in ('sitio', 'facebook', 'portal', 'referido', 'letrero_qr', 'otro'));

alter table ventas drop constraint if exists ventas_final_price_check;
alter table ventas add constraint ventas_final_price_check check (final_price is null or final_price >= 0);
-- ─────────────────────────────────────────────
-- Firmas con «visto / abierto» y recordatorios registrados (2026-12-02)
-- Auditoría 439.
-- · `viewed_at`: la primera vez que el cliente abrió el enlace de firma (la página consulta signing_info).
-- · `opened_at`: la primera vez que puso el código bueno y abrió el documento.
-- · `last_reminder_at` / `reminder_count`: cuándo y cuántas veces el personal le recordó; las anota el personal.
-- Así el panel distingue «no ha abierto el enlace» (probablemente no le llegó o no lo vio), «lo vio pero no abrió el documento»
-- y «lo abrió pero no firma», y no se le recuerda a ciegas. Las solicitudes que ya existían quedan sin dato.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

alter table signing_requests add column if not exists viewed_at timestamptz;
alter table signing_requests add column if not exists opened_at timestamptz;
alter table signing_requests add column if not exists last_reminder_at timestamptz;
alter table signing_requests add column if not exists reminder_count int not null default 0;

alter table signing_requests drop constraint if exists signing_requests_reminder_count_check;
alter table signing_requests add constraint signing_requests_reminder_count_check check (reminder_count >= 0);

-- El personal solo puede escribir el aviso de recordatorio (no el visto ni el abierto: son evidencia).
grant update (last_reminder_at, reminder_count) on signing_requests to authenticated;

-- Público (con token): estado de la solicitud, sin revelar nada más. Ahora anota la primera vez que se abre el enlace
-- (solo si sigue pendiente y vigente: un enlace vencido o ya firmado no cuenta como «visto»).
create or replace function signing_info(p_token text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  r signing_requests;
begin
  select * into r from signing_requests where token = p_token;
  if not found then return null; end if;
  if r.status = 'pendiente' and now() <= r.expires_at and r.viewed_at is null then
    update signing_requests set viewed_at = now() where id = r.id;
  end if;
  return jsonb_build_object(
    'title', r.title,
    'expires_at', r.expires_at,
    'status', case
      when r.status = 'pendiente' and now() > r.expires_at then 'expirado'
      when r.status = 'pendiente' and r.failed_attempts >= 5 then 'bloqueado'
      else r.status end);
end;
$$;

-- Con el código bueno, el documento se abre: se anota (y también el enlace como visto, por si abrió sin pasar por signing_info).
create or replace function signing_open(p_token text, p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  err text := _signing_check(p_token, p_code);
  r signing_requests;
begin
  if err is not null then
    return jsonb_build_object('error', err);
  end if;
  update signing_requests
  set opened_at = coalesce(opened_at, now()), viewed_at = coalesce(viewed_at, now())
  where token = p_token
  returning * into r;
  return jsonb_build_object('title', r.title, 'signer_name', r.signer_name, 'document_b64', r.document_b64, 'doc_sha256', r.doc_sha256);
end;
$$;

revoke execute on function signing_info(text) from public;
revoke execute on function signing_open(text, text) from public;
grant execute on function signing_info(text) to anon, authenticated;
grant execute on function signing_open(text, text) to anon, authenticated;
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
-- ─────────────────────────────────────────────
-- Ajustes del sitio, con el interruptor de temporada (2026-12-02)
-- Auditoría 453 (y base de 456–457).
-- · `site_settings`: ajustes públicos del sitio en pares clave → valor. Hoy trae uno: `season` (decoraciones de temporada), con
--   modo «auto» (por la fecha, como siempre), «off» (apagadas) o el id de una temporada para dejarla puesta.
-- · Cualquiera puede leerlos (el sitio los necesita para pintarse); solo escribe quien tenga el apartado `sitio`
--   (se le da al rol Administrador; a los demás se les activa en Roles y accesos).
-- Sin correr esto el sitio sigue igual: las decoraciones salen por la fecha, y `?temporada=` en la URL sigue funcionando.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

create table if not exists site_settings (
  key text primary key check (key ~ '^[a-z_]{1,40}$'),
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by text
);

-- La temporada, si se guarda, es «auto», «off» o un id con letras minúsculas, números y guiones.
alter table site_settings drop constraint if exists site_settings_season_check;
alter table site_settings add constraint site_settings_season_check
  check (key <> 'season' or (value ->> 'mode') ~ '^(auto|off|[a-z0-9-]{1,40})$');

alter table site_settings enable row level security;

drop policy if exists "Todos ven los ajustes del sitio" on site_settings;
create policy "Todos ven los ajustes del sitio" on site_settings for select using (true);

drop policy if exists "Personal con sitio crea ajustes" on site_settings;
create policy "Personal con sitio crea ajustes" on site_settings for insert with check (has_admin_section('sitio'));

drop policy if exists "Personal con sitio edita ajustes" on site_settings;
create policy "Personal con sitio edita ajustes" on site_settings for update
  using (has_admin_section('sitio')) with check (has_admin_section('sitio'));

drop policy if exists "Personal con sitio borra ajustes" on site_settings;
create policy "Personal con sitio borra ajustes" on site_settings for delete using (has_admin_section('sitio'));

grant select on site_settings to anon, authenticated;
grant insert, update, delete on site_settings to authenticated;

do $$
begin
  if to_regprocedure('public.audit_row_change()') is not null then
    drop trigger if exists trg_audit_row_change on site_settings;
    create trigger trg_audit_row_change after insert or update or delete on site_settings
      for each row execute function audit_row_change();
  end if;
end;
$$;

update admin_roles
set sections = array_append(sections, 'sitio')
where slug = 'admin' and not ('sitio' = any(sections));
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

-- ─────────────────────────────────────────────
-- Ciudades del sitio editables desde el panel (2026-12-02)
-- Auditoría 506: las ciudades del pie, de las páginas por zona y de los grupos de zonas estaban fijas en código; una ciudad nueva
-- (p. ej. Matamoros o Francisco I. Madero) pedía programador.
-- · Se guardan en `site_settings` con la clave `cities`: { "list": ["Torreón", "Gómez Palacio", "Lerdo"] } (en /admin/sitio).
-- · La base solo cuida la forma: de 1 a 12 nombres de texto de hasta 40 caracteres. El sitio normaliza el resto (repetidos, « - »).
-- Sin correr esto el sitio sigue con las tres de siempre (Torreón, Gómez Palacio y Lerdo).
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

alter table site_settings drop constraint if exists site_settings_cities_check;
alter table site_settings add constraint site_settings_cities_check
  check (
    key <> 'cities'
    or (
      jsonb_typeof(value -> 'list') = 'array'
      and jsonb_array_length(value -> 'list') between 1 and 12
      and not jsonb_path_exists(value, '$.list[*] ? (@.type() != "string" || !(@ like_regex "^.{1,40}$"))')
    )
  );

-- ─────────────────────────────────────────────
-- Renombrar una zona de una sola vez, con todo lo que la nombra (2026-12-03)
-- Auditoría 504: la zona se guarda como texto en cada propiedad. Renombrarla desde el panel hacía dos peticiones sueltas (sin
-- transacción: si la segunda fallaba, quedaba a medias) y no tocaba las alertas de los clientes ni las zonas de interés de los
-- prospectos, que dejaban de coincidir con las propiedades.
-- · `rename_zone(p_id, p_name)`: cambia el nombre de la zona y, en la MISMA transacción, el de sus propiedades, desarrollos, alertas
--   de búsqueda (criterio «zona») y prospectos (criterio «zona» y zonas de interés). Devuelve cuántos registros movió.
-- · Solo la ejecuta quien tiene el apartado `zonas`. Si ya existe otra zona con ese nombre, no cambia nada.
-- · Lo histórico no se toca: las valuaciones guardadas y las fotos del mercado conservan el nombre que tenían ese día.
-- Sin correr esto el panel sigue renombrando como antes (en dos pasos, sin alertas ni prospectos).
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

create or replace function rename_zone(p_id uuid, p_name text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  old_name text;
  new_name text := btrim(coalesce(p_name, ''));
  n_properties int := 0;
  n_developments int := 0;
  n_alerts int := 0;
  n_prospects int := 0;
  n int;
begin
  if not has_admin_section('zonas') then
    raise exception 'Sin permiso para renombrar zonas' using errcode = '42501';
  end if;
  if new_name = '' or char_length(new_name) > 120 then
    raise exception 'El nombre de la zona no es válido' using errcode = '22023';
  end if;

  select name into old_name from zones where id = p_id for update;
  if not found then
    raise exception 'Zona no encontrada' using errcode = 'P0002';
  end if;
  if old_name = new_name then
    return jsonb_build_object('name', new_name, 'properties', 0, 'developments', 0, 'alerts', 0, 'prospects', 0);
  end if;

  -- El índice único de nombre avisa (23505) si ya existe otra zona así; nada se ha movido todavía.
  update zones set name = new_name, updated_at = now() where id = p_id;

  update properties set zone = new_name where zone = old_name;
  get diagnostics n_properties = row_count;
  update developments set zone = new_name where zone = old_name;
  get diagnostics n_developments = row_count;

  update property_alerts set criteria = jsonb_set(criteria, '{zone}', to_jsonb(new_name)) where criteria ->> 'zone' = old_name;
  get diagnostics n_alerts = row_count;

  update prospectos
  set search_criteria = case when search_criteria ->> 'zone' = old_name then jsonb_set(search_criteria, '{zone}', to_jsonb(new_name)) else search_criteria end,
      interest_zones = array_replace(interest_zones, old_name, new_name)
  where search_criteria ->> 'zone' = old_name or old_name = any(interest_zones);
  get diagnostics n_prospects = row_count;

  return jsonb_build_object('name', new_name, 'properties', n_properties, 'developments', n_developments, 'alerts', n_alerts, 'prospects', n_prospects);
end;
$$;

revoke all on function rename_zone(uuid, text) from public, anon;
grant execute on function rename_zone(uuid, text) to authenticated;

-- ─────────────────────────────────────────────
-- Historial de precios de materiales (2026-12-03)
-- Auditoría 452: avisar cuando un material sube más de X % respecto a su precio anterior.
-- El catálogo solo guardaba el precio vigente y cada cambio pisaba el anterior; no había con qué comparar.
-- · `material_price_history`: una fila cada vez que cambia el precio interno o el externo de un material (con el precio de antes y el
--   de ahora, quién y cuándo), más una fila al dar de alta el material. La llena un disparador del catálogo: no depende de la pantalla.
-- · La ven y la manejan los usuarios con sesión (igual que el catálogo). Borrar un material borra su historial.
-- No es un registro de compras (el sistema no captura compras): compara cada precio nuevo con el anterior del catálogo.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

create table if not exists material_price_history (
  id uuid primary key default gen_random_uuid(),
  material_id uuid not null references materials_catalog(id) on delete cascade,
  unit_price_internal numeric,
  unit_price_external numeric,
  previous_internal numeric,
  previous_external numeric,
  changed_at timestamptz not null default now(),
  changed_by text default auth.email()
);

create index if not exists idx_material_price_history_material on material_price_history(material_id, changed_at desc);
create index if not exists idx_material_price_history_recent on material_price_history(changed_at desc);

alter table material_price_history enable row level security;

drop policy if exists "Authenticated read material_price_history" on material_price_history;
create policy "Authenticated read material_price_history" on material_price_history for select using (auth.role() = 'authenticated');

grant select on material_price_history to authenticated;

create or replace function log_material_price_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    if new.unit_price_internal is not null or new.unit_price_external is not null then
      insert into material_price_history (material_id, unit_price_internal, unit_price_external)
      values (new.id, new.unit_price_internal, new.unit_price_external);
    end if;
  elsif new.unit_price_internal is distinct from old.unit_price_internal
     or new.unit_price_external is distinct from old.unit_price_external then
    insert into material_price_history (material_id, unit_price_internal, unit_price_external, previous_internal, previous_external)
    values (new.id, new.unit_price_internal, new.unit_price_external, old.unit_price_internal, old.unit_price_external);
  end if;
  return null;
end;
$$;

drop trigger if exists trg_log_material_price_change on materials_catalog;
create trigger trg_log_material_price_change after insert or update on materials_catalog
  for each row execute function log_material_price_change();
-- ─────────────────────────────────────────────
-- Casas abiertas («open house») de una propiedad (2026-12-03)
-- Auditoría 371. El equipo programa una o varias fechas con horario para una propiedad y el sitio las publica en su ficha
-- y en el inicio mientras no hayan pasado. El público solo ve las próximas de propiedades activas y disponibles.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

create table if not exists open_houses (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references properties(id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  notes text,
  created_at timestamptz not null default now(),
  created_by text default auth.email(),
  constraint open_houses_ends_after_start check (ends_at > starts_at),
  constraint open_houses_max_duration check (ends_at <= starts_at + interval '12 hours'),
  constraint open_houses_notes_length check (notes is null or length(notes) <= 200)
);

create index if not exists open_houses_property_idx on open_houses (property_id, starts_at);
create index if not exists open_houses_upcoming_idx on open_houses (ends_at);

alter table open_houses enable row level security;

drop policy if exists "Publico lee casas abiertas proximas" on open_houses;
create policy "Publico lee casas abiertas proximas" on open_houses for select
  using (
    auth.role() = 'authenticated'
    or (
      ends_at >= now()
      and exists (select 1 from properties p where p.id = open_houses.property_id and p.active = true and p.status = 'disponible')
    )
  );

drop policy if exists "Personal con propiedades maneja casas abiertas" on open_houses;
create policy "Personal con propiedades maneja casas abiertas" on open_houses for all
  using (has_admin_section('propiedades') or has_admin_section('naves_industriales'))
  with check (has_admin_section('propiedades') or has_admin_section('naves_industriales'));

grant select on open_houses to anon, authenticated;
grant insert, update, delete on open_houses to authenticated;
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
-- ─────────────────────────────────────────────
-- Enlace de avance de obra para el cliente (2026-12-03)
-- Auditoría 451. Desde el avance de una remodelación se genera un enlace privado y con vigencia para que el cliente vea las
-- fotos de avance con sus notas, sin iniciar sesión (como el informe del vendedor). Las fotos viven en un bucket PRIVADO, así que
-- el enlace no las toca directo: la función `avance-obra` (service role) valida el enlace y devuelve URLs firmadas de corta
-- duración. Nunca se comparten los recibos, los materiales, los montos ni las notas internas del proyecto.
-- Esta tabla solo la leen y manejan quienes tienen el apartado Remodelaciones; el público no tiene política de lectura.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

create table if not exists remodel_share_links (
  token text primary key check (token ~ '^[0-9a-f]{32}$'),
  remodel_project_id uuid not null references remodel_projects(id) on delete cascade,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_by text default auth.email(),
  created_at timestamptz not null default now(),
  constraint remodel_share_links_expiry_after_creation check (expires_at > created_at)
);

create index if not exists remodel_share_links_project_idx on remodel_share_links (remodel_project_id, created_at desc);

alter table remodel_share_links enable row level security;

drop policy if exists "Rol con apartado remodelaciones maneja enlaces de avance" on remodel_share_links;
create policy "Rol con apartado remodelaciones maneja enlaces de avance" on remodel_share_links for all
  using (has_admin_section('remodelaciones'))
  with check (has_admin_section('remodelaciones'));

grant select, insert, update, delete on remodel_share_links to authenticated;
-- ─────────────────────────────────────────────
-- Rol de solo lectura en las tablas nuevas (2026-12-03)
--
-- Las migraciones 0118 y 0119 (rol de visita de solo lectura) pusieron una política restrictiva de insert/update/delete en
-- TODAS las tablas que existían entonces. Las tablas que se crearon después (de la 0120 a la 0153) no la tienen, y la prueba
-- 09 exige que ninguna se quede sin ella. Este bloque las suma: es el mismo ciclo de 0118, así que también cubre cualquier
-- tabla que falte y no toca las que ya la tienen.
--
-- Igual con las funciones `security definer` que escriben (no pasan por RLS): las que se crearon después de la 0119 reciben el
-- mismo candado «if is_read_only_admin() then raise exception…» como primera instrucción (ver 0119). `arco_buscar` solo lo
-- aplica cuando va a registrar la consulta (la búsqueda sola es lectura).
-- (bloque re-ejecutable: «drop policy if exists» y luego «create policy»)
-- ─────────────────────────────────────────────

do $$
declare
  t record;
begin
  for t in
    select c.relname as name
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relispartition
      and (
        select count(*) from pg_policies p
        where p.schemaname = 'public' and p.tablename = c.relname and p.permissive = 'RESTRICTIVE'
          and p.policyname in ('Solo lectura: no inserta', 'Solo lectura: no modifica', 'Solo lectura: no borra')
      ) <> 3
  loop
    execute format('drop policy if exists "Solo lectura: no inserta" on public.%I', t.name);
    execute format('create policy "Solo lectura: no inserta" on public.%I as restrictive for insert to authenticated with check (not (select is_read_only_admin()))', t.name);

    execute format('drop policy if exists "Solo lectura: no modifica" on public.%I', t.name);
    execute format('create policy "Solo lectura: no modifica" on public.%I as restrictive for update to authenticated using (not (select is_read_only_admin())) with check (not (select is_read_only_admin()))', t.name);

    execute format('drop policy if exists "Solo lectura: no borra" on public.%I', t.name);
    execute format('create policy "Solo lectura: no borra" on public.%I as restrictive for delete to authenticated using (not (select is_read_only_admin()))', t.name);
  end loop;
end $$;

do $$
declare
  fn record;
  def text;
begin
  for fn in
    select * from (values
      ('arco_buscar', 'p_registrar'),
      ('arco_cancelar', null),
      ('datos_activar', null),
      ('rename_zone', null)
    ) as v(name, only_when)
  loop
    select pg_get_functiondef(p.oid) into def
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = fn.name;
    assert def is not null, 'no existe la función ' || fn.name;

    if def !~ 'is_read_only_admin' then
      def := regexp_replace(
        def,
        E'\n[ \t]*begin[ \t]*\r?\n',
        E'\nbegin\n  if ' || coalesce(fn.only_when || ' and ', '') || E'is_read_only_admin() then raise exception \'Tu rol es de solo lectura\' using errcode = \'42501\'; end if;\n',
        'i'
      );
      assert def ~ 'is_read_only_admin', 'no se pudo poner el candado de solo lectura en ' || fn.name;
      execute def;
    end if;
  end loop;
end $$;
-- ─────────────────────────────────────────────
-- Datos del negocio editables, validados en la base (2026-12-03)
--
-- Auditoría 456: el teléfono, el correo, la dirección, el Facebook y el horario de la oficina se editan en /admin/sitio y se guardan
-- en `site_settings` con la clave `office`. No hace falta tabla nueva (la 0145 ya sirve y su escritura ya exige el apartado `sitio`);
-- esto solo agrega la misma revisión que hace la pantalla, para que una escritura directa a la API tampoco meta un teléfono roto, un
-- enlace «javascript:» en el icono de Facebook o un horario que no es una lista. Cada dato es opcional (lo que falta se queda con el
-- valor de fábrica del sitio); si está, debe ser válido.
-- (bloque re-ejecutable: «drop constraint if exists» y luego «add constraint»)
-- ─────────────────────────────────────────────

alter table site_settings drop constraint if exists site_settings_office_check;
alter table site_settings add constraint site_settings_office_check check (
  key <> 'office'
  or (
    jsonb_typeof(value) = 'object'
    and (not value ? 'phone' or (value ->> 'phone') ~ '^[0-9]{10}$')
    and (not value ? 'postalCode' or (value ->> 'postalCode') ~ '^[0-9]{5}$')
    -- Vacío (sin página de Facebook) o una dirección https.
    and (not value ? 'facebook' or (value ->> 'facebook') ~ '^(https://[^[:space:]]{1,190})?$')
    and (not value ? 'email' or ((value ->> 'email') ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]{2,}$' and length(value ->> 'email') <= 120))
    and (not value ? 'addressShort' or length(value ->> 'addressShort') between 1 and 100)
    and (not value ? 'streetAddress' or length(value ->> 'streetAddress') between 1 and 140)
    and (not value ? 'days' or jsonb_typeof(value -> 'days') = 'array')
    and (not value ? 'shifts' or jsonb_typeof(value -> 'shifts') = 'array')
  )
);
-- ─────────────────────────────────────────────
-- La operación de venta se llama «venta» y no «compra» (2026-12-03)
--
-- Auditoría 481: `properties.operation_type` guardaba `compra` para las ventas (la 0012 lo había pasado de «venta» a «compra» y la 0013
-- lo dejó así). Desde el punto de vista del cliente que ve la ficha eso es una venta; el nombre viejo confundía al leer la base y los
-- reportes. Esta migración renombra el valor en las tres partes donde vive y deja una compatibilidad TEMPORAL para el momento de la
-- publicación del sitio:
--
--   1. properties.operation_type: 'compra' → 'venta' (restricción nueva y valor de fábrica 'venta').
--   2. property_alerts.criteria y prospectos.search_criteria (jsonb): operation_type 'compra' → 'venta'.
--   3. Disparador de compatibilidad: mientras haya una versión vieja del sitio abierta o sin actualizar, lo que escriba `compra` en una
--      propiedad se guarda como `venta` en lugar de fallar contra la restricción. Se puede quitar con `drop trigger` +
--      `drop function` cuando ya no queden pestañas viejas (basta con unos días).
--
-- ORDEN AL PUBLICAR: primero esta migración, después el sitio (el sitio nuevo ya manda `venta`, que la restricción vieja NO aceptaría)
-- y se vuelve a desplegar la función alertas-propiedades. La coincidencia de alertas del sitio y de la función acepta los dos nombres.
-- (re-ejecutable: ya no habrá filas con 'compra' la segunda vez)
-- ─────────────────────────────────────────────

-- 1. Propiedades. El cambio de `operation_type` no cuenta como «se modificó la propiedad» (no mueve `updated_at`, que alimenta
--    «sin movimiento» y el orden del panel), así que se apaga un momento el disparador que lo estampa.
alter table properties drop constraint if exists properties_operation_type_check;
alter table properties disable trigger trg_properties_touch_updated_at;
update properties set operation_type = 'venta' where operation_type = 'compra';
alter table properties enable trigger trg_properties_touch_updated_at;
alter table properties add constraint properties_operation_type_check check (operation_type in ('venta', 'renta'));
alter table properties alter column operation_type set default 'venta';

-- 2. Criterios guardados (alertas del sitio y «qué busca» del prospecto).
update property_alerts set criteria = jsonb_set(criteria, '{operation_type}', '"venta"') where criteria ->> 'operation_type' = 'compra';
update prospectos set search_criteria = jsonb_set(search_criteria, '{operation_type}', '"venta"') where search_criteria ->> 'operation_type' = 'compra';

-- 3. Compatibilidad temporal con el sitio anterior (ver arriba). Corre antes de la revisión de la restricción.
create or replace function properties_operation_venta_compat()
returns trigger
language plpgsql
as $$
begin
  if new.operation_type = 'compra' then
    new.operation_type := 'venta';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_properties_a_operation_venta on properties;
create trigger trg_properties_a_operation_venta
  before insert or update of operation_type on properties
  for each row execute function properties_operation_venta_compat();
-- ─────────────────────────────────────────────
-- Textos del sitio editables, validados en la base (2026-12-03)
--
-- Auditoría 457: el encabezado del inicio, el bloque de vender, las herramientas, el título y la descripción para Google y la página
-- «Nosotros» se editan en /admin/sitio, en español y en inglés, y se guardan en `site_settings` con la clave `texts`
-- ({ "es": { "hero.title": "…" }, "en": { … } }). No hace falta tabla nueva (la 0145 ya sirve y su escritura ya exige el apartado
-- `sitio`); esto agrega la misma revisión que hace la pantalla para que una escritura directa a la API tampoco guarde un texto que no
-- está en la lista, demasiado largo, que no es texto o que lleve las llaves de i18next (`{{…}}`, `$t(`) con las que se pueden armar
-- textos raros. La lista y los límites son los de src/lib/siteTexts.js.
-- (re-ejecutable: «create or replace» y «drop constraint if exists»)
-- ─────────────────────────────────────────────

create or replace function site_texts_valid(p_value jsonb)
returns boolean
language plpgsql
immutable
set search_path = public
as $$
declare
  limits constant jsonb := jsonb_build_object(
    'hero.title', 120, 'hero.subtitle', 300,
    'home.tools.eyebrow', 60, 'home.tools.title', 120,
    'home.sell.eyebrow', 60, 'home.sell.title', 120, 'home.sell.text', 400, 'home.sell.cta', 60, 'home.sell.ctaSecondary', 60,
    'home.seoTitle', 70, 'home.seoDescription', 200,
    'about.title', 80, 'about.intro', 800, 'about.mission', 600, 'about.vision', 600, 'about.values', 300, 'about.paymentMethodsBody', 500
  );
  lang record;
  item record;
begin
  if jsonb_typeof(p_value) <> 'object' then return false; end if;
  for lang in select key, value from jsonb_each(p_value) loop
    if lang.key not in ('es', 'en') or jsonb_typeof(lang.value) <> 'object' then return false; end if;
    for item in select key, value from jsonb_each(lang.value) loop
      if not limits ? item.key then return false; end if;
      if jsonb_typeof(item.value) <> 'string' then return false; end if;
      if length(item.value #>> '{}') > (limits ->> item.key)::int then return false; end if;
      if (item.value #>> '{}') ~ '(\{\{|\}\}|\$t\()' then return false; end if;
    end loop;
  end loop;
  return true;
end;
$$;

alter table site_settings drop constraint if exists site_settings_texts_check;
alter table site_settings add constraint site_settings_texts_check check (key <> 'texts' or site_texts_valid(value));

-- ─────────────────────────────────────────────
-- Privadas residenciales en desarrollos (2026-12-07)
-- Un desarrollo ahora puede ser una «torre» (edificio de departamentos, como hasta hoy) o una «privada» (fraccionamiento
-- residencial con casas y lotes). Cambia solo cómo se presenta: en una privada cada unidad es un lote con manzana, número,
-- m² de terreno, frente, fondo, orientación, esquina y área verde, y el modelo de casa que lleva (o ninguno: solo terreno).
-- Esos datos van en el mismo `units` jsonb, así que no hace falta otra tabla ni tocar políticas: el rol de solo lectura y la
-- lectura pública de desarrollos publicados siguen igual. Las filas que ya existían quedan como «torre».
-- Una privada puede traer además su plano de lotificación (`site_plan`: la imagen que da la constructora, en el bucket
-- `property-images` bajo `desarrollos/`); la posición de cada lote sobre esa imagen va en el mismo `units` (plan_x, plan_y,
-- en % del ancho y alto), así que tampoco hace falta otra tabla.
-- Cualquier desarrollo (torre o privada) puede traer también su cuota de mantenimiento mensual (`maintenance_fee`, en pesos)
-- y los créditos que acepta (`accepted_credits`: infonavit, fovissste, bancario, cofinavit). La etapa o sección de cada
-- lote («Etapa 1», «Etapa 2») va en el mismo `units` (section).
-- Si este bloque no se ha corrido, el panel sigue guardando torres sin esos datos; una privada, un plano, una cuota o
-- créditos piden correrlo primero.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

alter table developments add column if not exists kind text not null default 'torre';

alter table developments drop constraint if exists developments_kind_check;
alter table developments add constraint developments_kind_check check (kind in ('torre', 'privada'));

alter table developments add column if not exists site_plan text;

alter table developments add column if not exists maintenance_fee numeric;
alter table developments drop constraint if exists developments_maintenance_fee_check;
alter table developments add constraint developments_maintenance_fee_check check (maintenance_fee is null or maintenance_fee >= 0);

alter table developments add column if not exists accepted_credits text[] not null default '{}';
alter table developments drop constraint if exists developments_accepted_credits_check;
alter table developments add constraint developments_accepted_credits_check
  check (accepted_credits <@ array['infonavit', 'fovissste', 'bancario', 'cofinavit']::text[]);
-- ─────────────────────────────────────────────
-- Formas de pago y apartados de desarrollos (2026-12-08)
-- Dos piezas para vender en preventa:
-- · Formas de pago: cada desarrollo puede traer sus planes (`payment_plans`, jsonb: nombre, % de enganche, número de
--   mensualidades, % en mensualidades y % de descuento; lo demás se paga a la entrega), lo que cuesta apartar una unidad
--   (`reservation_amount`, se abona al enganche) y cuántos días dura el apartado (`reservation_days`). Es información
--   pública, como los precios: el sitio la muestra en la página y en la ficha de cada departamento o lote.
-- · Apartados (`development_holds`): quién apartó qué unidad, cuánto dio y hasta cuándo tiene para dar el enganche. Es una
--   tabla aparte porque `developments` se lee en público y aquí hay nombre y teléfono. Solo quien tiene el apartado
--   Propiedades la ve y la maneja (igual que los desarrollos). A lo mucho un apartado vigente por unidad.
--   Al registrar un apartado la unidad pasa a «apartada»; al concretarlo, a «vendida»; al cancelarlo (liberarlo), vuelve a
--   «disponible». Lo hace la base (trigger), así la disponibilidad que ve el público nunca queda desfasada del apartado.
--   Entra a los derechos ARCO igual que los apartados de propiedades: al cancelar se anonimiza.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

alter table developments add column if not exists payment_plans jsonb not null default '[]'::jsonb;
alter table developments drop constraint if exists developments_payment_plans_check;
alter table developments add constraint developments_payment_plans_check
  check (jsonb_typeof(payment_plans) = 'array' and jsonb_array_length(payment_plans) <= 5);

alter table developments add column if not exists reservation_amount numeric;
alter table developments drop constraint if exists developments_reservation_amount_check;
alter table developments add constraint developments_reservation_amount_check check (reservation_amount is null or reservation_amount >= 0);

alter table developments add column if not exists reservation_days integer;
alter table developments drop constraint if exists developments_reservation_days_check;
alter table developments add constraint developments_reservation_days_check check (reservation_days is null or reservation_days between 1 and 90);

create table if not exists development_holds (
  id uuid primary key default gen_random_uuid(),
  development_id uuid not null references developments(id) on delete cascade,
  unit_number text not null check (char_length(btrim(unit_number)) between 1 and 40),
  advisor_id uuid references advisors(id) on delete set null default my_advisor_id(),
  buyer_name text not null check (char_length(btrim(buyer_name)) between 1 and 120),
  buyer_phone text check (buyer_phone is null or char_length(buyer_phone) <= 30),
  amount numeric not null check (amount >= 0),
  due_date date not null,
  note text check (note is null or char_length(note) <= 300),
  status text not null default 'vigente' check (status in ('vigente', 'concretado', 'cancelado')),
  created_by text default auth.email(),
  created_at timestamptz not null default now()
);

create index if not exists idx_development_holds_development on development_holds(development_id, created_at desc);
create index if not exists idx_development_holds_due on development_holds(due_date) where status = 'vigente';
create unique index if not exists uniq_development_holds_vigente on development_holds(development_id, unit_number) where status = 'vigente';

alter table development_holds enable row level security;

drop policy if exists "Rol con apartado propiedades maneja development_holds" on development_holds;
create policy "Rol con apartado propiedades maneja development_holds" on development_holds for all
  using (has_admin_section('propiedades'))
  with check (has_admin_section('propiedades'));

-- El rol de visita (solo lectura) no escribe aquí: mismas políticas restrictivas que el resto de las tablas (0118, 0154).
drop policy if exists "Solo lectura: no inserta" on development_holds;
create policy "Solo lectura: no inserta" on development_holds as restrictive for insert to authenticated with check (not (select is_read_only_admin()));
drop policy if exists "Solo lectura: no modifica" on development_holds;
create policy "Solo lectura: no modifica" on development_holds as restrictive for update to authenticated
  using (not (select is_read_only_admin())) with check (not (select is_read_only_admin()));
drop policy if exists "Solo lectura: no borra" on development_holds;
create policy "Solo lectura: no borra" on development_holds as restrictive for delete to authenticated using (not (select is_read_only_admin()));

revoke all on development_holds from anon;
grant select, insert, update, delete on development_holds to authenticated;

-- Un apartado solo se registra para una unidad que existe en el desarrollo y que no está vendida.
create or replace function development_hold_check_unit()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  unit_status text;
begin
  select u ->> 'status' into unit_status
  from developments d, jsonb_array_elements(d.units) as u
  where d.id = new.development_id and u ->> 'number' = new.unit_number
  limit 1;
  if unit_status is null then
    raise exception 'La unidad % no existe en este desarrollo', new.unit_number using errcode = '23503';
  end if;
  if unit_status = 'vendida' then
    raise exception 'La unidad % ya está vendida', new.unit_number using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists development_holds_check_unit on development_holds;
create trigger development_holds_check_unit before insert on development_holds
  for each row execute function development_hold_check_unit();

-- El estatus de la unidad sigue al apartado: nuevo → «apartada» (si estaba disponible); concretado → «vendida»;
-- cancelado → «disponible» (si seguía apartada). Corre con los permisos de quien registra el apartado (sin security definer).
create or replace function development_hold_unit_status()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  from_status text;
  next_status text;
begin
  if tg_op = 'INSERT' and new.status = 'vigente' then
    from_status := 'disponible';
    next_status := 'apartada';
  elsif tg_op = 'UPDATE' and new.status is distinct from old.status then
    if new.status = 'concretado' then
      next_status := 'vendida';
    elsif new.status = 'cancelado' then
      from_status := 'apartada';
      next_status := 'disponible';
    end if;
  end if;

  if next_status is not null then
    update developments d
    set units = (
          select coalesce(jsonb_agg(
            case
              when e.u ->> 'number' = new.unit_number and (from_status is null or e.u ->> 'status' = from_status)
                then jsonb_set(e.u, '{status}', to_jsonb(next_status))
              else e.u
            end
            order by e.ord), '[]'::jsonb)
          from jsonb_array_elements(d.units) with ordinality as e(u, ord)
        ),
        updated_at = now()
    where d.id = new.development_id;
  end if;
  return new;
end;
$$;

drop trigger if exists development_holds_unit_status on development_holds;
create trigger development_holds_unit_status after insert or update of status on development_holds
  for each row execute function development_hold_unit_status();

-- Derechos ARCO: los apartados de desarrollos se buscan por teléfono y al cancelar se anonimizan (como los de propiedades).
create or replace function arco_sources()
returns table (tbl text, ecol text, pcol text, act text, scrub text)
language sql
immutable
as $$
  select * from (values
    ('agenda_citas',      'contact_email', 'contact_phone', 'scrub',    'contact_name = null, contact_phone = null, contact_email = null'),
    ('property_visits',   null,            'prospect_phone', 'scrub',   'prospect_name = null, prospect_phone = null'),
    ('property_holds',    null,            'buyer_phone',   'scrub',    'buyer_name = ''Anonimizado'', buyer_phone = null'),
    ('development_holds', null,            'buyer_phone',   'scrub',    'buyer_name = ''Anonimizado'', buyer_phone = null'),
    ('contact_messages',  'email',         'phone',         'delete',   null),
    ('prospectos',        'email',         'phone',         'delete',   null),
    ('property_alerts',   'email',         'phone',         'delete',   null),
    ('clients',           'email',         'phone',         'retain',   null)
  ) as s(tbl, ecol, pcol, act, scrub)
$$;

revoke execute on function arco_sources() from public, anon, authenticated;

-- ─────────────────────────────────────────────
-- Contraseña del portal solo con permiso y domicilio por partes desde el registro (2026-12-14)
--
-- 1. La contraseña del portal de crédito del cliente (INFONAVIT/FOVISSSTE/banco) ya se guardaba cifrada (0074), pero
--    cualquiera con el apartado «clientes» la recibía en claro, y además de TODOS los clientes a la vez: la lista de Clientes
--    leía `clients_decrypted`, que la descifraba en cada fila. Ahora:
--    · Ver una contraseña es un permiso aparte: el apartado «contrasenas_portal» (se da por rol en /admin/roles; de entrada
--      solo lo tiene el rol «admin»). El rol de solo lectura nunca las ve.
--    · `clients_decrypted` ya NO trae la contraseña (el nombre se queda para no romper la app desplegada): trae
--      `tiene_contrasena_portal` (sí/no). Para verla, la pantalla llama a client_portal_password(id), una por una, y cada
--      consulta queda en client_portal_password_views (quién y cuándo; solo lo ve quien tiene «roles»).
--    · `perfilamientos_comprador_decrypted` sigue descifrando, pero solo para quien tenga el permiso; los demás reciben null.
--    · Guardar una contraseña nueva NO necesita el permiso (el asesor la captura del cliente): es de solo escritura.
--    · Como la pantalla ya no recibe la contraseña, guardar con `contrasena_portal = null` CONSERVA la que había (si no, cada
--      vez que alguien sin permiso guardara el cliente o el perfilamiento la borraría). Para borrarla a propósito se guarda
--      una cadena vacía ('').
-- 2. `clients_decrypted` no traía `tags` ni `purchase_date` (0139): al editar un cliente se perdían sus etiquetas y su fecha
--    de compra. Ahora trae todas las columnas de `clients` menos la contraseña (supabase/testdb/tests/46_… lo vigila).
-- 3. El enlace de registro (client_intake_submit, 0116) acepta el domicilio por partes (calle y número, colonia, municipio,
--    estado, C.P. y teléfono de casa: las mismas columnas `dh_*` de la Solicitud de avalúo/crédito) además del domicilio de
--    una línea.
-- (bloque re-ejecutable)
-- ─────────────────────────────────────────────

-- ── 1. Quién puede ver la contraseña ──
-- El administrador la sigue viendo; a cualquier otro rol se le da desde /admin/roles.
update admin_roles
set sections = array_append(sections, 'contrasenas_portal')
where slug = 'admin' and not ('contrasenas_portal' = any(sections));

create or replace function can_view_portal_passwords()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select has_admin_section('clientes') and has_admin_section('contrasenas_portal') and not is_read_only_admin();
$$;
revoke all on function can_view_portal_passwords() from public, anon;
grant execute on function can_view_portal_passwords() to authenticated;

-- Descifra solo para quien tiene el permiso; a los demás les regresa null (antes lanzaba un error, y quien tenía «clientes»
-- siempre la veía). La usan la vista del perfilamiento y client_portal_password.
create or replace function _decrypt_portal_password(value text)
returns text
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
declare
  key text;
begin
  if value is null or value = '' then
    return null;
  end if;
  if not can_view_portal_passwords() then
    return null;
  end if;
  if left(value, 6) <> 'encv1:' then
    return value; -- fila que aún no se migró (no debería pasar después de 0074)
  end if;
  key := _portal_password_key();
  if key is null then
    raise exception 'portal_password_key no está configurada en Vault — ver instrucciones en schema.sql';
  end if;
  return pgp_sym_decrypt(decode(substring(value from 7), 'base64'), key);
end;
$$;
revoke all on function _decrypt_portal_password(text) from public, anon;
grant execute on function _decrypt_portal_password(text) to authenticated;

-- Al guardar: null = «no la toques» (la pantalla ya no la recibe), '' = bórrala, cualquier otro texto = la nueva (se cifra).
create or replace function _encrypt_portal_password_trigger()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'UPDATE' and new.contrasena_portal is null then
    new.contrasena_portal := old.contrasena_portal;
    return new;
  end if;
  new.contrasena_portal := _encrypt_portal_password(new.contrasena_portal); -- '' → null
  return new;
end;
$$;
revoke all on function _encrypt_portal_password_trigger() from public, anon, authenticated;

-- Quién vio qué contraseña y cuándo.
create table if not exists client_portal_password_views (
  id bigint generated always as identity primary key,
  client_id uuid references clients(id) on delete cascade,
  viewed_by text,
  viewed_at timestamptz not null default now()
);
create index if not exists idx_client_portal_password_views_client on client_portal_password_views(client_id, viewed_at desc);

alter table client_portal_password_views enable row level security;

drop policy if exists "Roles con apartado roles ven quién consultó contraseñas" on client_portal_password_views;
create policy "Roles con apartado roles ven quién consultó contraseñas" on client_portal_password_views for select
  using (has_admin_section('roles'));

-- Nadie escribe directo: solo client_portal_password (abajo). Igual lleva las 3 políticas de solo lectura (0118).
revoke insert, update, delete, truncate on client_portal_password_views from anon, authenticated;
drop policy if exists "Solo lectura: no inserta" on client_portal_password_views;
create policy "Solo lectura: no inserta" on client_portal_password_views as restrictive for insert to authenticated with check (not (select is_read_only_admin()));
drop policy if exists "Solo lectura: no modifica" on client_portal_password_views;
create policy "Solo lectura: no modifica" on client_portal_password_views as restrictive for update to authenticated
  using (not (select is_read_only_admin())) with check (not (select is_read_only_admin()));
drop policy if exists "Solo lectura: no borra" on client_portal_password_views;
create policy "Solo lectura: no borra" on client_portal_password_views as restrictive for delete to authenticated using (not (select is_read_only_admin()));

-- La contraseña de UN cliente, en claro, para quien tiene el permiso (y queda registrado). Sin contraseña guardada → null.
create or replace function client_portal_password(p_client_id uuid)
returns text
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  stored text;
begin
  if is_read_only_admin() then
    raise exception 'Tu rol es de solo lectura' using errcode = '42501';
  end if;
  if not can_view_portal_passwords() then
    raise exception 'Tu rol no tiene permiso para ver las contraseñas del portal de los clientes' using errcode = '42501';
  end if;
  select contrasena_portal into stored from clients where id = p_client_id;
  if stored is null then
    return null;
  end if;
  insert into client_portal_password_views (client_id, viewed_by) values (p_client_id, auth.email());
  return _decrypt_portal_password(stored);
end;
$$;
revoke all on function client_portal_password(uuid) from public, anon;
grant execute on function client_portal_password(uuid) to authenticated;

-- La vista que lee la app: todas las columnas de `clients` menos la contraseña, más si tiene una guardada. `drop` porque
-- `create or replace view` no deja quitar columnas. Si se agrega una columna a `clients`, agrégala aquí también (la prueba
-- 46 de supabase/testdb falla si falta). Va sin `profile` (el jsonb de 0005): la tabla de producción es anterior a 0005 y
-- no la tiene, y la app nunca la ha leído de aquí.
drop view if exists clients_decrypted;
create view clients_decrypted
with (security_invoker = true) as
select
  id, name, type, email, phone, notes, active, created_at, updated_at,
  nss, (contrasena_portal is not null) as tiene_contrasena_portal, numero_credito,
  referencia1_nombre, referencia1_telefono, referencia1_correo, referencia1_direccion,
  referencia2_nombre, referencia2_telefono, referencia2_correo, referencia2_direccion,
  razon_social, registro_patronal, tel_empresa, financiamiento,
  fecha_nacimiento, estado_civil, domicilio, rfc, curp, identificacion_oficial,
  dh_apellido_paterno, dh_apellido_materno, dh_nombres, dh_curp, dh_rfc,
  dh_calle_numero, dh_colonia, dh_municipio, dh_estado, dh_codigo_postal,
  dh_telefono_casa, dh_telefono_trabajo, dh_telefono_celular,
  tags, purchase_date
from clients;
grant select on clients_decrypted to authenticated;

-- ── 3. Enlace de registro: domicilio por partes ──
-- Igual que en 0116, más las columnas del domicilio por partes (en mayúsculas, como las pide el formato INFONAVIT). Si el
-- formulario no manda el domicilio de una línea, se arma con las partes.
create or replace function client_intake_submit(p_token text, p_data jsonb, p_consent_version text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  l client_intake_links;
  d jsonb := coalesce(p_data, '{}'::jsonb);
  nm text := left(btrim(coalesce(d ->> 'name', '')), 120);
  ph text := left(btrim(coalesce(d ->> 'phone', '')), 30);
  em text := lower(left(btrim(coalesce(d ->> 'email', '')), 160));
  bd_text text := btrim(coalesce(d ->> 'fecha_nacimiento', ''));
  bd date;
  civil text := btrim(coalesce(d ->> 'estado_civil', ''));
  v_rfc text := upper(btrim(coalesce(d ->> 'rfc', '')));
  v_curp text := upper(btrim(coalesce(d ->> 'curp', '')));
  v_calle text := upper(left(btrim(coalesce(d ->> 'dh_calle_numero', '')), 160));
  v_colonia text := upper(left(btrim(coalesce(d ->> 'dh_colonia', '')), 120));
  v_municipio text := upper(left(btrim(coalesce(d ->> 'dh_municipio', '')), 120));
  v_estado text := upper(left(btrim(coalesce(d ->> 'dh_estado', '')), 60));
  v_cp text := left(regexp_replace(coalesce(d ->> 'dh_codigo_postal', ''), '\D', '', 'g'), 5);
  v_tel_casa text := left(btrim(coalesce(d ->> 'dh_telefono_casa', '')), 30);
  v_domicilio text := left(btrim(coalesce(d ->> 'domicilio', '')), 300);
  buyer boolean;
  seller boolean;
  new_id uuid;
  headers json;
  ip text;
  agent text;
begin
  perform enforce_public_rate_limit('client_intake', 10, 100);

  select * into l from client_intake_links where token = p_token for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'invalido'); end if;
  if l.revoked_at is not null then return jsonb_build_object('ok', false, 'error', 'revocado'); end if;
  if l.submitted_at is not null then return jsonb_build_object('ok', false, 'error', 'usado'); end if;
  if now() > l.expires_at then return jsonb_build_object('ok', false, 'error', 'expirado'); end if;

  if coalesce(btrim(p_consent_version), '') = '' then return jsonb_build_object('ok', false, 'error', 'consent_required'); end if;
  if char_length(nm) < 3 then return jsonb_build_object('ok', false, 'error', 'name_required'); end if;
  if char_length(regexp_replace(ph, '\D', '', 'g')) < 10 then return jsonb_build_object('ok', false, 'error', 'phone_invalid'); end if;
  if em <> '' and em !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then return jsonb_build_object('ok', false, 'error', 'email_invalid'); end if;
  if v_rfc <> '' and v_rfc !~ '^[A-ZÑ&]{4}[0-9]{6}[A-Z0-9]{3}$' then return jsonb_build_object('ok', false, 'error', 'rfc_invalid'); end if;
  if v_curp <> '' and v_curp !~ '^[A-Z]{4}[0-9]{6}[HM][A-Z]{5}[A-Z0-9]{2}$' then return jsonb_build_object('ok', false, 'error', 'curp_invalid'); end if;
  if civil <> '' and civil not in ('Soltero', 'Casado', 'Divorciado', 'Viudo', 'Unión libre') then return jsonb_build_object('ok', false, 'error', 'civil_invalid'); end if;
  if bd_text <> '' then
    begin
      bd := bd_text::date;
    exception when others then
      return jsonb_build_object('ok', false, 'error', 'date_invalid');
    end;
    if bd > current_date or bd < date '1900-01-01' then return jsonb_build_object('ok', false, 'error', 'date_invalid'); end if;
  end if;

  if v_domicilio = '' then
    v_domicilio := left(array_to_string(array_remove(array[
      nullif(v_calle, ''), nullif(v_colonia, ''), nullif(v_municipio, ''), nullif(v_estado, ''),
      case when v_cp <> '' then 'C.P. ' || v_cp end
    ], null), ', '), 300);
  end if;

  buyer := l.type <> 'vendedor';
  seller := l.type <> 'comprador';

  insert into clients (
    name, type, email, phone, notes, active,
    fecha_nacimiento, estado_civil, domicilio, rfc, curp, identificacion_oficial,
    dh_calle_numero, dh_colonia, dh_municipio, dh_estado, dh_codigo_postal, dh_telefono_casa,
    nss, razon_social, registro_patronal, tel_empresa,
    referencia1_nombre, referencia1_telefono, referencia1_correo, referencia1_direccion,
    referencia2_nombre, referencia2_telefono, referencia2_correo, referencia2_direccion,
    numero_credito
  ) values (
    nm, l.type, nullif(em, ''), ph,
    'Datos capturados por el cliente desde el enlace de registro' || case when l.label is null then '.' else ' («' || l.label || '»).' end,
    true,
    bd, nullif(civil, ''),
    nullif(v_domicilio, ''),
    nullif(v_rfc, ''), nullif(v_curp, ''),
    nullif(left(btrim(coalesce(d ->> 'identificacion_oficial', '')), 60), ''),
    nullif(v_calle, ''), nullif(v_colonia, ''), nullif(v_municipio, ''), nullif(v_estado, ''), nullif(v_cp, ''), nullif(v_tel_casa, ''),
    case when buyer then nullif(left(btrim(coalesce(d ->> 'nss', '')), 20), '') end,
    case when buyer then nullif(left(btrim(coalesce(d ->> 'razon_social', '')), 160), '') end,
    case when buyer then nullif(left(btrim(coalesce(d ->> 'registro_patronal', '')), 40), '') end,
    case when buyer then nullif(left(btrim(coalesce(d ->> 'tel_empresa', '')), 30), '') end,
    case when buyer then nullif(left(btrim(coalesce(d ->> 'referencia1_nombre', '')), 120), '') end,
    case when buyer then nullif(left(btrim(coalesce(d ->> 'referencia1_telefono', '')), 30), '') end,
    case when buyer then nullif(left(btrim(coalesce(d ->> 'referencia1_correo', '')), 160), '') end,
    case when buyer then nullif(left(btrim(coalesce(d ->> 'referencia1_direccion', '')), 300), '') end,
    case when buyer then nullif(left(btrim(coalesce(d ->> 'referencia2_nombre', '')), 120), '') end,
    case when buyer then nullif(left(btrim(coalesce(d ->> 'referencia2_telefono', '')), 30), '') end,
    case when buyer then nullif(left(btrim(coalesce(d ->> 'referencia2_correo', '')), 160), '') end,
    case when buyer then nullif(left(btrim(coalesce(d ->> 'referencia2_direccion', '')), 300), '') end,
    case when seller then nullif(left(btrim(coalesce(d ->> 'numero_credito', '')), 40), '') end
  ) returning id into new_id;

  update client_intake_links set submitted_at = now(), client_id = new_id where id = l.id;

  headers := nullif(current_setting('request.headers', true), '')::json;
  ip := nullif(trim(split_part(coalesce(headers ->> 'x-forwarded-for', headers ->> 'cf-connecting-ip', ''), ',', 1)), '');
  agent := left(coalesce(headers ->> 'user-agent', ''), 300);
  insert into privacy_consents (client_id, intake_link_id, consent_version, accepted_ip, accepted_agent)
  values (new_id, l.id, p_consent_version, ip, agent);

  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function client_intake_submit(text, jsonb, text) from public;
grant execute on function client_intake_submit(text, jsonb, text) to anon, authenticated;

-- Que PostgREST vea la vista y las funciones nuevas sin esperar.
notify pgrst, 'reload schema';

-- ─────────────────────────────────────────────
-- Locales comerciales con apartado propio (2026-12-18)
-- Los locales comerciales (tipo `local_comercial`) ya no se listan en /propiedades junto con casas y departamentos:
-- tienen su propio apartado público, /locales-comerciales (como /terrenos y /naves-industriales). El apartado filtra por
-- `properties.type = 'local_comercial'`, así que los locales ya publicados pasan solos, sin tocarlos.
-- 1. El tipo se asegura en el catálogo (si alguien lo había borrado o el proyecto es nuevo).
-- 2. Por si algún local se dio de alta con otra clave parecida (p. ej. «Locales» → `locales`), se pasa a
--    `local_comercial` y esa clave, ya sin propiedades, se quita del catálogo para que no quede un tipo duplicado vacío.
-- (bloque re-ejecutable)
-- ─────────────────────────────────────────────

insert into property_types (key, label) values ('local_comercial', 'Local Comercial')
on conflict (key) do nothing;

update properties set type = 'local_comercial'
where type in ('local', 'locales', 'locales_comerciales', 'local_comerciales', 'localcomercial');

delete from property_types pt
where pt.key in ('local', 'locales', 'locales_comerciales', 'local_comerciales', 'localcomercial')
  and not exists (select 1 from properties p where p.type = pt.key);
-- ─────────────────────────────────────────────
-- Zonas por colonia: Francisco I. Madero (Chávez), San Pedro y Matamoros (2026-12-21)
-- Igual que la 0084 (Torreón, Gómez Palacio y Lerdo): una fila en `zones` por cada colonia, fraccionamiento, ejido y ranchería
-- de los tres municipios de Coahuila, con nombre "<Ciudad> - <Colonia>", más la zona de ciudad sola ("Matamoros",
-- "Francisco I. Madero", "San Pedro") para propiedades sin colonia precisa. Francisco I. Madero es la cabecera que en la
-- región se conoce como Chávez.
--
-- La lista sale completa del catálogo de códigos postales de SEPOMEX (municipios 05009, 05017 y 05033), sin oficinas ni
-- "grandes usuarios". Las ampliaciones van como "Ampliación <Colonia>". Cuando una colonia de la ciudad y un ejido se llaman
-- igual, el ejido lleva "(Ejido)" o "(Ranchería)" para no confundirlos.
--
-- Los precios por m² de construcción y de terreno son un ESTIMADO de mercado por tipo de zona (centro / residencial /
-- fraccionamiento / colonia / parque industrial / ejido-ranchería), a partir de anuncios públicos (Inmuebles24, Vivanuncios,
-- Propiedades.com, Mercado Libre) — NO son un avalúo catastral colonia por colonia. Se editan cuando se quiera en /admin/zonas.
--
-- ON CONFLICT DO NOTHING: si se vuelve a correr, o si alguna ya se había agregado a mano con el mismo nombre, no duplica ni
-- pisa el precio capturado.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

-- 690 filas
insert into zones (name, price_per_m2, land_price_per_m2) values
  -- Matamoros
  ('Matamoros', 6000, 1000),
  ('Matamoros - Matamoros de La Laguna Centro', 8000, 2000),
  ('Matamoros - Portal del Sol', 9500, 2200),
  ('Matamoros - Residencial Lumbavalca', 9500, 2200),
  ('Matamoros - Residencial Punta Laguna', 9500, 2200),
  ('Matamoros - Rincón del Valle', 9500, 2200),
  ('Matamoros - Villas Santa Cecilia', 9500, 2200),
  ('Matamoros - Ladrillera', 7500, 1500),
  ('Matamoros - Las Carolinas', 7500, 1500),
  ('Matamoros - 21 de Marzo', 6000, 1000),
  ('Matamoros - 29 de Junio', 6000, 1000),
  ('Matamoros - Ampliación 29 de Junio', 6000, 1000),
  ('Matamoros - Ampliación Carolinas', 6000, 1000),
  ('Matamoros - Ampliación José Santos Valdez', 6000, 1000),
  ('Matamoros - Ampliación Matamoros', 6000, 1000),
  ('Matamoros - Andalucía', 6000, 1000),
  ('Matamoros - Aureliano Barajas', 6000, 1000),
  ('Matamoros - Año de Juárez', 6000, 1000),
  ('Matamoros - Baltazar Agüero', 6000, 1000),
  ('Matamoros - Benito Juárez', 6000, 1000),
  ('Matamoros - Ejidal', 6000, 1000),
  ('Matamoros - Ejidal y Deportiva', 6000, 1000),
  ('Matamoros - El Chalet', 6000, 1000),
  ('Matamoros - Emiliano Zapata', 6000, 1000),
  ('Matamoros - Enrique Martínez y Martínez', 6000, 1000),
  ('Matamoros - Eulalio Gutiérrez Treviño', 6000, 1000),
  ('Matamoros - Ex-Hacienda Los Angeles', 6000, 1000),
  ('Matamoros - Ferrocarril', 6000, 1000),
  ('Matamoros - Francisco I Madero', 6000, 1000),
  ('Matamoros - Francisco Villa', 6000, 1000),
  ('Matamoros - Galeme', 6000, 1000),
  ('Matamoros - Hortaliza', 6000, 1000),
  ('Matamoros - Ignacio Zaragoza', 6000, 1000),
  ('Matamoros - Independencia', 6000, 1000),
  ('Matamoros - Jacinto Argumedo', 6000, 1000),
  ('Matamoros - Jardines de Oriente', 6000, 1000),
  ('Matamoros - Jesús Aguilera Luna', 6000, 1000),
  ('Matamoros - Jesús Ríos Rueda I', 6000, 1000),
  ('Matamoros - Jesús Ríos Rueda II', 6000, 1000),
  ('Matamoros - José Ayup Tedy', 6000, 1000),
  ('Matamoros - José Lopez Portillo', 6000, 1000),
  ('Matamoros - José Santos Valdez', 6000, 1000),
  ('Matamoros - José T Luna', 6000, 1000),
  ('Matamoros - Las Fuentes', 6000, 1000),
  ('Matamoros - Las Nogaleras', 6000, 1000),
  ('Matamoros - Luis Donaldo Colosio', 6000, 1000),
  ('Matamoros - Lázaro Cárdenas', 6000, 1000),
  ('Matamoros - Manuel Muñoz Olivares', 6000, 1000),
  ('Matamoros - Maravillas', 6000, 1000),
  ('Matamoros - Mariano Matamoros', 6000, 1000),
  ('Matamoros - Miguel Hidalgo', 6000, 1000),
  ('Matamoros - Monte Calvario', 6000, 1000),
  ('Matamoros - Nogal', 6000, 1000),
  ('Matamoros - Obrera', 6000, 1000),
  ('Matamoros - Oscar González', 6000, 1000),
  ('Matamoros - Rosa Rodriguez de Ordaz', 6000, 1000),
  ('Matamoros - Rosalinda Ramírez Esquivel', 6000, 1000),
  ('Matamoros - San Miguel', 6000, 1000),
  ('Matamoros - Santa Mónica', 6000, 1000),
  ('Matamoros - Santo Tomas', 6000, 1000),
  ('Matamoros - Sector 3 Ejidal', 6000, 1000),
  ('Matamoros - Valle Hermoso', 6000, 1000),
  ('Matamoros - Vega de Marrufo', 6000, 1000),
  ('Matamoros - Zaragoza', 6000, 1000),
  ('Matamoros - Albia [Granja]', 3200, 350),
  ('Matamoros - Aldali (La Aurora)', 3200, 350),
  ('Matamoros - Andalucía (Ejido)', 3200, 350),
  ('Matamoros - Asturias', 3200, 350),
  ('Matamoros - Atalaya', 3200, 350),
  ('Matamoros - Benavides (Morelos Uno)', 3200, 350),
  ('Matamoros - Benito Juárez (Ejido)', 3200, 350),
  ('Matamoros - Bozanes', 3200, 350),
  ('Matamoros - Báscula la Sandillita', 3200, 350),
  ('Matamoros - Campo Espiguero del Cuate', 3200, 350),
  ('Matamoros - Cannán', 3200, 350),
  ('Matamoros - Carolinas Uno', 3200, 350),
  ('Matamoros - Compuertas', 3200, 350),
  ('Matamoros - Congregación Sacrificio (El Dólar)', 3200, 350),
  ('Matamoros - Corea', 3200, 350),
  ('Matamoros - Corona', 3200, 350),
  ('Matamoros - Doña Margarita (Monclova) [Establo]', 3200, 350),
  ('Matamoros - El Arenal', 3200, 350),
  ('Matamoros - El Bastan', 3200, 350),
  ('Matamoros - El Cambio', 3200, 350),
  ('Matamoros - El Cariño', 3200, 350),
  ('Matamoros - El Carmen', 3200, 350),
  ('Matamoros - El Cinco', 3200, 350),
  ('Matamoros - El Consuelo', 3200, 350),
  ('Matamoros - El Consuelo [Establo]', 3200, 350),
  ('Matamoros - El Coyote', 3200, 350),
  ('Matamoros - El Cuatro (Valladolid Norte)', 3200, 350),
  ('Matamoros - El Cuije', 3200, 350),
  ('Matamoros - El Dólar', 3200, 350),
  ('Matamoros - El Estanque (Sector Cuatro Andalucía)', 3200, 350),
  ('Matamoros - El Fuerte', 3200, 350),
  ('Matamoros - El Fénix [Establo]', 3200, 350),
  ('Matamoros - El Loco', 3200, 350),
  ('Matamoros - El Milagro de Fresneo', 3200, 350),
  ('Matamoros - El Olivo', 3200, 350),
  ('Matamoros - El Pacífico', 3200, 350),
  ('Matamoros - El Parreño', 3200, 350),
  ('Matamoros - El Pilar', 3200, 350),
  ('Matamoros - El Pilar (Vigo)', 3200, 350),
  ('Matamoros - El Refugio', 3200, 350),
  ('Matamoros - El Rocío [Granja]', 3200, 350),
  ('Matamoros - El Sacrificio', 3200, 350),
  ('Matamoros - El Tejabán', 3200, 350),
  ('Matamoros - Elena (Baracaldo)', 3200, 350),
  ('Matamoros - Entronque Congregación Hidalgo', 3200, 350),
  ('Matamoros - Escuadrón Doscientos Uno', 3200, 350),
  ('Matamoros - Filipinas', 3200, 350),
  ('Matamoros - Filipinas (Lampacitos)', 3200, 350),
  ('Matamoros - Fresno del Sur (El Fresno)', 3200, 350),
  ('Matamoros - Gracielas A', 3200, 350),
  ('Matamoros - Granada', 3200, 350),
  ('Matamoros - Granada Dos', 3200, 350),
  ('Matamoros - Granada Noria Setecientos Sesenta y Siete', 3200, 350),
  ('Matamoros - Granada Número Cuatro [Sociedad de Producción]', 3200, 350),
  ('Matamoros - Guadalupe [Establo]', 3200, 350),
  ('Matamoros - Guadalupe Victoria', 3200, 350),
  ('Matamoros - Hidalgo', 3200, 350),
  ('Matamoros - Hormiguero', 3200, 350),
  ('Matamoros - Ignacio Zaragoza (La Crisis)', 3200, 350),
  ('Matamoros - Irlanda', 3200, 350),
  ('Matamoros - La Azufrera', 3200, 350),
  ('Matamoros - La Batalla', 3200, 350),
  ('Matamoros - La Enramada', 3200, 350),
  ('Matamoros - La Escondida', 3200, 350),
  ('Matamoros - La Esperanza', 3200, 350),
  ('Matamoros - La Flor de Mayo y la Barca', 3200, 350),
  ('Matamoros - La Fortuna', 3200, 350),
  ('Matamoros - La Garcita', 3200, 350),
  ('Matamoros - La Garcita [Granja]', 3200, 350),
  ('Matamoros - La Gavia', 3200, 350),
  ('Matamoros - La Grulla', 3200, 350),
  ('Matamoros - La Libertad', 3200, 350),
  ('Matamoros - La Luz', 3200, 350),
  ('Matamoros - La Noria Número Cuatro', 3200, 350),
  ('Matamoros - La Noria Tres', 3200, 350),
  ('Matamoros - La Palma', 3200, 350),
  ('Matamoros - La Pola', 3200, 350),
  ('Matamoros - La Rosalera [Establo]', 3200, 350),
  ('Matamoros - Las Enramadas', 3200, 350),
  ('Matamoros - Las Margaritas', 3200, 350),
  ('Matamoros - Las Palmas', 3200, 350),
  ('Matamoros - Las Palomas', 3200, 350),
  ('Matamoros - Los Alfredos', 3200, 350),
  ('Matamoros - Los Morales [Establo]', 3200, 350),
  ('Matamoros - Los Olivos', 3200, 350),
  ('Matamoros - Los Ángeles', 3200, 350),
  ('Matamoros - Manantial', 3200, 350),
  ('Matamoros - Mapulas', 3200, 350),
  ('Matamoros - Maravillas (Ejido)', 3200, 350),
  ('Matamoros - Maravillas [Establo]', 3200, 350),
  ('Matamoros - Matamoros Seis A (La Niña)', 3200, 350),
  ('Matamoros - Monte Alegre', 3200, 350),
  ('Matamoros - Monte Alegre [Establo]', 3200, 350),
  ('Matamoros - Monte Carlo', 3200, 350),
  ('Matamoros - Montolleras', 3200, 350),
  ('Matamoros - Morelos Dos (Bilbao)', 3200, 350),
  ('Matamoros - Nidia Edith', 3200, 350),
  ('Matamoros - Noacan', 3200, 350),
  ('Matamoros - Noacan (No que No)', 3200, 350),
  ('Matamoros - Noria del Ejido Compuertas', 3200, 350),
  ('Matamoros - Noria Número Dos del Ejido Buen Abrigo (La Selva)', 3200, 350),
  ('Matamoros - Nueva Soledad', 3200, 350),
  ('Matamoros - Nuevo Mieleras (La Tres)', 3200, 350),
  ('Matamoros - Otto el Cambio', 3200, 350),
  ('Matamoros - Petronilas', 3200, 350),
  ('Matamoros - Puerto el Perico', 3200, 350),
  ('Matamoros - Purísima', 3200, 350),
  ('Matamoros - Rancho de Afuera', 3200, 350),
  ('Matamoros - Redención Agraria', 3200, 350),
  ('Matamoros - Residencial 21', 3200, 350),
  ('Matamoros - San Antonio del Alto', 3200, 350),
  ('Matamoros - San Antonio del Coyote', 3200, 350),
  ('Matamoros - San Felipe Aguanaval', 3200, 350),
  ('Matamoros - San Francisco Aguanaval', 3200, 350),
  ('Matamoros - San Gerardo [Granja]', 3200, 350),
  ('Matamoros - San Isidro', 3200, 350),
  ('Matamoros - San José de los Emilianos', 3200, 350),
  ('Matamoros - San Julián', 3200, 350),
  ('Matamoros - San Pablo Guelatao', 3200, 350),
  ('Matamoros - Santa Ana del Pilar', 3200, 350),
  ('Matamoros - Santa Anita [Granja]', 3200, 350),
  ('Matamoros - Santa Brígida', 3200, 350),
  ('Matamoros - Santa Cecilia', 3200, 350),
  ('Matamoros - Santo Niño Aguanaval', 3200, 350),
  ('Matamoros - Solima', 3200, 350),
  ('Matamoros - Solima Dos [Grupo de Responsabilidad Solidaria]', 3200, 350),
  ('Matamoros - Solís', 3200, 350),
  ('Matamoros - Tierra Blanca', 3200, 350),
  ('Matamoros - Torazo', 3200, 350),
  ('Matamoros - Torreón [Granja]', 3200, 350),
  ('Matamoros - Unión del Barrial', 3200, 350),
  ('Matamoros - Veinte de Noviembre', 3200, 350),
  ('Matamoros - Veintiuno de Marzo (La Reforma)', 3200, 350),
  ('Matamoros - Vicente Guerrero', 3200, 350),
  ('Matamoros - Vizcaya', 3200, 350),
  -- Francisco I. Madero
  ('Francisco I. Madero', 5200, 800),
  ('Francisco I. Madero - Francisco I. Madero Centro', 7000, 1800),
  ('Francisco I. Madero - Cerrada San Alberto', 8000, 1600),
  ('Francisco I. Madero - Las Gabrielas', 8000, 1600),
  ('Francisco I. Madero - Residencial Paraíso', 8000, 1600),
  ('Francisco I. Madero - 5 de Abril', 6500, 1200),
  ('Francisco I. Madero - Madero', 6500, 1200),
  ('Francisco I. Madero - Madero III', 6500, 1200),
  ('Francisco I. Madero - Pueblo Nuevo', 6500, 1200),
  ('Francisco I. Madero - San Alberto', 6500, 1200),
  ('Francisco I. Madero - San Francisco', 6500, 1200),
  ('Francisco I. Madero - Solidaridad', 6500, 1200),
  ('Francisco I. Madero - 2 de Marzo', 5200, 800),
  ('Francisco I. Madero - 7 de Abril', 5200, 800),
  ('Francisco I. Madero - 8 de Abril', 5200, 800),
  ('Francisco I. Madero - Ampliación Las Vegas', 5200, 800),
  ('Francisco I. Madero - Ampliación Nuevo Jaboncillo', 5200, 800),
  ('Francisco I. Madero - Benito Juárez', 5200, 800),
  ('Francisco I. Madero - Corralitos', 5200, 800),
  ('Francisco I. Madero - Fresno del Norte', 5200, 800),
  ('Francisco I. Madero - Gonzalo Chávez', 5200, 800),
  ('Francisco I. Madero - Gustavo Díaz Ordaz', 5200, 800),
  ('Francisco I. Madero - Insurgentes', 5200, 800),
  ('Francisco I. Madero - Isaura Chávez de Montemayor', 5200, 800),
  ('Francisco I. Madero - Las Brisas', 5200, 800),
  ('Francisco I. Madero - Las Vegas', 5200, 800),
  ('Francisco I. Madero - Madero II', 5200, 800),
  ('Francisco I. Madero - Montemayor', 5200, 800),
  ('Francisco I. Madero - Nuevo Jaboncillo', 5200, 800),
  ('Francisco I. Madero - Nuevo Linares', 5200, 800),
  ('Francisco I. Madero - Nuevo Madero', 5200, 800),
  ('Francisco I. Madero - Obrera', 5200, 800),
  ('Francisco I. Madero - Sector Seis', 5200, 800),
  ('Francisco I. Madero - Sector Siete', 5200, 800),
  ('Francisco I. Madero - Torres del PRI', 5200, 800),
  ('Francisco I. Madero - Zaragoza', 5200, 800),
  ('Francisco I. Madero - 3 Marías (Carril Francisco I. Madero) [Granja]', 2800, 300),
  ('Francisco I. Madero - Alamito', 2800, 300),
  ('Francisco I. Madero - Alamito (Ignacio Martínez Tricio)', 2800, 300),
  ('Francisco I. Madero - Alberto Ibarra Moreno', 2800, 300),
  ('Francisco I. Madero - Alejandro', 2800, 300),
  ('Francisco I. Madero - Alonso Tegui', 2800, 300),
  ('Francisco I. Madero - Amabiscar', 2800, 300),
  ('Francisco I. Madero - Ampuero (Las Vegas)', 2800, 300),
  ('Francisco I. Madero - Andalucía', 2800, 300),
  ('Francisco I. Madero - Arturo Robles', 2800, 300),
  ('Francisco I. Madero - Batopilas', 2800, 300),
  ('Francisco I. Madero - Benito Juárez (Ejido)', 2800, 300),
  ('Francisco I. Madero - Benito Valenzuela', 2800, 300),
  ('Francisco I. Madero - Benjamín Perales', 2800, 300),
  ('Francisco I. Madero - Benjamín Rivera González', 2800, 300),
  ('Francisco I. Madero - Beta San Gabriel', 2800, 300),
  ('Francisco I. Madero - Buenavista', 2800, 300),
  ('Francisco I. Madero - Buenavista de Arriba', 2800, 300),
  ('Francisco I. Madero - Caseta Treinta y Cinco más 432', 2800, 300),
  ('Francisco I. Madero - Castrejana', 2800, 300),
  ('Francisco I. Madero - Charcos de Risa', 2800, 300),
  ('Francisco I. Madero - Colón', 2800, 300),
  ('Francisco I. Madero - Covadonga', 2800, 300),
  ('Francisco I. Madero - Cántabro Progreso (El Veintiocho)', 2800, 300),
  ('Francisco I. Madero - David Flores', 2800, 300),
  ('Francisco I. Madero - De los Santos', 2800, 300),
  ('Francisco I. Madero - De los Santos [Caprinocultores]', 2800, 300),
  ('Francisco I. Madero - Diana', 2800, 300),
  ('Francisco I. Madero - Dieciocho de Marzo', 2800, 300),
  ('Francisco I. Madero - El Botecito', 2800, 300),
  ('Francisco I. Madero - El Camarón', 2800, 300),
  ('Francisco I. Madero - El Cañón', 2800, 300),
  ('Francisco I. Madero - El Chaparro', 2800, 300),
  ('Francisco I. Madero - El Cinco', 2800, 300),
  ('Francisco I. Madero - El Cántabro', 2800, 300),
  ('Francisco I. Madero - El Dorado', 2800, 300),
  ('Francisco I. Madero - El Ebro', 2800, 300),
  ('Francisco I. Madero - El Encanto', 2800, 300),
  ('Francisco I. Madero - El Lequeitio', 2800, 300),
  ('Francisco I. Madero - El León', 2800, 300),
  ('Francisco I. Madero - El Milagro', 2800, 300),
  ('Francisco I. Madero - El Milagro (Güero)', 2800, 300),
  ('Francisco I. Madero - El Miño', 2800, 300),
  ('Francisco I. Madero - El Once (Guillermo Garza)', 2800, 300),
  ('Francisco I. Madero - El Porvenir (El Porvenir de Arriba)', 2800, 300),
  ('Francisco I. Madero - El Porvenir [Granja]', 2800, 300),
  ('Francisco I. Madero - El Refugio', 2800, 300),
  ('Francisco I. Madero - El Relicario', 2800, 300),
  ('Francisco I. Madero - El Rosario', 2800, 300),
  ('Francisco I. Madero - El Sella', 2800, 300),
  ('Francisco I. Madero - El Trébol Dos', 2800, 300),
  ('Francisco I. Madero - El Venado', 2800, 300),
  ('Francisco I. Madero - Eliud Martínez', 2800, 300),
  ('Francisco I. Madero - Ernesto Sedma (Noria Buenavista)', 2800, 300),
  ('Francisco I. Madero - Esfuerzo Campesino (Andrés Posada)', 2800, 300),
  ('Francisco I. Madero - Estanque Caballo Blanco [Granja]', 2800, 300),
  ('Francisco I. Madero - Felipe Ángeles', 2800, 300),
  ('Francisco I. Madero - Finisterre', 2800, 300),
  ('Francisco I. Madero - Florencia', 2800, 300),
  ('Francisco I. Madero - Florida la Libertad', 2800, 300),
  ('Francisco I. Madero - Francisco Aranzaba', 2800, 300),
  ('Francisco I. Madero - Francisco de la Torre', 2800, 300),
  ('Francisco I. Madero - Francisco I. Madero (Banco de Londres)', 2800, 300),
  ('Francisco I. Madero - Francisco Rodríguez Delgado', 2800, 300),
  ('Francisco I. Madero - Francisco Vega', 2800, 300),
  ('Francisco I. Madero - Fresno del Norte (Ranchería)', 2800, 300),
  ('Francisco I. Madero - Granja Axa', 2800, 300),
  ('Francisco I. Madero - Grupo Covadonga [Sociedad]', 2800, 300),
  ('Francisco I. Madero - Guadalupe (Las Lupes)', 2800, 300),
  ('Francisco I. Madero - Hidalgo', 2800, 300),
  ('Francisco I. Madero - Huitrón (Alfonso Macías)', 2800, 300),
  ('Francisco I. Madero - Huitrón Fracción Norte (Heriberto Ochoa)', 2800, 300),
  ('Francisco I. Madero - J.C. Jesús Ramírez Hernández', 2800, 300),
  ('Francisco I. Madero - Jaboncillo', 2800, 300),
  ('Francisco I. Madero - Jacaranda (Filipinas)', 2800, 300),
  ('Francisco I. Madero - Jesús Pedroza', 2800, 300),
  ('Francisco I. Madero - José Luis Aguilera', 2800, 300),
  ('Francisco I. Madero - José Ángel Garza [Crematorio]', 2800, 300),
  ('Francisco I. Madero - Juan Calamaco', 2800, 300),
  ('Francisco I. Madero - La Amapola', 2800, 300),
  ('Francisco I. Madero - La Arabia', 2800, 300),
  ('Francisco I. Madero - La Argolla', 2800, 300),
  ('Francisco I. Madero - La Aurora', 2800, 300),
  ('Francisco I. Madero - La Coruña', 2800, 300),
  ('Francisco I. Madero - La Esperanza', 2800, 300),
  ('Francisco I. Madero - La Estrella', 2800, 300),
  ('Francisco I. Madero - La Florida', 2800, 300),
  ('Francisco I. Madero - La Florida [Lácteos]', 2800, 300),
  ('Francisco I. Madero - La Herradura', 2800, 300),
  ('Francisco I. Madero - La India', 2800, 300),
  ('Francisco I. Madero - La Libertad', 2800, 300),
  ('Francisco I. Madero - La Liliana', 2800, 300),
  ('Francisco I. Madero - La Manada', 2800, 300),
  ('Francisco I. Madero - La Marsellita (Marsella Dos)', 2800, 300),
  ('Francisco I. Madero - La Morenita', 2800, 300),
  ('Francisco I. Madero - La Noria', 2800, 300),
  ('Francisco I. Madero - La Noria de Linda Vista', 2800, 300),
  ('Francisco I. Madero - La Noria del Tazas', 2800, 300),
  ('Francisco I. Madero - La Noria Uno', 2800, 300),
  ('Francisco I. Madero - La Nueva Trinidad', 2800, 300),
  ('Francisco I. Madero - La Nueve', 2800, 300),
  ('Francisco I. Madero - La Perlita', 2800, 300),
  ('Francisco I. Madero - La Pezuña', 2800, 300),
  ('Francisco I. Madero - La Pinta', 2800, 300),
  ('Francisco I. Madero - La Pompita', 2800, 300),
  ('Francisco I. Madero - La Tres', 2800, 300),
  ('Francisco I. Madero - La Victoria', 2800, 300),
  ('Francisco I. Madero - La Virgen', 2800, 300),
  ('Francisco I. Madero - Lanchares', 2800, 300),
  ('Francisco I. Madero - Las Mercedes', 2800, 300),
  ('Francisco I. Madero - Las Nenas', 2800, 300),
  ('Francisco I. Madero - Las Virginias', 2800, 300),
  ('Francisco I. Madero - Lazarín González', 2800, 300),
  ('Francisco I. Madero - Lequeitio (Víctor Handall)', 2800, 300),
  ('Francisco I. Madero - Linda Vista', 2800, 300),
  ('Francisco I. Madero - Los Corsos', 2800, 300),
  ('Francisco I. Madero - Los Cuates', 2800, 300),
  ('Francisco I. Madero - Lugardo Muñoz García', 2800, 300),
  ('Francisco I. Madero - Lupita [Granja]', 2800, 300),
  ('Francisco I. Madero - Luz de Luna (Alfonso Aranzaba)', 2800, 300),
  ('Francisco I. Madero - Marsella (Santa Ligia) [Sociedad de Producción Rur', 2800, 300),
  ('Francisco I. Madero - María de Lourdes Encina Bernal', 2800, 300),
  ('Francisco I. Madero - Matienzo (La Ocho)', 2800, 300),
  ('Francisco I. Madero - Mena Chiqui', 2800, 300),
  ('Francisco I. Madero - Miguel López', 2800, 300),
  ('Francisco I. Madero - Morteros', 2800, 300),
  ('Francisco I. Madero - Muba', 2800, 300),
  ('Francisco I. Madero - Nicolás Muñiz Méndez (Sector Número Uno)', 2800, 300),
  ('Francisco I. Madero - Nogalera (César Muñiz)', 2800, 300),
  ('Francisco I. Madero - Noria de Hidalgo (La Uno)', 2800, 300),
  ('Francisco I. Madero - Noria de los Berlanga', 2800, 300),
  ('Francisco I. Madero - Noria de Ramón Marrufo', 2800, 300),
  ('Francisco I. Madero - Noria del Alto', 2800, 300),
  ('Francisco I. Madero - Noria del Grupo de los Amarillos', 2800, 300),
  ('Francisco I. Madero - Noria del Naranjo', 2800, 300),
  ('Francisco I. Madero - Noria Florencia', 2800, 300),
  ('Francisco I. Madero - Noria las Mercedes', 2800, 300),
  ('Francisco I. Madero - Noria Número Dos mil Ciento Noventa y Cinco', 2800, 300),
  ('Francisco I. Madero - Noria Santo Niño', 2800, 300),
  ('Francisco I. Madero - Noria Sector Número Dos', 2800, 300),
  ('Francisco I. Madero - Noria Sector Ocho (Noria Dos)', 2800, 300),
  ('Francisco I. Madero - Noria Sector Seis', 2800, 300),
  ('Francisco I. Madero - Noria Tres', 2800, 300),
  ('Francisco I. Madero - Norias de Felipe Ángeles', 2800, 300),
  ('Francisco I. Madero - Noé Saldaña', 2800, 300),
  ('Francisco I. Madero - Nueva Rosita', 2800, 300),
  ('Francisco I. Madero - Nueva Trinidad', 2800, 300),
  ('Francisco I. Madero - Nuevo Lequeitio', 2800, 300),
  ('Francisco I. Madero - Nuevo León', 2800, 300),
  ('Francisco I. Madero - Nuevo León [Granja]', 2800, 300),
  ('Francisco I. Madero - Nuevo San José (El Terraceño)', 2800, 300),
  ('Francisco I. Madero - Ojo de Agua (Zona de Manantiales)', 2800, 300),
  ('Francisco I. Madero - Oscar Javier Campos Sifuentes', 2800, 300),
  ('Francisco I. Madero - Otzanduri', 2800, 300),
  ('Francisco I. Madero - Pedro Ramírez', 2800, 300),
  ('Francisco I. Madero - Pequeña Santo Niño', 2800, 300),
  ('Francisco I. Madero - Providencia del Norte', 2800, 300),
  ('Francisco I. Madero - Ramón Marrufo', 2800, 300),
  ('Francisco I. Madero - Raúl Gómez Torres', 2800, 300),
  ('Francisco I. Madero - Río Aguanaval', 2800, 300),
  ('Francisco I. Madero - Saloña', 2800, 300),
  ('Francisco I. Madero - Saloña (Tres Norias)', 2800, 300),
  ('Francisco I. Madero - San Agustín de Ulúa', 2800, 300),
  ('Francisco I. Madero - San Elías del Álamo', 2800, 300),
  ('Francisco I. Madero - San Esteban de Egipto', 2800, 300),
  ('Francisco I. Madero - San Gabriel', 2800, 300),
  ('Francisco I. Madero - San Gonzalo (La Aurora)', 2800, 300),
  ('Francisco I. Madero - San Isidro', 2800, 300),
  ('Francisco I. Madero - San Jacinto (Arturo Aguilera Hernández)', 2800, 300),
  ('Francisco I. Madero - San José de la Niña', 2800, 300),
  ('Francisco I. Madero - San José del Venado', 2800, 300),
  ('Francisco I. Madero - San Juan de Ulúa', 2800, 300),
  ('Francisco I. Madero - San Martín (Covadonga)', 2800, 300),
  ('Francisco I. Madero - San Pablo', 2800, 300),
  ('Francisco I. Madero - San Ramiro', 2800, 300),
  ('Francisco I. Madero - San Salvador de Arriba', 2800, 300),
  ('Francisco I. Madero - Santa María', 2800, 300),
  ('Francisco I. Madero - Santa María (Santa María de Arriba)', 2800, 300),
  ('Francisco I. Madero - Sector Cuatro', 2800, 300),
  ('Francisco I. Madero - Sector Dos (Pascual Esparza Soto)', 2800, 300),
  ('Francisco I. Madero - Sector Número Uno', 2800, 300),
  ('Francisco I. Madero - Sector Uno', 2800, 300),
  ('Francisco I. Madero - Sector Uno B Lequeitio (Teodoro López)', 2800, 300),
  ('Francisco I. Madero - Seis de Octubre (Santo Niño)', 2800, 300),
  ('Francisco I. Madero - Tierra Blanca', 2800, 300),
  ('Francisco I. Madero - Toberas', 2800, 300),
  ('Francisco I. Madero - Tolibia [Sociedad de Producción Rural]', 2800, 300),
  ('Francisco I. Madero - Tomasa Alonso', 2800, 300),
  ('Francisco I. Madero - Toro Moro', 2800, 300),
  ('Francisco I. Madero - Tres Manantiales (La Parrita)', 2800, 300),
  ('Francisco I. Madero - Trincheras', 2800, 300),
  ('Francisco I. Madero - Unión y Progreso', 2800, 300),
  ('Francisco I. Madero - Vasconia', 2800, 300),
  ('Francisco I. Madero - Vidal Vázquez Barrios', 2800, 300),
  ('Francisco I. Madero - Villa Verde', 2800, 300),
  ('Francisco I. Madero - Villas del Fresno', 2800, 300),
  ('Francisco I. Madero - WX', 2800, 300),
  ('Francisco I. Madero - Yucatán', 2800, 300),
  ('Francisco I. Madero - Ángel del Hoyo', 2800, 300),
  -- San Pedro
  ('San Pedro', 5500, 850),
  ('San Pedro - San Pedro de las Colonias Centro', 7500, 1900),
  ('San Pedro - La Quinta', 8500, 1800),
  ('San Pedro - Las Misiones', 8500, 1800),
  ('San Pedro - Las Palmas', 8500, 1800),
  ('San Pedro - Valparaíso', 8500, 1800),
  ('San Pedro - Villas de La América', 8500, 1800),
  ('San Pedro - Altamira', 7000, 1300),
  ('San Pedro - Las Américas', 7000, 1300),
  ('San Pedro - Los Sauces', 7000, 1300),
  ('San Pedro - Agua Nueva', 5500, 850),
  ('San Pedro - Altamira (Ejido)', 5500, 850),
  ('San Pedro - Ampliación Agua Nueva', 5500, 850),
  ('San Pedro - Ampliación El Ancora', 5500, 850),
  ('San Pedro - Ampliación El Fénix', 5500, 850),
  ('San Pedro - Ampliación La Quinta', 5500, 850),
  ('San Pedro - Ampliación La Trinidad', 5500, 850),
  ('San Pedro - Ampliación Las Rosas', 5500, 850),
  ('San Pedro - Ampliación Lázaro Cárdenas', 5500, 850),
  ('San Pedro - Aníbal Flores Neira', 5500, 850),
  ('San Pedro - Barrio de Guadalupe', 5500, 850),
  ('San Pedro - Barrio Nuevo', 5500, 850),
  ('San Pedro - Barrio Saltillo', 5500, 850),
  ('San Pedro - Barrio San Luis', 5500, 850),
  ('San Pedro - Burócratas Municipales', 5500, 850),
  ('San Pedro - Del Valle', 5500, 850),
  ('San Pedro - Diana Laura Rioja de Colosio', 5500, 850),
  ('San Pedro - El Ancora', 5500, 850),
  ('San Pedro - El Chamizal', 5500, 850),
  ('San Pedro - El Fénix', 5500, 850),
  ('San Pedro - El Mirador', 5500, 850),
  ('San Pedro - El Triángulo', 5500, 850),
  ('San Pedro - Eliseo Mendoza Berrueto', 5500, 850),
  ('San Pedro - Emiliano Zapata', 5500, 850),
  ('San Pedro - Fonhapo', 5500, 850),
  ('San Pedro - FOVISSSTE', 5500, 850),
  ('San Pedro - Francisco I Madero', 5500, 850),
  ('San Pedro - Francisco Villa', 5500, 850),
  ('San Pedro - INFONAVIT', 5500, 850),
  ('San Pedro - Junta Civica Francisco I. Madero', 5500, 850),
  ('San Pedro - La América', 5500, 850),
  ('San Pedro - La Trinidad', 5500, 850),
  ('San Pedro - Las Catarinas', 5500, 850),
  ('San Pedro - Las Habas', 5500, 850),
  ('San Pedro - Las Margaritas', 5500, 850),
  ('San Pedro - Las Rosas', 5500, 850),
  ('San Pedro - Las Rosas Popular', 5500, 850),
  ('San Pedro - Los Nogales', 5500, 850),
  ('San Pedro - Luis Donaldo Colosio', 5500, 850),
  ('San Pedro - Lázaro Cárdenas', 5500, 850),
  ('San Pedro - Maura Gómez', 5500, 850),
  ('San Pedro - Miguel Hidalgo', 5500, 850),
  ('San Pedro - Monterrey', 5500, 850),
  ('San Pedro - Obrera Benito Juárez', 5500, 850),
  ('San Pedro - Popular el Fénix', 5500, 850),
  ('San Pedro - Popular San Isidro', 5500, 850),
  ('San Pedro - Proletaria Benito Juárez', 5500, 850),
  ('San Pedro - Ramos Arizpe', 5500, 850),
  ('San Pedro - Raúl Gómez Espinoza', 5500, 850),
  ('San Pedro - Villa Magisterial los Tulipanes', 5500, 850),
  ('San Pedro - Viviendas Populares', 5500, 850),
  ('San Pedro - El Rayo', 4800, 650),
  ('San Pedro - Parque Industrial San Pedro', 4800, 650),
  ('San Pedro - Agrícola Aquiles Serdán Número Dos', 2800, 300),
  ('San Pedro - Alejandría', 2800, 300),
  ('San Pedro - Alejo González (Bilbao)', 2800, 300),
  ('San Pedro - Algorta', 2800, 300),
  ('San Pedro - Aquiles Serdán', 2800, 300),
  ('San Pedro - Bella Vista', 2800, 300),
  ('San Pedro - Beta Santa Mónica', 2800, 300),
  ('San Pedro - Beta Santa Mónica [Sociedad de Producción Rural]', 2800, 300),
  ('San Pedro - Bolívar', 2800, 300),
  ('San Pedro - Buenavista', 2800, 300),
  ('San Pedro - Candelaria', 2800, 300),
  ('San Pedro - Carlos Salinas de Gortari (San Salvador)', 2800, 300),
  ('San Pedro - Carlos Sifuentes Ugalde (La Encantada)', 2800, 300),
  ('San Pedro - Carolina del Norte', 2800, 300),
  ('San Pedro - Carolinas', 2800, 300),
  ('San Pedro - Charco Verde', 2800, 300),
  ('San Pedro - Cleto', 2800, 300),
  ('San Pedro - Concordia', 2800, 300),
  ('San Pedro - Cuauhtémoc Cárdenas (Medio Pulmón)', 2800, 300),
  ('San Pedro - Diez de Mayo (El Chorizo)', 2800, 300),
  ('San Pedro - Diez de Mayo (El Grupo)', 2800, 300),
  ('San Pedro - Diez de Mayo (Las Casitas)', 2800, 300),
  ('San Pedro - Diez de Mayo (Los Ramírez)', 2800, 300),
  ('San Pedro - Doroteo Arango', 2800, 300),
  ('San Pedro - El Cairo', 2800, 300),
  ('San Pedro - El Cosaco', 2800, 300),
  ('San Pedro - El Destino de Abajo de San Isidro', 2800, 300),
  ('San Pedro - El Estribo', 2800, 300),
  ('San Pedro - El Gatuño', 2800, 300),
  ('San Pedro - El Mezquite', 2800, 300),
  ('San Pedro - El Nilo', 2800, 300),
  ('San Pedro - El Pinto', 2800, 300),
  ('San Pedro - El Porvenir (El Siete)', 2800, 300),
  ('San Pedro - El Porvenir de Abajo', 2800, 300),
  ('San Pedro - El Ranchito', 2800, 300),
  ('San Pedro - El Retiro', 2800, 300),
  ('San Pedro - El Retiro Viejo', 2800, 300),
  ('San Pedro - El Triángulo (Ejido)', 2800, 300),
  ('San Pedro - El Triángulo (Vicente Vázquez Ontiveros)', 2800, 300),
  ('San Pedro - El Venado', 2800, 300),
  ('San Pedro - El Áncora (La Independencia)', 2800, 300),
  ('San Pedro - Emiliano Zapata (Albia)', 2800, 300),
  ('San Pedro - Emiliano Zapata (Las Jaulas)', 2800, 300),
  ('San Pedro - Estrellita del Norte', 2800, 300),
  ('San Pedro - Estrellita del Norte (Santa María)', 2800, 300),
  ('San Pedro - Flores Magón', 2800, 300),
  ('San Pedro - Fraba [Lácteos]', 2800, 300),
  ('San Pedro - Frontera', 2800, 300),
  ('San Pedro - Félix Ramírez (Gavilanes)', 2800, 300),
  ('San Pedro - Gabino Vázquez (Begoña)', 2800, 300),
  ('San Pedro - Gatas Mochas', 2800, 300),
  ('San Pedro - Gonzalo Ferniza Moreno', 2800, 300),
  ('San Pedro - Gregorio Mancillas Hernández (La Manga)', 2800, 300),
  ('San Pedro - Grupo Número Tres (Ejido Alejo González)', 2800, 300),
  ('San Pedro - Guadalupe Almaraz', 2800, 300),
  ('San Pedro - Ignacio Zaragoza', 2800, 300),
  ('San Pedro - José Díaz Rodríguez (Ejido Doroteo Arango)', 2800, 300),
  ('San Pedro - La Asunción (La Chona)', 2800, 300),
  ('San Pedro - La Candelaria', 2800, 300),
  ('San Pedro - La Carolina (La Nueva Carolina)', 2800, 300),
  ('San Pedro - La Casa de la Noria', 2800, 300),
  ('San Pedro - La Ciudadela (El Eucalipto)', 2800, 300),
  ('San Pedro - La Escondida [Granja]', 2800, 300),
  ('San Pedro - La Estrella y la Barca', 2800, 300),
  ('San Pedro - La Fe', 2800, 300),
  ('San Pedro - La Lucecita (La Luz Nueva)', 2800, 300),
  ('San Pedro - La Luz', 2800, 300),
  ('San Pedro - La Luz (La Luz Vieja)', 2800, 300),
  ('San Pedro - La Noria de Progreso', 2800, 300),
  ('San Pedro - La Noria Número Uno (Lázaro Cárdenas)', 2800, 300),
  ('San Pedro - La Palma', 2800, 300),
  ('San Pedro - La Pentalfa', 2800, 300),
  ('San Pedro - La Reforma (Los Pinabetes)', 2800, 300),
  ('San Pedro - La Rosita', 2800, 300),
  ('San Pedro - La Vega', 2800, 300),
  ('San Pedro - La Victoria', 2800, 300),
  ('San Pedro - Lagos de Moreno (Ampueros)', 2800, 300),
  ('San Pedro - Las Carretas', 2800, 300),
  ('San Pedro - Las Margaritas (Ejido)', 2800, 300),
  ('San Pedro - Las Margaritas (Ranchería)', 2800, 300),
  ('San Pedro - Las Mercedes [Agrícola]', 2800, 300),
  ('San Pedro - Las Palmas (Ranchería)', 2800, 300),
  ('San Pedro - Las Pistolas', 2800, 300),
  ('San Pedro - Los Arenales (Félix Fernández)', 2800, 300),
  ('San Pedro - Los Compadres', 2800, 300),
  ('San Pedro - Los Rebeldes', 2800, 300),
  ('San Pedro - Luchana', 2800, 300),
  ('San Pedro - Lázaro Cárdenas (Dolores)', 2800, 300),
  ('San Pedro - Mala Noche y Arracadas', 2800, 300),
  ('San Pedro - Maravillas', 2800, 300),
  ('San Pedro - Margarita del Norte', 2800, 300),
  ('San Pedro - Marte', 2800, 300),
  ('San Pedro - Mayrán', 2800, 300),
  ('San Pedro - Menfis', 2800, 300),
  ('San Pedro - Mitla', 2800, 300),
  ('San Pedro - Morelos y Pavón', 2800, 300),
  ('San Pedro - Noria Algorta Número 2', 2800, 300),
  ('San Pedro - Noria Algorta Número 3', 2800, 300),
  ('San Pedro - Noria Doroteo Arango', 2800, 300),
  ('San Pedro - Noria Grupo Dos (Ejido Veinte de Noviembre)', 2800, 300),
  ('San Pedro - Noria Sector Dos B Concordia', 2800, 300),
  ('San Pedro - Noria Sector Tres A (Ejido Luchana)', 2800, 300),
  ('San Pedro - Nueva Candelaria', 2800, 300),
  ('San Pedro - Nueva Victoria', 2800, 300),
  ('San Pedro - Nuevo Delicias', 2800, 300),
  ('San Pedro - Nuevo Mundo', 2800, 300),
  ('San Pedro - Nuevo San Juan Bautista', 2800, 300),
  ('San Pedro - Nuevo San Pedro (La Puerta)', 2800, 300),
  ('San Pedro - Oscar Talavera (La Palma)', 2800, 300),
  ('San Pedro - Panamá', 2800, 300),
  ('San Pedro - Parcela Uno de Aquiles Serdán', 2800, 300),
  ('San Pedro - Patrocinio', 2800, 300),
  ('San Pedro - Pequeña Lote Cuatro Concordia', 2800, 300),
  ('San Pedro - Pequeña Propiedad Santo Tomás (La Purcell)', 2800, 300),
  ('San Pedro - Pequeña Propiedad Urquizo', 2800, 300),
  ('San Pedro - Pequeña Santa Mónica', 2800, 300),
  ('San Pedro - Presa de Cleto', 2800, 300),
  ('San Pedro - Presa de Guadalupe (Vida Nueva)', 2800, 300),
  ('San Pedro - Primero de Mayo (Algorta)', 2800, 300),
  ('San Pedro - Progreso', 2800, 300),
  ('San Pedro - Purísima de Rubio', 2800, 300),
  ('San Pedro - Rafael Padilla Medina (El Olmo)', 2800, 300),
  ('San Pedro - Reynosa', 2800, 300),
  ('San Pedro - Ricardo Flores Magón', 2800, 300),
  ('San Pedro - Rincón de García (Rincón de García Chacón)', 2800, 300),
  ('San Pedro - San Agustín', 2800, 300),
  ('San Pedro - San Alberto', 2800, 300),
  ('San Pedro - San Alberto (Archandas)', 2800, 300),
  ('San Pedro - San Antonio de Gurza', 2800, 300),
  ('San Pedro - San Carlos (Las Margaritas)', 2800, 300),
  ('San Pedro - San Carlos de la Fe', 2800, 300),
  ('San Pedro - San Esteban de Abajo', 2800, 300),
  ('San Pedro - San Felipe (San Felipe de Purcell)', 2800, 300),
  ('San Pedro - San Francisco', 2800, 300),
  ('San Pedro - San Francisco de Arriba', 2800, 300),
  ('San Pedro - San Francisco de Gurza (Santa Rosa)', 2800, 300),
  ('San Pedro - San Francisco de la Fe', 2800, 300),
  ('San Pedro - San Francisco del Valle', 2800, 300),
  ('San Pedro - San Ignacio', 2800, 300),
  ('San Pedro - San Ignacio [Establo]', 2800, 300),
  ('San Pedro - San Ignacio Dos', 2800, 300),
  ('San Pedro - San Isidro', 2800, 300),
  ('San Pedro - San Isidro (El Jacalón)', 2800, 300),
  ('San Pedro - San José (El Recuerdo)', 2800, 300),
  ('San Pedro - San Lorenzo', 2800, 300),
  ('San Pedro - San Luis de Gurza', 2800, 300),
  ('San Pedro - San Marcos', 2800, 300),
  ('San Pedro - San Miguel', 2800, 300),
  ('San Pedro - San Nicolás', 2800, 300),
  ('San Pedro - San Pablo', 2800, 300),
  ('San Pedro - San Patricio', 2800, 300),
  ('San Pedro - San Pedro (José Ruiz Velázquez)', 2800, 300),
  ('San Pedro - San Rafael de Abajo', 2800, 300),
  ('San Pedro - San Rafael de Arriba', 2800, 300),
  ('San Pedro - San Roque', 2800, 300),
  ('San Pedro - San Roque 2', 2800, 300),
  ('San Pedro - San Salvador (El Despepite)', 2800, 300),
  ('San Pedro - Santa Alicia [Establo]', 2800, 300),
  ('San Pedro - Santa Ana', 2800, 300),
  ('San Pedro - Santa Ana (Santa Ana de Arriba)', 2800, 300),
  ('San Pedro - Santa Anita', 2800, 300),
  ('San Pedro - Santa Anita Dos (El Jacalón)', 2800, 300),
  ('San Pedro - Santa Anita Medio Lote (Mauro Díaz Ramos)', 2800, 300),
  ('San Pedro - Santa Brígida', 2800, 300),
  ('San Pedro - Santa Elena', 2800, 300),
  ('San Pedro - Santa Elena (El Güero)', 2800, 300),
  ('San Pedro - Santa Eulalia', 2800, 300),
  ('San Pedro - Santa Lucia', 2800, 300),
  ('San Pedro - Santa María', 2800, 300),
  ('San Pedro - Santa Mónica', 2800, 300),
  ('San Pedro - Santa Rita', 2800, 300),
  ('San Pedro - Santa Sofía (Sofía de Abajo)', 2800, 300),
  ('San Pedro - Santa Teresa', 2800, 300),
  ('San Pedro - Santa Teresita de Jesús', 2800, 300),
  ('San Pedro - Santiago', 2800, 300),
  ('San Pedro - Santo Niño', 2800, 300),
  ('San Pedro - Santo Tomás', 2800, 300),
  ('San Pedro - Santo Tomás (Ernesto Meléndez)', 2800, 300),
  ('San Pedro - Sociedad Bellavista (Ejido Luchana)', 2800, 300),
  ('San Pedro - Sofía de Arriba', 2800, 300),
  ('San Pedro - Tacuba', 2800, 300),
  ('San Pedro - Tacubaya', 2800, 300),
  ('San Pedro - Tacubaya Uno (San José de los Álamos)', 2800, 300),
  ('San Pedro - Tebas', 2800, 300),
  ('San Pedro - Tebas y Palmira', 2800, 300),
  ('San Pedro - Tres Estrellas', 2800, 300),
  ('San Pedro - Urquizo', 2800, 300),
  ('San Pedro - Vega Larga', 2800, 300),
  ('San Pedro - Veinte de Noviembre (Santa Lucía)', 2800, 300),
  ('San Pedro - Vicente Guerrero', 2800, 300),
  ('San Pedro - Vida Nueva', 2800, 300),
  ('San Pedro - Vida Nueva Uno', 2800, 300),
  ('San Pedro - Vigo (El Oasis) [Establo]', 2800, 300)
on conflict (name) do nothing;

-- Las tres ciudades nuevas también entran a la lista de ciudades del sitio (/admin/sitio), para que sus colonias se agrupen
-- bajo su ciudad y tengan su página por zona. Solo si esa lista ya se guardó alguna vez (si no, el sitio usa la de arranque,
-- que ya las trae); no repite ninguna que ya esté y respeta el máximo de 12.
update site_settings s
set value = jsonb_set(s.value, '{list}', s.value -> 'list' || to_jsonb(array(
      select c from unnest(array['Matamoros', 'Francisco I. Madero', 'San Pedro']) with ordinality as n(c, i)
      where not (s.value -> 'list') ? c
      order by i
    ))),
    updated_at = now()
where s.key = 'cities'
  and jsonb_typeof(s.value -> 'list') = 'array'
  and jsonb_array_length(s.value -> 'list') + (
    select count(*) from unnest(array['Matamoros', 'Francisco I. Madero', 'San Pedro']) as n(c) where not (s.value -> 'list') ? c
  ) between 1 and 12
  and exists (
    select 1 from unnest(array['Matamoros', 'Francisco I. Madero', 'San Pedro']) as n(c) where not (s.value -> 'list') ? c
  );
-- ─────────────────────────────────────────────
-- Colonias que faltaban en Torreón, Gómez Palacio y Lerdo (2026-12-21)
-- La 0084 cargó una selección de colonias de las tres ciudades. Esto completa la lista con TODAS las que trae el catálogo de
-- códigos postales de SEPOMEX (municipios 05035, 10007 y 10012): colonias, fraccionamientos, ampliaciones, ejidos y rancherías,
-- sin oficinas ni "grandes usuarios". Mismo formato "<Ciudad> - <Colonia>".
--
-- No repite lo que ya estaba: se compara contra la 0084 sin acentos ni palabras como "Fraccionamiento" o "Residencial", y las
-- variantes de escritura conocidas (p. ej. "Monte Real" = "Monterreal", "Ciudad Lerdo Centro" = "Lerdo Centro") se saltan.
-- Cuando un ejido se llama igual que una colonia de la ciudad, lleva "(Ejido)" o "(Ranchería)".
--
-- Precios por m² (construcción y terreno): los mismos niveles de la 0084. Cada colonia nueva toma el nivel de las colonias ya
-- tasadas que comparten su código postal (una colonia común, el más bajo y nunca arriba del nivel medio; un fraccionamiento,
-- el más frecuente, también sin pasar del medio salvo que sea residencial). Sin vecinas tasadas, va por tipo. Ejidos y
-- rancherías, el nivel rural; parques industriales, uno propio. Es un ESTIMADO, no un avalúo: se corrige en /admin/zonas.
--
-- ON CONFLICT DO NOTHING: re-ejecutable y no pisa precios ya capturados.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

-- 666 filas
insert into zones (name, price_per_m2, land_price_per_m2) values
  -- Torreón
  ('Torreón - Cerrada Esmeralda Montebello', 19500, 8500),
  ('Torreón - Country Frondoso', 19500, 8500),
  ('Torreón - Quintas del Desierto', 19500, 8500),
  ('Torreón - Quintas Ibero', 19500, 8500),
  ('Torreón - Residencial Campestre la Rosita', 19500, 8500),
  ('Torreón - Residencial Cumbres', 19500, 8500),
  ('Torreón - Residencial del Norte', 19500, 8500),
  ('Torreón - Residencial Frondoso', 19500, 8500),
  ('Torreón - Residencial Galerías', 19500, 8500),
  ('Torreón - Residencial Ibero', 19500, 8500),
  ('Torreón - Residencial las Isabeles', 19500, 8500),
  ('Torreón - Residencial los Fresnos', 19500, 8500),
  ('Torreón - Villa Florida', 19500, 8500),
  ('Torreón - Villa Romana', 19500, 8500),
  ('Torreón - Villas de la Ibero', 19500, 8500),
  ('Torreón - Villas las Margaritas', 19500, 8500),
  ('Torreón - Villas Santorini', 19500, 8500),
  ('Torreón - Cerrada las Flores II', 16000, 6500),
  ('Torreón - Cerrada las Palmas II', 16000, 6500),
  ('Torreón - Club de Golf los Azulejos', 16000, 6500),
  ('Torreón - Ex Hacienda la Joya', 16000, 6500),
  ('Torreón - Ex Hacienda la Perla', 16000, 6500),
  ('Torreón - Jardines las Etnias', 16000, 6500),
  ('Torreón - Jardines Universidad', 16000, 6500),
  ('Torreón - Quintas del Nazas', 16000, 6500),
  ('Torreón - Quintas la Perla', 16000, 6500),
  ('Torreón - Quintas Laguna', 16000, 6500),
  ('Torreón - Real del Sol I', 16000, 6500),
  ('Torreón - Real del Sol II', 16000, 6500),
  ('Torreón - Recintos Villa Universidad', 16000, 6500),
  ('Torreón - Residencial del Nazas', 16000, 6500),
  ('Torreón - Residencial las Etnias', 16000, 6500),
  ('Torreón - Residencial Victoria', 16000, 6500),
  ('Torreón - Rincón del Bosque', 16000, 6500),
  ('Torreón - Villa San Isidro', 16000, 6500),
  ('Torreón - Villas Centenario', 16000, 6500),
  ('Torreón - Villas de la Huerta', 16000, 6500),
  ('Torreón - Villas de la Joya', 16000, 6500),
  ('Torreón - Villas de las Perlas', 16000, 6500),
  ('Torreón - Villas de San Ángel III', 16000, 6500),
  ('Torreón - Villas del Bosque', 16000, 6500),
  ('Torreón - Villas del Sol', 16000, 6500),
  ('Torreón - Villas Diamante', 16000, 6500),
  ('Torreón - Villas Universidad', 16000, 6500),
  ('Torreón - Villas Universidad Oriente', 16000, 6500),
  ('Torreón - 5 de Febrero', 11500, 4000),
  ('Torreón - Alebrijes Residencial', 11500, 4000),
  ('Torreón - Ampliación la Joya', 11500, 4000),
  ('Torreón - Ampliación Senderos', 11500, 4000),
  ('Torreón - Ampliación Valles del Nazas', 11500, 4000),
  ('Torreón - Aquiles Serdán', 11500, 4000),
  ('Torreón - Bellavista', 11500, 4000),
  ('Torreón - Bugambilias', 11500, 4000),
  ('Torreón - Campiñas de Iberia', 11500, 4000),
  ('Torreón - Campiñas Romanas', 11500, 4000),
  ('Torreón - Campo Nuevo de Zaragoza', 11500, 4000),
  ('Torreón - Cerrada las Flores', 11500, 4000),
  ('Torreón - Cerro de la Cruz', 11500, 4000),
  ('Torreón - Chapultepec', 11500, 4000),
  ('Torreón - Cipreses', 11500, 4000),
  ('Torreón - Ciudad Nazas Polígono 24', 11500, 4000),
  ('Torreón - Ciudad Nazas Polígono 24 A', 11500, 4000),
  ('Torreón - Ciudad Nazas Polígono 30', 11500, 4000),
  ('Torreón - Condominio los Agaves', 11500, 4000),
  ('Torreón - Condominios Punta Diamante', 11500, 4000),
  ('Torreón - Conjunto Habitacional Oyamel', 11500, 4000),
  ('Torreón - El Kiosco', 11500, 4000),
  ('Torreón - El Pedregal', 11500, 4000),
  ('Torreón - Ex Hacienda la Merced', 11500, 4000),
  ('Torreón - Ex Hacienda los Ángeles', 11500, 4000),
  ('Torreón - Ferrocarrilera', 11500, 4000),
  ('Torreón - FOVISSSTE la Rosita', 11500, 4000),
  ('Torreón - FOVISSSTE Nueva los Ángeles', 11500, 4000),
  ('Torreón - Granjas San Isidro', 11500, 4000),
  ('Torreón - Jardines del Sol', 11500, 4000),
  ('Torreón - José de las Fuentes', 11500, 4000),
  ('Torreón - Joyas de Torreón', 11500, 4000),
  ('Torreón - Joyas del Oriente', 11500, 4000),
  ('Torreón - La Amistad', 11500, 4000),
  ('Torreón - La Arboleda', 11500, 4000),
  ('Torreón - La Ciénega', 11500, 4000),
  ('Torreón - La Cortina', 11500, 4000),
  ('Torreón - La Joya', 11500, 4000),
  ('Torreón - La Orquídea', 11500, 4000),
  ('Torreón - Las Julietas', 11500, 4000),
  ('Torreón - Las Puertas del Desierto', 11500, 4000),
  ('Torreón - Lindavista', 11500, 4000),
  ('Torreón - Los Almendros', 11500, 4000),
  ('Torreón - Los Almendros II', 11500, 4000),
  ('Torreón - Los Ciruelos', 11500, 4000),
  ('Torreón - Los Portones', 11500, 4000),
  ('Torreón - Los Virreyes', 11500, 4000),
  ('Torreón - Magisterio Iberoamericana', 11500, 4000),
  ('Torreón - Metalúrgica', 11500, 4000),
  ('Torreón - Nueva Aurora', 11500, 4000),
  ('Torreón - Nueva Provincia', 11500, 4000),
  ('Torreón - Nuevo San Isidro', 11500, 4000),
  ('Torreón - Oscar Flores Tapia', 11500, 4000),
  ('Torreón - Pedregal del Valle', 11500, 4000),
  ('Torreón - Perla del Mar del Norte', 11500, 4000),
  ('Torreón - Perla del Oriente', 11500, 4000),
  ('Torreón - Privadas de Santa Fe', 11500, 4000),
  ('Torreón - Puerta Real', 11500, 4000),
  ('Torreón - Quinta Isabella', 11500, 4000),
  ('Torreón - Quintas Anna', 11500, 4000),
  ('Torreón - Quintas San Isidro', 11500, 4000),
  ('Torreón - Real de San Agustín', 11500, 4000),
  ('Torreón - Residencial del Valle', 11500, 4000),
  ('Torreón - Residencial el Secreto', 11500, 4000),
  ('Torreón - Residencial la Rosa', 11500, 4000),
  ('Torreón - Residencial las Misiones', 11500, 4000),
  ('Torreón - Residencial las Torres', 11500, 4000),
  ('Torreón - Residencial los Llanos', 11500, 4000),
  ('Torreón - Residencial Portones Paraíso', 11500, 4000),
  ('Torreón - Residencial Rincón del Desierto', 11500, 4000),
  ('Torreón - Residencial Santiago', 11500, 4000),
  ('Torreón - Residencial Saulo', 11500, 4000),
  ('Torreón - Residencial Tecnológico', 11500, 4000),
  ('Torreón - Ricardo Flores Magón', 11500, 4000),
  ('Torreón - Rincón Aurora', 11500, 4000),
  ('Torreón - Rincón de la Hacienda', 11500, 4000),
  ('Torreón - Rincón de la Joya', 11500, 4000),
  ('Torreón - Rincón de las Nóas', 11500, 4000),
  ('Torreón - Rincón de los Nogales', 11500, 4000),
  ('Torreón - Rincón del Pedregal', 11500, 4000),
  ('Torreón - Rincón San Salvador', 11500, 4000),
  ('Torreón - Roma', 11500, 4000),
  ('Torreón - San Agustín', 11500, 4000),
  ('Torreón - San Luciano', 11500, 4000),
  ('Torreón - San Luis', 11500, 4000),
  ('Torreón - San Marcos', 11500, 4000),
  ('Torreón - Santa Bárbara', 11500, 4000),
  ('Torreón - Sección 38', 11500, 4000),
  ('Torreón - Toledo', 11500, 4000),
  ('Torreón - Valles del Nazas', 11500, 4000),
  ('Torreón - Veredas de la Joya', 11500, 4000),
  ('Torreón - Villa Jardín', 11500, 4000),
  ('Torreón - Villas de la Hacienda', 11500, 4000),
  ('Torreón - Villas la Rosita', 11500, 4000),
  ('Torreón - Villas Saltillo 400', 11500, 4000),
  ('Torreón - Villas San José', 11500, 4000),
  ('Torreón - Zacatecas', 11500, 4000),
  ('Torreón - Jardines Reforma', 10000, 6000),
  ('Torreón - Ciudad Industrial', 7000, 1500),
  ('Torreón - Ferropuerto', 7000, 1500),
  ('Torreón - Parque Industrial la Amistad', 7000, 1500),
  ('Torreón - Parque Industrial Lajat', 7000, 1500),
  ('Torreón - Parque Industrial las Américas', 7000, 1500),
  ('Torreón - Parque Industrial Oriente', 7000, 1500),
  ('Torreón - Pequeña Zona Industrial', 7000, 1500),
  ('Torreón - 20 de Noviembre', 6500, 1800),
  ('Torreón - 28 de Abril', 6500, 1800),
  ('Torreón - Abastos', 6500, 1800),
  ('Torreón - Aeropuerto', 6500, 1800),
  ('Torreón - Amistad', 6500, 1800),
  ('Torreón - Ampliación FOVISSSTE la Rosita', 6500, 1800),
  ('Torreón - Andares', 6500, 1800),
  ('Torreón - Antigua Aceitera', 6500, 1800),
  ('Torreón - Arenal', 6500, 1800),
  ('Torreón - Aviación', 6500, 1800),
  ('Torreón - Aviación San Ignacio', 6500, 1800),
  ('Torreón - Aviación San Ignacio Segunda Etapa', 6500, 1800),
  ('Torreón - Benito Juárez', 6500, 1800),
  ('Torreón - Bocanegra', 6500, 1800),
  ('Torreón - Braulio Fernández Aguirre', 6500, 1800),
  ('Torreón - Britania', 6500, 1800),
  ('Torreón - Buenos Aires', 6500, 1800),
  ('Torreón - Caleras de la Laguna', 6500, 1800),
  ('Torreón - Caleras Martínez', 6500, 1800),
  ('Torreón - Caleras Solares', 6500, 1800),
  ('Torreón - Camilo Torres', 6500, 1800),
  ('Torreón - Carmen Romano', 6500, 1800),
  ('Torreón - Carolinas', 6500, 1800),
  ('Torreón - Casa Blanca', 6500, 1800),
  ('Torreón - Conjunto de Todos los Santos', 6500, 1800),
  ('Torreón - Cuauhtémoc', 6500, 1800),
  ('Torreón - Cuca Orona', 6500, 1800),
  ('Torreón - Diana María Galindo', 6500, 1800),
  ('Torreón - División del Norte', 6500, 1800),
  ('Torreón - Durangueña', 6500, 1800),
  ('Torreón - El Arenal', 6500, 1800),
  ('Torreón - El Campanario', 6500, 1800),
  ('Torreón - El Capricho', 6500, 1800),
  ('Torreón - El Oasis', 6500, 1800),
  ('Torreón - El Pensador', 6500, 1800),
  ('Torreón - El Roble', 6500, 1800),
  ('Torreón - El Siglo de Torreón', 6500, 1800),
  ('Torreón - El Águila', 6500, 1800),
  ('Torreón - Elsa Hernández de las Fuentes', 6500, 1800),
  ('Torreón - Emiliano Zapata', 6500, 1800),
  ('Torreón - Estrella', 6500, 1800),
  ('Torreón - Eugenio Aguirre Benavides', 6500, 1800),
  ('Torreón - Ex Hacienda Antigua los Ángeles', 6500, 1800),
  ('Torreón - Felipe Ángeles', 6500, 1800),
  ('Torreón - Fidel Velázquez', 6500, 1800),
  ('Torreón - Florida Blanca', 6500, 1800),
  ('Torreón - FOVISSSTE Nueva California', 6500, 1800),
  ('Torreón - Francisco Villa', 6500, 1800),
  ('Torreón - Francisco Villa Poniente', 6500, 1800),
  ('Torreón - Guadalupe', 6500, 1800),
  ('Torreón - Gustavo Díaz Ordaz', 6500, 1800),
  ('Torreón - Hogares Ferrocarrileros', 6500, 1800),
  ('Torreón - Horizonte', 6500, 1800),
  ('Torreón - Independencia', 6500, 1800),
  ('Torreón - INFONAVIT Alamedas', 6500, 1800),
  ('Torreón - INFONAVIT Nueva California', 6500, 1800),
  ('Torreón - Jacarandas', 6500, 1800),
  ('Torreón - Jacobo Meyer', 6500, 1800),
  ('Torreón - Jesús Garcia Corona', 6500, 1800),
  ('Torreón - Jesús María del Bosque Rodríguez', 6500, 1800),
  ('Torreón - José López Portillo', 6500, 1800),
  ('Torreón - José Ramírez Mijares', 6500, 1800),
  ('Torreón - Justo Sierra', 6500, 1800),
  ('Torreón - La Dalia', 6500, 1800),
  ('Torreón - La Dalia Oriente', 6500, 1800),
  ('Torreón - La Hacienda Oriente', 6500, 1800),
  ('Torreón - La Merced', 6500, 1800),
  ('Torreón - La Merced Ampliación Fuentes', 6500, 1800),
  ('Torreón - La Merced II', 6500, 1800),
  ('Torreón - La Mina', 6500, 1800),
  ('Torreón - La Muralla', 6500, 1800),
  ('Torreón - La Victoria', 6500, 1800),
  ('Torreón - Las Arboledas', 6500, 1800),
  ('Torreón - Las Flores Cooperativa Habitacional', 6500, 1800),
  ('Torreón - Las Luisas', 6500, 1800),
  ('Torreón - Las Trojes', 6500, 1800),
  ('Torreón - Latinoamericano', 6500, 1800),
  ('Torreón - Leandro Rovirosa Wade', 6500, 1800),
  ('Torreón - Lomas del Campestre', 6500, 1800),
  ('Torreón - Los Arenales', 6500, 1800),
  ('Torreón - Los Monasterios', 6500, 1800),
  ('Torreón - Los Nogales', 6500, 1800),
  ('Torreón - Los Periodistas', 6500, 1800),
  ('Torreón - Los Rodríguez', 6500, 1800),
  ('Torreón - Los Sauces', 6500, 1800),
  ('Torreón - Los Ángeles I, II y III', 6500, 1800),
  ('Torreón - Lucio Cabañas', 6500, 1800),
  ('Torreón - Luis Donaldo Colosio', 6500, 1800),
  ('Torreón - Luis Horacio Salinas', 6500, 1800),
  ('Torreón - Maclovio Herrera', 6500, 1800),
  ('Torreón - Magdalenas', 6500, 1800),
  ('Torreón - María Mercado de López Sánchez', 6500, 1800),
  ('Torreón - Miguel Alemán', 6500, 1800),
  ('Torreón - Miguel de La Madrid', 6500, 1800),
  ('Torreón - Miguel Hidalgo', 6500, 1800),
  ('Torreón - Moctezuma', 6500, 1800),
  ('Torreón - Monumental Madero', 6500, 1800),
  ('Torreón - Morelos', 6500, 1800),
  ('Torreón - Narciso Mendoza', 6500, 1800),
  ('Torreón - Navarro', 6500, 1800),
  ('Torreón - Nueva Corona', 6500, 1800),
  ('Torreón - Nueva Creación', 6500, 1800),
  ('Torreón - Nueva Laguna Norte', 6500, 1800),
  ('Torreón - Nueva Laguna Sur', 6500, 1800),
  ('Torreón - Nueva Merced', 6500, 1800),
  ('Torreón - Nueva Rosita', 6500, 1800),
  ('Torreón - Nueva Villas California', 6500, 1800),
  ('Torreón - Nuevo México', 6500, 1800),
  ('Torreón - Palmas Aeropuerto', 6500, 1800),
  ('Torreón - Palmas la Rosita', 6500, 1800),
  ('Torreón - Palmas San Isidro', 6500, 1800),
  ('Torreón - Paraíso del Nazas', 6500, 1800),
  ('Torreón - Plan de Ayala', 6500, 1800),
  ('Torreón - Plan de San Luis', 6500, 1800),
  ('Torreón - Plaza Jumbo', 6500, 1800),
  ('Torreón - Polvorera', 6500, 1800),
  ('Torreón - Prados del Oriente', 6500, 1800),
  ('Torreón - Primera Rinconada de la Unión', 6500, 1800),
  ('Torreón - PROVITEC', 6500, 1800),
  ('Torreón - Quinta la Merced', 6500, 1800),
  ('Torreón - Residencial la Hacienda', 6500, 1800),
  ('Torreón - Residencial los Cedros', 6500, 1800),
  ('Torreón - Rinconada Zaragoza', 6500, 1800),
  ('Torreón - Rincón de la Merced', 6500, 1800),
  ('Torreón - Rincón del Valle', 6500, 1800),
  ('Torreón - Rincón San José', 6500, 1800),
  ('Torreón - Rincón San Ángel', 6500, 1800),
  ('Torreón - Rogelio Montemayor', 6500, 1800),
  ('Torreón - Rosario Villanueva', 6500, 1800),
  ('Torreón - Salvador Allende', 6500, 1800),
  ('Torreón - San Carlos', 6500, 1800),
  ('Torreón - San Felipe', 6500, 1800),
  ('Torreón - San José', 6500, 1800),
  ('Torreón - Santa Anita', 6500, 1800),
  ('Torreón - Santa Bárbara (Colonia)', 6500, 1800),
  ('Torreón - Santa Elena', 6500, 1800),
  ('Torreón - Santa María', 6500, 1800),
  ('Torreón - Santa Sofía', 6500, 1800),
  ('Torreón - Satélite de la Laguna', 6500, 1800),
  ('Torreón - Segunda Rinconada de la Unión', 6500, 1800),
  ('Torreón - Tierra y Libertad', 6500, 1800),
  ('Torreón - Torreón 2000', 6500, 1800),
  ('Torreón - Torreón Residencial', 6500, 1800),
  ('Torreón - Torreón y Anexas', 6500, 1800),
  ('Torreón - Universidad', 6500, 1800),
  ('Torreón - Vencedora', 6500, 1800),
  ('Torreón - Vicente Guerrero', 6500, 1800),
  ('Torreón - Victoria', 6500, 1800),
  ('Torreón - Villa Jacarandas', 6500, 1800),
  ('Torreón - Villas del Valle', 6500, 1800),
  ('Torreón - Villas Residenciales', 6500, 1800),
  ('Torreón - Vista Hermosa', 6500, 1800),
  ('Torreón - Zaragoza', 6500, 1800),
  ('Torreón - Zaragoza Norte', 6500, 1800),
  ('Torreón - Albia', 4200, 650),
  ('Torreón - Amapolas [Escobera]', 4200, 650),
  ('Torreón - Amapolas Uno', 4200, 650),
  ('Torreón - Ampuero (La Arenosa)', 4200, 650),
  ('Torreón - Anna', 4200, 650),
  ('Torreón - Antonio Guerrero', 4200, 650),
  ('Torreón - Antonio Noriega', 4200, 650),
  ('Torreón - Barreal de Guadalupe', 4200, 650),
  ('Torreón - Braulio Fernández Aguirre (Providencia)', 4200, 650),
  ('Torreón - Braña [Granja]', 4200, 650),
  ('Torreón - Campo Sagrado [Establo]', 4200, 650),
  ('Torreón - Carroceras', 4200, 650),
  ('Torreón - Ciudad de los Niños [Internado]', 4200, 650),
  ('Torreón - Cruz Colunga', 4200, 650),
  ('Torreón - Diana', 4200, 650),
  ('Torreón - Diez de Abril (El Queso)', 4200, 650),
  ('Torreón - Doce de Diciembre', 4200, 650),
  ('Torreón - El Cercado (El Perico)', 4200, 650),
  ('Torreón - El Chaparral', 4200, 650),
  ('Torreón - El Clavel (El Rosario)', 4200, 650),
  ('Torreón - El Cuatro', 4200, 650),
  ('Torreón - El Diamante', 4200, 650),
  ('Torreón - El Doce', 4200, 650),
  ('Torreón - El Duraznito (El Ranchito)', 4200, 650),
  ('Torreón - El Encino', 4200, 650),
  ('Torreón - El Estanque', 4200, 650),
  ('Torreón - El Mostrenco (Euskal)', 4200, 650),
  ('Torreón - El Pacífico', 4200, 650),
  ('Torreón - El Perú', 4200, 650),
  ('Torreón - El Perú (Albia Dos)', 4200, 650),
  ('Torreón - El Pozo de Calvo', 4200, 650),
  ('Torreón - El Águila (Ejido)', 4200, 650),
  ('Torreón - Elgera', 4200, 650),
  ('Torreón - Enrique Murey García', 4200, 650),
  ('Torreón - Enrique Solís (Sector Seis A)', 4200, 650),
  ('Torreón - Jalisco', 4200, 650),
  ('Torreón - Jesús María Echavarría [Recreativo]', 4200, 650),
  ('Torreón - Juan Eugenio', 4200, 650),
  ('Torreón - Juan Eugenio Cinco (Cuba)', 4200, 650),
  ('Torreón - Juan Eugenio Cinco (Noria Nueva York)', 4200, 650),
  ('Torreón - Juan Eugenio Número Dos', 4200, 650),
  ('Torreón - Juan Eugenio Número Uno', 4200, 650),
  ('Torreón - La Barranca', 4200, 650),
  ('Torreón - La Cigüeña', 4200, 650),
  ('Torreón - La Colonia', 4200, 650),
  ('Torreón - La Concha', 4200, 650),
  ('Torreón - La Conchita Roja', 4200, 650),
  ('Torreón - La Cuchilla', 4200, 650),
  ('Torreón - La Familia', 4200, 650),
  ('Torreón - La Flor de Jimulco', 4200, 650),
  ('Torreón - La Fortuna', 4200, 650),
  ('Torreón - La Joyita (Recreativo la Hacienda)', 4200, 650),
  ('Torreón - La Joyita Dos (Ismael Soto González)', 4200, 650),
  ('Torreón - La Magaña', 4200, 650),
  ('Torreón - La Mancha (Albia Sociedad)', 4200, 650),
  ('Torreón - La Noria (La Rosita)', 4200, 650),
  ('Torreón - La Noria del Perú', 4200, 650),
  ('Torreón - La Noria Once', 4200, 650),
  ('Torreón - La Nueva Colonia (Peralta)', 4200, 650),
  ('Torreón - La Palma', 4200, 650),
  ('Torreón - La Polka (Albia Sector Tres)', 4200, 650),
  ('Torreón - La Presa de la Flor', 4200, 650),
  ('Torreón - La Rosa', 4200, 650),
  ('Torreón - La Sagra', 4200, 650),
  ('Torreón - La Trinidad', 4200, 650),
  ('Torreón - Lagos', 4200, 650),
  ('Torreón - Las Moras', 4200, 650),
  ('Torreón - Los Azulejos [Campestre]', 4200, 650),
  ('Torreón - Los Álvarez (San Esteban)', 4200, 650),
  ('Torreón - Marsella', 4200, 650),
  ('Torreón - Mieleras [Aeropuerto]', 4200, 650),
  ('Torreón - Monte Alegre', 4200, 650),
  ('Torreón - Montolleras', 4200, 650),
  ('Torreón - Noria 773 (La Partida)', 4200, 650),
  ('Torreón - Noria Cuatro (La Joya)', 4200, 650),
  ('Torreón - Noria de la Sociedad', 4200, 650),
  ('Torreón - Noria de la Trinidad', 4200, 650),
  ('Torreón - Noria del Uno', 4200, 650),
  ('Torreón - Noria la Cinco la Paz', 4200, 650),
  ('Torreón - Noria Sector Dieciocho la Concha (Noria Uno)', 4200, 650),
  ('Torreón - Noria Sector Seis a la Concha', 4200, 650),
  ('Torreón - Nueva la Paz', 4200, 650),
  ('Torreón - Nueva Unión (San Alberto)', 4200, 650),
  ('Torreón - Nuevo Mieleras (La Tres)', 4200, 650),
  ('Torreón - Paso del Águila', 4200, 650),
  ('Torreón - Patricio González', 4200, 650),
  ('Torreón - Providencia', 4200, 650),
  ('Torreón - Quince de Mayo (Las Magdalenas)', 4200, 650),
  ('Torreón - Quinta San Nicolás [Club Hípico]', 4200, 650),
  ('Torreón - Ramos [Granja]', 4200, 650),
  ('Torreón - Ricardo Flores Magón (Ejido)', 4200, 650),
  ('Torreón - San Agustín (Ejido)', 4200, 650),
  ('Torreón - San Antonio', 4200, 650),
  ('Torreón - San Armando', 4200, 650),
  ('Torreón - San Esteban', 4200, 650),
  ('Torreón - San Gerardo (Cardenchal)', 4200, 650),
  ('Torreón - San Luis (Ejido)', 4200, 650),
  ('Torreón - Santa Fe [Granja Porcina]', 4200, 650),
  ('Torreón - Santa Gema', 4200, 650),
  ('Torreón - Santa María (Ejido)', 4200, 650),
  ('Torreón - Sector Cuatro la Concha', 4200, 650),
  ('Torreón - Sector Doce A Santa Fe', 4200, 650),
  ('Torreón - Sector Uno Kilómetro Doce', 4200, 650),
  ('Torreón - Sendas del Bosque', 4200, 650),
  ('Torreón - Siglo XXI', 4200, 650),
  ('Torreón - Sin Cabeza', 4200, 650),
  ('Torreón - Taller los Azulejos', 4200, 650),
  ('Torreón - Torreón [Club de Caza y Tiro]', 4200, 650),
  ('Torreón - Veredas de Santa Fe', 4200, 650),
  ('Torreón - Ávila Camacho (El Coronel)', 4200, 650),
  -- Gómez Palacio
  ('Gómez Palacio - Francisco Villa Campestre', 14000, 6000),
  ('Gómez Palacio - Quintas del Desierto', 14000, 6000),
  ('Gómez Palacio - Quintas del Desierto II', 14000, 6000),
  ('Gómez Palacio - Bellavista', 9000, 3000),
  ('Gómez Palacio - Chapala Oriente', 9000, 3000),
  ('Gómez Palacio - Del Valle', 9000, 3000),
  ('Gómez Palacio - Francisco Villa', 9000, 3000),
  ('Gómez Palacio - Geovillas San Ignacio', 9000, 3000),
  ('Gómez Palacio - INFONAVIT Santa Rosa', 9000, 3000),
  ('Gómez Palacio - La Feria', 9000, 3000),
  ('Gómez Palacio - María Luisa Prado de Mayagoitia', 9000, 3000),
  ('Gómez Palacio - Quintas Villa Nápoles', 9000, 3000),
  ('Gómez Palacio - Residencial Hamburgo', 9000, 3000),
  ('Gómez Palacio - Rinconada Bugambilias', 9000, 3000),
  ('Gómez Palacio - Santiago Papasquiaro', 9000, 3000),
  ('Gómez Palacio - Villa del Pedregal', 9000, 3000),
  ('Gómez Palacio - Villa Nápoles', 9000, 3000),
  ('Gómez Palacio - Villas las Misiones', 9000, 3000),
  ('Gómez Palacio - Parque Industrial II', 6500, 1300),
  ('Gómez Palacio - Parque Industrial Lagunero', 6500, 1300),
  ('Gómez Palacio - 15 de Diciembre', 6000, 1200),
  ('Gómez Palacio - 21 de Marzo', 6000, 1200),
  ('Gómez Palacio - Abraham Rosales', 6000, 1200),
  ('Gómez Palacio - Ampliación Bellavista', 6000, 1200),
  ('Gómez Palacio - Ampliación Sacramento', 6000, 1200),
  ('Gómez Palacio - Ampliación Santa Rosa', 6000, 1200),
  ('Gómez Palacio - Boringher', 6000, 1200),
  ('Gómez Palacio - Brittingham I', 6000, 1200),
  ('Gómez Palacio - Brittingham II', 6000, 1200),
  ('Gómez Palacio - Carlos A Herrera', 6000, 1200),
  ('Gómez Palacio - Central', 6000, 1200),
  ('Gómez Palacio - Cerro de la Pila', 6000, 1200),
  ('Gómez Palacio - Cuauhtémoc', 6000, 1200),
  ('Gómez Palacio - Del Bosque', 6000, 1200),
  ('Gómez Palacio - Deportiva', 6000, 1200),
  ('Gómez Palacio - División del Norte', 6000, 1200),
  ('Gómez Palacio - Doroteo Arango', 6000, 1200),
  ('Gómez Palacio - Ejidal', 6000, 1200),
  ('Gómez Palacio - El Centenario', 6000, 1200),
  ('Gómez Palacio - El Manantial', 6000, 1200),
  ('Gómez Palacio - El Paraíso', 6000, 1200),
  ('Gómez Palacio - El Polvorón', 6000, 1200),
  ('Gómez Palacio - Ernesto Herrera Zavala', 6000, 1200),
  ('Gómez Palacio - Expo Gómez Palacio', 6000, 1200),
  ('Gómez Palacio - Felipe Carrillo Puerto', 6000, 1200),
  ('Gómez Palacio - Francisco González de La Vega', 6000, 1200),
  ('Gómez Palacio - Francisco Pérez Ríos', 6000, 1200),
  ('Gómez Palacio - Guadalupe Victoria', 6000, 1200),
  ('Gómez Palacio - Hijos de Campesinos', 6000, 1200),
  ('Gómez Palacio - Hortensias', 6000, 1200),
  ('Gómez Palacio - Héctor Mayagoitia Domínguez', 6000, 1200),
  ('Gómez Palacio - Independencia', 6000, 1200),
  ('Gómez Palacio - INFONAVIT José Campillo Sainz', 6000, 1200),
  ('Gómez Palacio - Jacinto Canek', 6000, 1200),
  ('Gómez Palacio - Jardín', 6000, 1200),
  ('Gómez Palacio - José Rebollo Acosta', 6000, 1200),
  ('Gómez Palacio - La Central', 6000, 1200),
  ('Gómez Palacio - La Herradura', 6000, 1200),
  ('Gómez Palacio - Las Agavias', 6000, 1200),
  ('Gómez Palacio - Las Flores', 6000, 1200),
  ('Gómez Palacio - Las Fuentes', 6000, 1200),
  ('Gómez Palacio - Las Granjas', 6000, 1200),
  ('Gómez Palacio - Loma Real', 6000, 1200),
  ('Gómez Palacio - Los Viñedos', 6000, 1200),
  ('Gómez Palacio - María Inés Mata de Rendón', 6000, 1200),
  ('Gómez Palacio - Miguel Hidalgo', 6000, 1200),
  ('Gómez Palacio - Morales', 6000, 1200),
  ('Gómez Palacio - Mutualismo', 6000, 1200),
  ('Gómez Palacio - Nicolás Fernández', 6000, 1200),
  ('Gómez Palacio - Niños Héroes', 6000, 1200),
  ('Gómez Palacio - Noas', 6000, 1200),
  ('Gómez Palacio - Nueva los Ángeles', 6000, 1200),
  ('Gómez Palacio - Octaviano Rendón', 6000, 1200),
  ('Gómez Palacio - Otilio Montaño', 6000, 1200),
  ('Gómez Palacio - Pensiones', 6000, 1200),
  ('Gómez Palacio - Pequeña Propiedad la Encantada', 6000, 1200),
  ('Gómez Palacio - Primavera', 6000, 1200),
  ('Gómez Palacio - Pánfilo Natera', 6000, 1200),
  ('Gómez Palacio - Rafael Castellanos', 6000, 1200),
  ('Gómez Palacio - Rebollo Acosta', 6000, 1200),
  ('Gómez Palacio - Rinconada del Parque', 6000, 1200),
  ('Gómez Palacio - Rinconada Nápoles', 6000, 1200),
  ('Gómez Palacio - Rinconadas Hamburgo', 6000, 1200),
  ('Gómez Palacio - Rincón del Pedregal', 6000, 1200),
  ('Gómez Palacio - Rincón del Pedregal 2', 6000, 1200),
  ('Gómez Palacio - Rincón Dorado', 6000, 1200),
  ('Gómez Palacio - Roberto Fierro', 6000, 1200),
  ('Gómez Palacio - Sacramento', 6000, 1200),
  ('Gómez Palacio - Salvador Nava Marínez', 6000, 1200),
  ('Gómez Palacio - San Patricio', 6000, 1200),
  ('Gómez Palacio - San Ángel', 6000, 1200),
  ('Gómez Palacio - Tierra Blanca', 6000, 1200),
  ('Gómez Palacio - Tierra y Libertad', 6000, 1200),
  ('Gómez Palacio - Valle Azul', 6000, 1200),
  ('Gómez Palacio - Valle del Guadiana', 6000, 1200),
  ('Gómez Palacio - Veredas de Santa Rita', 6000, 1200),
  ('Gómez Palacio - Villa Alejandra', 6000, 1200),
  ('Gómez Palacio - Villa del Mar', 6000, 1200),
  ('Gómez Palacio - Villas San Antonio', 6000, 1200),
  ('Gómez Palacio - Zona Industrial y Secciones', 6000, 1200),
  ('Gómez Palacio - 6 de Octubre', 3500, 450),
  ('Gómez Palacio - Agrícola La Popular', 3500, 450),
  ('Gómez Palacio - Aquiles Serdán', 3500, 450),
  ('Gómez Palacio - Arturo Martínez Adame', 3500, 450),
  ('Gómez Palacio - Bella Unión', 3500, 450),
  ('Gómez Palacio - Berlín', 3500, 450),
  ('Gómez Palacio - Buendía', 3500, 450),
  ('Gómez Palacio - California', 3500, 450),
  ('Gómez Palacio - Chihuahuita (chihuahuita Nuevo)', 3500, 450),
  ('Gómez Palacio - Colonia Establera San Francisco', 3500, 450),
  ('Gómez Palacio - Competencia', 3500, 450),
  ('Gómez Palacio - Cuba', 3500, 450),
  ('Gómez Palacio - Dinamita', 3500, 450),
  ('Gómez Palacio - Dolores', 3500, 450),
  ('Gómez Palacio - El Barro', 3500, 450),
  ('Gómez Palacio - El Castillo', 3500, 450),
  ('Gómez Palacio - El Compás', 3500, 450),
  ('Gómez Palacio - El Junco', 3500, 450),
  ('Gómez Palacio - El Paraíso (Ejido)', 3500, 450),
  ('Gómez Palacio - El Quemado', 3500, 450),
  ('Gómez Palacio - El Recuerdo', 3500, 450),
  ('Gómez Palacio - El Retoño', 3500, 450),
  ('Gómez Palacio - El Rincón de Santa Cruz', 3500, 450),
  ('Gómez Palacio - El Triunfo', 3500, 450),
  ('Gómez Palacio - El Valle de Eureka', 3500, 450),
  ('Gómez Palacio - El Vergelito', 3500, 450),
  ('Gómez Palacio - Eureka de Media Luna (eureka)', 3500, 450),
  ('Gómez Palacio - Glorieta', 3500, 450),
  ('Gómez Palacio - Independencia (Ejido)', 3500, 450),
  ('Gómez Palacio - Jabonoso', 3500, 450),
  ('Gómez Palacio - Jerusalén', 3500, 450),
  ('Gómez Palacio - Jolo (19 de Octubre)', 3500, 450),
  ('Gómez Palacio - José María Morelos y Pavón', 3500, 450),
  ('Gómez Palacio - La Luz', 3500, 450),
  ('Gómez Palacio - La Paz', 3500, 450),
  ('Gómez Palacio - La Plata', 3500, 450),
  ('Gómez Palacio - La Tehua', 3500, 450),
  ('Gómez Palacio - La Vega', 3500, 450),
  ('Gómez Palacio - Las Huertas', 3500, 450),
  ('Gómez Palacio - Las Masitas', 3500, 450),
  ('Gómez Palacio - Las Playas', 3500, 450),
  ('Gómez Palacio - Los Ángeles', 3500, 450),
  ('Gómez Palacio - María Antonieta', 3500, 450),
  ('Gómez Palacio - Noe', 3500, 450),
  ('Gómez Palacio - Nuevo Jericó', 3500, 450),
  ('Gómez Palacio - Numancia', 3500, 450),
  ('Gómez Palacio - Providencia', 3500, 450),
  ('Gómez Palacio - Pueblo Nuevo (el Siete)', 3500, 450),
  ('Gómez Palacio - Puente de La Torreña', 3500, 450),
  ('Gómez Palacio - Reforma', 3500, 450),
  ('Gómez Palacio - Rinconada', 3500, 450),
  ('Gómez Palacio - Santa Clara', 3500, 450),
  ('Gómez Palacio - Santa Cruz Luján', 3500, 450),
  ('Gómez Palacio - Urbi Villa del Cedro', 3500, 450),
  ('Gómez Palacio - Viñedo', 3500, 450),
  -- Lerdo
  ('Lerdo - Cerrada Los Reyes', 11000, 4000),
  ('Lerdo - Club de Leones (La Lomita)', 11000, 4000),
  ('Lerdo - Villa de las Flores', 11000, 4000),
  ('Lerdo - Ampliación Lucio Cabañas', 8000, 2000),
  ('Lerdo - Bega', 8000, 2000),
  ('Lerdo - Carmen Carreón', 8000, 2000),
  ('Lerdo - Castilagua', 8000, 2000),
  ('Lerdo - Cerrada el Rosario', 8000, 2000),
  ('Lerdo - Cerrada Las Margaritas', 8000, 2000),
  ('Lerdo - Cerrada San Andrés', 8000, 2000),
  ('Lerdo - Cipreses', 8000, 2000),
  ('Lerdo - Conjunto Habitacional Cerrada San Mateo', 8000, 2000),
  ('Lerdo - Del Valle', 8000, 2000),
  ('Lerdo - Huerto Escondido', 8000, 2000),
  ('Lerdo - Javier Mina', 8000, 2000),
  ('Lerdo - José Revueltas', 8000, 2000),
  ('Lerdo - Los Doctores', 8000, 2000),
  ('Lerdo - Los Pinos', 8000, 2000),
  ('Lerdo - Lucio Cabañas', 8000, 2000),
  ('Lerdo - Luis Longoria', 8000, 2000),
  ('Lerdo - Montebello', 8000, 2000),
  ('Lerdo - Mártires del 68', 8000, 2000),
  ('Lerdo - Primavera', 8000, 2000),
  ('Lerdo - Privada Las Palmas', 8000, 2000),
  ('Lerdo - Quintas San Isidro', 8000, 2000),
  ('Lerdo - Residencial Jardines', 8000, 2000),
  ('Lerdo - Reyes Esquivel', 8000, 2000),
  ('Lerdo - Rincón del Periférico', 8000, 2000),
  ('Lerdo - Rincón las Huertas', 8000, 2000),
  ('Lerdo - San Antonio', 8000, 2000),
  ('Lerdo - San Daniel', 8000, 2000),
  ('Lerdo - San Felipe', 8000, 2000),
  ('Lerdo - San Gregorio', 8000, 2000),
  ('Lerdo - San Juan', 8000, 2000),
  ('Lerdo - San Ángel', 8000, 2000),
  ('Lerdo - Simón Zamora', 8000, 2000),
  ('Lerdo - 1 de Mayo', 5800, 900),
  ('Lerdo - Ampliación Las Flores', 5800, 900),
  ('Lerdo - Ampliación San Isidro', 5800, 900),
  ('Lerdo - Arboledas', 5800, 900),
  ('Lerdo - Armando del Castillo Franco', 5800, 900),
  ('Lerdo - Cerrada de Los Puentes', 5800, 900),
  ('Lerdo - Cesar G. Meraz', 5800, 900),
  ('Lerdo - Del Parque', 5800, 900),
  ('Lerdo - El Amparo', 5800, 900),
  ('Lerdo - El Cambio', 5800, 900),
  ('Lerdo - El Edén', 5800, 900),
  ('Lerdo - Fco. Sarabia', 5800, 900),
  ('Lerdo - Filiberto García M', 5800, 900),
  ('Lerdo - Genaro Vázquez', 5800, 900),
  ('Lerdo - Jardines de Lerdo', 5800, 900),
  ('Lerdo - La Reina', 5800, 900),
  ('Lerdo - La Rueda', 5800, 900),
  ('Lerdo - Las Ladrilleras', 5800, 900),
  ('Lerdo - Las Palmas', 5800, 900),
  ('Lerdo - Los Laureles', 5800, 900),
  ('Lerdo - Lázaro Cárdenas', 5800, 900),
  ('Lerdo - Mayagoitia', 5800, 900),
  ('Lerdo - Niños Héroes', 5800, 900),
  ('Lerdo - Nogales', 5800, 900),
  ('Lerdo - Nueva Rosita', 5800, 900),
  ('Lerdo - Nuevo Jerusalén', 5800, 900),
  ('Lerdo - Nva. Jerusalem', 5800, 900),
  ('Lerdo - Privada Rincón Lerdense', 5800, 900),
  ('Lerdo - Providencia', 5800, 900),
  ('Lerdo - Prudencia Jáuregui', 5800, 900),
  ('Lerdo - Rev. Emiliano Zapata', 5800, 900),
  ('Lerdo - Roberto Fierro', 5800, 900),
  ('Lerdo - Rosales', 5800, 900),
  ('Lerdo - Rosales II', 5800, 900),
  ('Lerdo - Sacramento', 5800, 900),
  ('Lerdo - Samaniego', 5800, 900),
  ('Lerdo - San Juanito', 5800, 900),
  ('Lerdo - U H SARH', 5800, 900),
  ('Lerdo - Unidos Venceremos', 5800, 900),
  ('Lerdo - Valle del Sol', 5800, 900),
  ('Lerdo - Benito Juárez', 3800, 450),
  ('Lerdo - El Polvorín', 3800, 450),
  ('Lerdo - La Carpa', 3800, 450),
  ('Lerdo - La Ermita', 3800, 450),
  ('Lerdo - La Ferrocarrilera', 3800, 450),
  ('Lerdo - La Rinconada', 3800, 450),
  ('Lerdo - 6 de Enero', 2200, 160),
  ('Lerdo - Chocolate', 2200, 160),
  ('Lerdo - El Refugio', 2200, 160),
  ('Lerdo - Javier Rojo Gómez (la Esperanza)', 2200, 160),
  ('Lerdo - La Campana', 2200, 160),
  ('Lerdo - La Gloria', 2200, 160),
  ('Lerdo - La Unión', 2200, 160),
  ('Lerdo - Las Piedras', 2200, 160),
  ('Lerdo - Monterrey', 2200, 160),
  ('Lerdo - Nuevo Graseros', 2200, 160),
  ('Lerdo - Rancho Grande (3 Hermanas) (Propiedad Privada)', 2200, 160),
  ('Lerdo - Río Nasas', 2200, 160),
  ('Lerdo - Salamanca', 2200, 160),
  ('Lerdo - San Carlos', 2200, 160),
  ('Lerdo - Santa Anita', 2200, 160)
on conflict (name) do nothing;
-- ─────────────────────────────────────────────
-- Página y tarjeta digital del asesor (2026-12-01)
-- /asesor/<slug> es la página pública de cada asesor (foto, WhatsApp, guardar contacto, sus propiedades y un formulario).
-- · advisors.slug se genera UNA vez con el nombre (sin acentos, con guiones; -2, -3… si se repite) y ya no cambia, para que el QR
--   impreso y los enlaces mandados sigan sirviendo. Solo la oficina (apartado 'asesores') puede cambiarlo a mano: el asesor edita su
--   propio perfil (0083) pero no su enlace. La página solo muestra a quien está activo y visible en el equipo; la tabla advisors ya
--   era de lectura pública (la usa Nosotros).
-- · contact_messages.advisor_id: lo que escribe un visitante en la página llega a ESE asesor. Aviso por WhatsApp (se suma su número,
--   igual que con el asesor de una cita), push directo a Prospectos y, de una vez, un prospecto «nuevo» asignado a él
--   (advisor_message_to_prospect), para que no dependa de que alguien de la oficina convierta el mensaje. Los prospectos «nuevo»
--   sin atender siguen el aviso de siempre (1 h al asesor, 3 h a la oficina).
-- · Lectura pública (migración 0120 del lote de seguridad): el público ya solo lee unas columnas de advisors y el contacto sale por
--   funciones. Por eso aquí: `slug` se suma a las columnas públicas, `team_advisors()` lo devuelve (para «Ver perfil» en Nosotros) y
--   `advisor_by_slug()` entrega la tarjeta (con el contacto que el asesor muestra en Nosotros) solo de quien está activo y visible.
-- · Los avisos usan el secreto por función (cron_secret_for, migración 0124), no el maestro.
-- ⚠️ Requiere las migraciones 0120 (lectura pública mínima) y 0124 (cron_secret_for).
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

alter table advisors add column if not exists slug text;

create or replace function advisors_set_slug() returns trigger
language plpgsql
as $$
declare
  base text;
  candidate text;
  n int := 1;
begin
  if new.slug is not null and btrim(new.slug) <> '' then
    return new;
  end if;
  base := coalesce(nullif(trim(both '-' from regexp_replace(translate(lower(coalesce(new.name, '')), 'áéíóúüñ', 'aeiouun'), '[^a-z0-9]+', '-', 'g')), ''), 'asesor');
  candidate := base;
  while exists (select 1 from advisors a where a.slug = candidate and a.id is distinct from new.id) loop
    n := n + 1;
    candidate := base || '-' || n;
  end loop;
  new.slug := candidate;
  return new;
end;
$$;

-- El asesor edita su propio perfil, pero no su enlace ni si aparece en el equipo (eso lo decide la oficina). El orden de los
-- triggers importa: este va antes (guard < set_slug) y deja el slug como estaba para que set_slug solo rellene si falta.
create or replace function advisors_guard_self_edit() returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not has_admin_section('asesores') then
    new.active := old.active;
    new.show_in_team := old.show_in_team;
    new.slug := old.slug;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_advisors_set_slug on advisors;
create trigger trg_advisors_set_slug
before insert or update on advisors
for each row execute function advisors_set_slug();

-- A los asesores que ya existen se les pone su slug (un update sin cambios dispara el trigger).
update advisors set name = name where slug is null;

create unique index if not exists advisors_slug_key on advisors (slug);

alter table contact_messages add column if not exists advisor_id uuid references advisors(id) on delete set null;
create index if not exists idx_contact_messages_advisor on contact_messages(advisor_id);

create or replace function notify_new_contact_message() returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  advisor_phones jsonb := '[]'::jsonb;
  cita_advisor uuid;
  cita_phone text;
begin
  if new.property_id is not null then
    select coalesce(jsonb_agg(numero), '[]'::jsonb) into advisor_phones
    from (
      select coalesce(nullif(btrim(a.whatsapp), ''), nullif(btrim(a.phone), '')) as numero
      from property_advisors pa
      join advisors a on a.id = pa.advisor_id
      where pa.property_id = new.property_id
        and a.active
    ) s
    where numero is not null;
  end if;

  -- Mensajes ligados a una cita (reserva, cambio, solicitud): también va el asesor de la cita.
  if coalesce(new.details ->> 'advisor_id', '') ~ '^[0-9a-f-]{36}$' then
    cita_advisor := (new.details ->> 'advisor_id')::uuid;
    select coalesce(nullif(btrim(a.whatsapp), ''), nullif(btrim(a.phone), '')) into cita_phone
    from advisors a where a.id = cita_advisor and a.active;
    if cita_phone is not null and not advisor_phones ? cita_phone then
      advisor_phones := advisor_phones || to_jsonb(cita_phone);
    end if;
  end if;

  -- Mensajes que llegaron por la página de un asesor (0164): también va ese asesor.
  if new.advisor_id is not null then
    cita_phone := null;
    select coalesce(nullif(btrim(a.whatsapp), ''), nullif(btrim(a.phone), '')) into cita_phone
    from advisors a where a.id = new.advisor_id and a.active;
    if cita_phone is not null and not advisor_phones ? cita_phone then
      advisor_phones := advisor_phones || to_jsonb(cita_phone);
    end if;
  end if;

  perform net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/mensaje-contacto-whatsapp',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'publishable_key'),
      'x-cron-secret', cron_secret_for('mensaje-contacto-whatsapp')
    ),
    body := jsonb_build_object(
      'name', new.name,
      'phone', new.phone,
      'message', new.message,
      'advisorPhones', advisor_phones
    )
  );
  return new;
end;
$$;

-- Aviso push: además de la oficina (apartado 'mensajes'), el asesor al que va dirigido el mensaje, directo a Prospectos.
create or replace function notify_new_contact_message_push() returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/enviar-push',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'publishable_key'),
      'x-cron-secret', cron_secret_for('enviar-push')
    ),
    body := jsonb_build_object(
      'section', 'mensajes',
      'title', 'Nuevo mensaje: ' || new.name,
      'body', left(coalesce(new.message, ''), 150),
      'url', '/admin/mensajes'
    )
  );

  if new.advisor_id is not null then
    perform net.http_post(
      url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/enviar-push',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'publishable_key'),
        'x-cron-secret', cron_secret_for('enviar-push')
      ),
      body := jsonb_build_object(
        'advisorId', new.advisor_id,
        'title', 'Escribieron en tu tarjeta: ' || new.name,
        'body', left(coalesce(new.message, ''), 150),
        'url', '/admin/prospectos'
      )
    );
  end if;
  return new;
end;
$$;

-- Lo que escriben en la página de un asesor se vuelve, de una vez, un prospecto nuevo asignado a él.
create or replace function advisor_message_to_prospect() returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.advisor_id is null or new.channel <> 'asesor' then
    return new;
  end if;
  insert into prospectos (name, phone, email, source, stage, advisor_id, message_id, notes, created_by)
  values (
    coalesce(nullif(btrim(new.name), ''), 'Sin nombre'), new.phone, nullif(btrim(coalesce(new.email, '')), ''),
    'sitio', 'nuevo', new.advisor_id, new.id, new.message, 'tarjeta del asesor'
  )
  on conflict (message_id) do nothing;
  return new;
end;
$$;

drop trigger if exists trg_advisor_message_to_prospect on contact_messages;
create trigger trg_advisor_message_to_prospect
after insert on contact_messages
for each row execute function advisor_message_to_prospect();

-- ── Lectura pública de la tarjeta (ver 0120: el público solo lee unas columnas de advisors) ──
grant select (slug) on advisors to anon;

-- Nosotros: el equipo publicado, ahora también con su slug (el enlace «Ver perfil»). Cambia el tipo de lo que devuelve, así que se
-- vuelve a crear.
drop function if exists team_advisors();
create function team_advisors()
returns table (id uuid, name text, photo_url text, bio text, phone text, email text, whatsapp text, slug text)
language sql
stable
security definer
set search_path = public
as $$
  select a.id, a.name, a.photo_url, a.bio, a.phone, a.email, a.whatsapp, a.slug
  from advisors a
  where a.active = true and a.show_in_team = true
  order by a.name;
$$;

revoke all on function team_advisors() from public;
grant execute on function team_advisors() to anon, authenticated;

-- La tarjeta del asesor (/asesor/<slug>): el mismo contacto que ya muestra Nosotros, de quien está activo y visible en el equipo.
-- Nulo si el enlace no existe o el asesor está oculto.
create or replace function advisor_by_slug(p_slug text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select to_jsonb(x)
  from (
    select a.id, a.name, a.photo_url, a.bio, a.phone, a.email, a.whatsapp, a.slug, true as active, true as show_in_team
    from advisors a
    where p_slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'
      and a.slug = p_slug
      and a.active = true
      and a.show_in_team = true
  ) x;
$$;

revoke all on function advisor_by_slug(text) from public;
grant execute on function advisor_by_slug(text) to anon, authenticated;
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
-- ⚠️ Requiere la migración 0118 (rol de solo lectura: is_read_only_admin()) y la 0124 (cron_secret_for).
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
      'x-cron-secret', cron_secret_for('prospecto-coincidencias')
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
-- ─────────────────────────────────────────────
-- «Nosotros» con historia, certificaciones y foto (2026-12-23)
--
-- Se capturan en /admin/sitio y, mientras estén vacías, el sitio no muestra su espacio:
-- · Tres textos más en la lista de la 0157: `about.history`, `about.credentials` (una por renglón) y `about.photoCaption`.
--   La función es la misma de la 0157 con esas tres llaves; la lista y los límites son los de src/lib/siteTexts.js.
-- · La foto: `site_settings`, clave `about_photo` ({ "url": "https://…" } o {} si no hay), en el bucket público `site-photos`.
--   Solo sube y borra el equipo con el apartado `sitio`.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

create or replace function site_texts_valid(p_value jsonb)
returns boolean
language plpgsql
immutable
set search_path = public
as $$
declare
  limits constant jsonb := jsonb_build_object(
    'hero.title', 120, 'hero.subtitle', 300,
    'home.tools.eyebrow', 60, 'home.tools.title', 120,
    'home.sell.eyebrow', 60, 'home.sell.title', 120, 'home.sell.text', 400, 'home.sell.cta', 60, 'home.sell.ctaSecondary', 60,
    'home.seoTitle', 70, 'home.seoDescription', 200,
    'about.title', 80, 'about.intro', 800, 'about.mission', 600, 'about.vision', 600, 'about.values', 300, 'about.paymentMethodsBody', 500,
    'about.history', 1500, 'about.credentials', 600, 'about.photoCaption', 140
  );
  lang record;
  item record;
begin
  if jsonb_typeof(p_value) <> 'object' then return false; end if;
  for lang in select key, value from jsonb_each(p_value) loop
    if lang.key not in ('es', 'en') or jsonb_typeof(lang.value) <> 'object' then return false; end if;
    for item in select key, value from jsonb_each(lang.value) loop
      if not limits ? item.key then return false; end if;
      if jsonb_typeof(item.value) <> 'string' then return false; end if;
      if length(item.value #>> '{}') > (limits ->> item.key)::int then return false; end if;
      if (item.value #>> '{}') ~ '(\{\{|\}\}|\$t\()' then return false; end if;
    end loop;
  end loop;
  return true;
end;
$$;

alter table site_settings drop constraint if exists site_settings_about_photo_check;
alter table site_settings add constraint site_settings_about_photo_check check (
  key <> 'about_photo'
  or value = '{}'::jsonb
  or coalesce(jsonb_typeof(value -> 'url') = 'string' and value ->> 'url' ~ '^https://' and length(value ->> 'url') <= 500, false)
);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('site-photos', 'site-photos', true, 15728640, array['image/jpeg', 'image/png', 'image/webp', 'image/avif'])
on conflict (id) do update set file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Public can view site photos" on storage.objects;
create policy "Public can view site photos" on storage.objects
  for select using (bucket_id = 'site-photos');

drop policy if exists "Personal con sitio sube fotos del sitio" on storage.objects;
create policy "Personal con sitio sube fotos del sitio" on storage.objects
  for insert with check (bucket_id = 'site-photos' and has_admin_section('sitio'));

drop policy if exists "Personal con sitio borra fotos del sitio" on storage.objects;
create policy "Personal con sitio borra fotos del sitio" on storage.objects
  for delete using (bucket_id = 'site-photos' and has_admin_section('sitio'));

-- ─────────────────────────────────────────────
-- Última vez que funcionó cada envío automático (2026-12-29)
-- Los recordatorios, alertas y reportes podían dejar de salir sin que nadie lo notara. Cada función programada anota aquí
-- cuándo terminó bien (supabase/functions/_shared/jobRun.js) y el panel lo muestra en Respaldo. Sin correr esto los envíos
-- siguen igual; solo no queda anotado.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

create table if not exists job_runs (
  job text primary key check (job ~ '^[a-z0-9-]{1,60}$'),
  last_ok_at timestamptz not null default now()
);

alter table job_runs enable row level security;

-- Solo escribe la función con la service role key (no hay políticas para insertar ni cambiar).
drop policy if exists "Rol con apartado roles lee job_runs" on job_runs;
create policy "Rol con apartado roles lee job_runs" on job_runs for select using (has_admin_section('roles'));

-- Rol de «solo lectura» (migración 0118): toda tabla lleva sus tres políticas restrictivas, también esta.
drop policy if exists "Solo lectura: no inserta" on job_runs;
create policy "Solo lectura: no inserta" on job_runs as restrictive for insert to authenticated with check (not (select is_read_only_admin()));
drop policy if exists "Solo lectura: no modifica" on job_runs;
create policy "Solo lectura: no modifica" on job_runs as restrictive for update to authenticated using (not (select is_read_only_admin())) with check (not (select is_read_only_admin()));
drop policy if exists "Solo lectura: no borra" on job_runs;
create policy "Solo lectura: no borra" on job_runs as restrictive for delete to authenticated using (not (select is_read_only_admin()));

-- ─────────────────────────────────────────────
-- No perder datos del panel (2026-12-29)
-- Auditoría 986, 1006, 1017, 1039, 1080 y 1161.
-- · Papelera de clientes y mensajes (`deleted_at`) y de documentos de clientes (tabla aparte, para que el portal y los
--   demás lectores no vean lo borrado). Nada se borra solo: se restaura o se borra para siempre desde la papelera.
-- · Las ventas guardan el precio de lista del día en que se registran: cambiar el precio después no mueve la utilidad.
-- · Siempre queda al menos una persona con el apartado «roles».
-- · El recordatorio de WhatsApp al cliente se revisa cada hora (antes una vez al día, a las 6 de la tarde).
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

-- ── Clientes ──
alter table clients add column if not exists deleted_at timestamptz;
create index if not exists idx_clients_deleted on clients (deleted_at) where deleted_at is not null;

-- Las columnas nuevas de una vista van al final, así que `create or replace` basta.
create or replace view clients_decrypted
with (security_invoker = true) as
select
  id, name, type, email, phone, notes, active, created_at, updated_at,
  nss, (contrasena_portal is not null) as tiene_contrasena_portal, numero_credito,
  referencia1_nombre, referencia1_telefono, referencia1_correo, referencia1_direccion,
  referencia2_nombre, referencia2_telefono, referencia2_correo, referencia2_direccion,
  razon_social, registro_patronal, tel_empresa, financiamiento,
  fecha_nacimiento, estado_civil, domicilio, rfc, curp, identificacion_oficial,
  dh_apellido_paterno, dh_apellido_materno, dh_nombres, dh_curp, dh_rfc,
  dh_calle_numero, dh_colonia, dh_municipio, dh_estado, dh_codigo_postal,
  dh_telefono_casa, dh_telefono_trabajo, dh_telefono_celular,
  tags, purchase_date, deleted_at
from clients;
grant select on clients_decrypted to authenticated;

-- Mandar a la papelera apaga el enlace del portal de ese cliente (al restaurar se crea uno nuevo si hace falta).
create or replace function client_trashed_revokes_portal()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update client_portal_tokens set active = false where client_id = new.id and active;
  return new;
end;
$$;

drop trigger if exists trg_client_trashed on clients;
create trigger trg_client_trashed after update of deleted_at on clients
  for each row when (old.deleted_at is null and new.deleted_at is not null)
  execute function client_trashed_revokes_portal();

-- El aviso de «este contacto ya existe» no cuenta a los clientes de la papelera.
do $$
declare
  def text;
begin
  select pg_get_functiondef(p.oid) into def
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname = 'find_contact_duplicates';
  assert def is not null, 'no existe la función find_contact_duplicates';
  if def !~ 'c\.deleted_at is null' then
    def := regexp_replace(def, 'from clients c(\s+)where \(', 'from clients c\1where c.deleted_at is null and (');
    assert def ~ 'c\.deleted_at is null', 'no se pudo actualizar find_contact_duplicates';
    execute def;
  end if;
end $$;

-- ── Mensajes ──
alter table contact_messages add column if not exists deleted_at timestamptz;
create index if not exists idx_contact_messages_deleted on contact_messages (deleted_at) where deleted_at is not null;

-- ── Documentos de clientes ──
-- La fila completa se guarda como jsonb: así las columnas que se agreguen después a client_documents también se conservan.
create table if not exists client_documents_trash (
  id uuid primary key,
  client_id uuid not null references clients(id) on delete cascade,
  file_path text,
  data jsonb not null,
  deleted_at timestamptz not null default now()
);
create index if not exists idx_client_documents_trash_client on client_documents_trash (client_id, deleted_at desc);

alter table client_documents_trash enable row level security;
revoke all on client_documents_trash from anon;
drop policy if exists "Rol con apartado clientes maneja client_documents_trash" on client_documents_trash;
create policy "Rol con apartado clientes maneja client_documents_trash" on client_documents_trash for all to authenticated
  using (has_admin_section('clientes')) with check (has_admin_section('clientes'));
drop policy if exists "Dos pasos para datos sensibles" on client_documents_trash;
create policy "Dos pasos para datos sensibles" on client_documents_trash as restrictive for all to authenticated
  using (mfa_ok()) with check (mfa_ok());
drop policy if exists "Solo lectura: no inserta" on client_documents_trash;
create policy "Solo lectura: no inserta" on client_documents_trash as restrictive for insert to authenticated with check (not (select is_read_only_admin()));
drop policy if exists "Solo lectura: no modifica" on client_documents_trash;
create policy "Solo lectura: no modifica" on client_documents_trash as restrictive for update to authenticated using (not (select is_read_only_admin())) with check (not (select is_read_only_admin()));
drop policy if exists "Solo lectura: no borra" on client_documents_trash;
create policy "Solo lectura: no borra" on client_documents_trash as restrictive for delete to authenticated using (not (select is_read_only_admin()));

-- Mover entre las dos tablas en una sola operación. Con los permisos de quien llama (las políticas de arriba aplican).
create or replace function trash_client_document(p_id uuid)
returns void
language plpgsql
volatile
security invoker
set search_path = public
as $$
declare
  d client_documents;
begin
  delete from client_documents where id = p_id returning * into d;
  if d.id is null then
    raise exception 'No se encontró el documento o no tienes acceso' using errcode = '42501';
  end if;
  insert into client_documents_trash (id, client_id, file_path, data) values (d.id, d.client_id, d.file_path, to_jsonb(d));
end;
$$;

create or replace function restore_client_document(p_id uuid)
returns void
language plpgsql
volatile
security invoker
set search_path = public
as $$
declare
  t client_documents_trash;
begin
  delete from client_documents_trash where id = p_id returning * into t;
  if t.id is null then
    raise exception 'No se encontró el documento o no tienes acceso' using errcode = '42501';
  end if;
  insert into client_documents select * from jsonb_populate_record(null::client_documents, t.data);
end;
$$;

revoke all on function trash_client_document(uuid) from public, anon;
revoke all on function restore_client_document(uuid) from public, anon;
grant execute on function trash_client_document(uuid) to authenticated;
grant execute on function restore_client_document(uuid) to authenticated;

-- La papelera no alarga la conservación de la papelería: lo que cumple los 3 años también se depura ahí.
create or replace function papeleria_vencida()
returns table (kind text, id uuid, client_id uuid, bucket text, file_path text, last_activity timestamptz)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if coalesce(auth.role(), current_user) not in ('service_role', 'postgres') and not has_admin_section('roles') then
    raise exception 'Sin acceso' using errcode = '42501';
  end if;

  return query
  select 'documento'::text, d.id, d.client_id, 'client-documents'::text, d.file_path, _client_last_activity(d.client_id)
  from client_documents d
  where _client_last_activity(d.client_id) < now() - papeleria_retention()
  union all
  select 'documento_papelera'::text, d.id, d.client_id, 'client-documents'::text, d.file_path, _client_last_activity(d.client_id)
  from client_documents_trash d
  where _client_last_activity(d.client_id) < now() - papeleria_retention()
  union all
  -- Expedientes de avalúo de la Agenda: con cliente, cuenta su actividad; sin cliente, la fecha de la cita (o de la subida).
  select 'expediente'::text, e.id, a.client_id, 'agenda-expedientes'::text, e.file_path,
         case when a.client_id is not null then greatest(_client_last_activity(a.client_id), a.fecha::timestamptz) else greatest(e.created_at, a.fecha::timestamptz) end
  from agenda_expedientes e
  join agenda_citas a on a.id = e.cita_id
  where case when a.client_id is not null then greatest(_client_last_activity(a.client_id), a.fecha::timestamptz) else greatest(e.created_at, a.fecha::timestamptz) end
        < now() - papeleria_retention();
end;
$$;

revoke all on function papeleria_vencida() from public, anon;
grant execute on function papeleria_vencida() to authenticated, service_role;

-- ── Precio de lista al vender ──
alter table ventas add column if not exists precio_lista numeric;

create or replace function venta_freeze_list_price()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.precio_lista is null then
    select price into new.precio_lista from properties where id = new.property_id;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_venta_list_price on ventas;
create trigger trg_venta_list_price before insert on ventas
  for each row execute function venta_freeze_list_price();

-- Las ventas que ya estaban se quedan con el precio que tiene hoy la propiedad (el que ya usaban los reportes).
update ventas v set precio_lista = p.price from properties p where p.id = v.property_id and v.precio_lista is null;

-- La pantalla de Utilidad necesita leer ese precio.
drop policy if exists "Rol con apartado liquidaciones lee ventas" on ventas;
create policy "Rol con apartado liquidaciones lee ventas" on ventas for select to authenticated
  using (has_admin_section('liquidaciones'));

-- ── Siempre queda un administrador ──
create or replace function keep_one_admin()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Dos personas quitándose a la vez esperan turno.
  perform pg_advisory_xact_lock(hashtext('keep_one_admin'));
  if not exists (
    select 1 from admin_access aa join admin_roles ar on ar.id = aa.role_id where 'roles' = any(ar.sections)
  ) then
    raise exception 'Debe quedar al menos un administrador: antes da ese permiso a otra persona' using errcode = '23514';
  end if;
  return null;
end;
$$;

create or replace function admin_access_was_admin(p_role_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$ select exists (select 1 from admin_roles where id = p_role_id and 'roles' = any(sections)) $$;

drop trigger if exists trg_keep_one_admin_delete on admin_access;
create trigger trg_keep_one_admin_delete after delete on admin_access
  for each row when (admin_access_was_admin(old.role_id)) execute function keep_one_admin();
drop trigger if exists trg_keep_one_admin_update on admin_access;
create trigger trg_keep_one_admin_update after update of role_id on admin_access
  for each row when (admin_access_was_admin(old.role_id)) execute function keep_one_admin();
drop trigger if exists trg_keep_one_admin_role on admin_roles;
create trigger trg_keep_one_admin_role after update of sections on admin_roles
  for each row when ('roles' = any(old.sections) and not ('roles' = any(new.sections))) execute function keep_one_admin();

-- ── Recordatorio de cita por WhatsApp: cada hora ──
-- La función decide según la hora de México qué toca (ver supabase/functions/agenda-recordatorio-cliente).
select cron.schedule(
  'agenda-recordatorio-cliente',
  '0 * * * *',
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/agenda-recordatorio-cliente',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'publishable_key'),
      'x-cron-secret', cron_secret_for('agenda-recordatorio-cliente')
    ),
    body := '{}'::jsonb
  );
  $$
);

-- ─────────────────────────────────────────────
-- Orden del equipo en Nosotros (2026-12-29)
-- La oficina pone un número a cada asesor (1 sale primero); antes el orden era alfabético. Solo lo cambia quien administra asesores.
-- (bloque re-ejecutable)
-- ─────────────────────────────────────────────

alter table advisors add column if not exists sort_order integer;

drop function if exists team_advisors();
create function team_advisors()
returns table (id uuid, name text, photo_url text, bio text, phone text, email text, whatsapp text, slug text, sort_order integer)
language sql
stable
security definer
set search_path = public
as $$
  select a.id, a.name, a.photo_url, a.bio, a.phone, a.email, a.whatsapp, a.slug, a.sort_order
  from advisors a
  where a.active = true and a.show_in_team = true
  order by a.sort_order nulls last, a.name;
$$;

revoke all on function team_advisors() from public;
grant execute on function team_advisors() to anon, authenticated;

create or replace function advisors_guard_self_edit() returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not has_admin_section('asesores') then
    new.active := old.active;
    new.show_in_team := old.show_in_team;
    new.slug := old.slug;
    new.sort_order := old.sort_order;
  end if;
  return new;
end;
$$;

-- ─────────────────────────────────────────────
-- Portada del blog: descripción y pie de foto (2026-12-29)
-- La descripción la leen los lectores de pantalla y Google; el pie sale debajo de la foto. (bloque re-ejecutable)
-- ─────────────────────────────────────────────

alter table blog_posts add column if not exists cover_alt text;
alter table blog_posts add column if not exists cover_caption text;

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

-- ─────────────────────────────────────────────
-- Quién y cuándo pidió confirmar una cita (2026-12-29)
-- Desde «Mi día» se pide la confirmación por WhatsApp y no quedaba marca: dos personas podían escribirle al mismo cliente.
-- Sin correr esto se sigue escribiendo igual; solo no se ve quién ya lo hizo.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

alter table agenda_citas add column if not exists confirm_asked_at timestamptz;
alter table agenda_citas add column if not exists confirm_asked_by text;


-- ─────────────────────────────────────────────
-- Campos que faltaban en el panel (2026-12-29)
-- Quién atendió un mensaje, etiquetas de prospectos, estado y fechas de una remodelación, etapa de sus fotos, video y folleto
-- de un desarrollo, informes del mes ya enviados, cambios de asesor de un prospecto y la casa de cada llave.
-- Sin correr esto el panel sigue funcionando; solo no se guardan esos datos nuevos.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

alter table contact_messages add column if not exists handled_by text;
alter table contact_messages add column if not exists handled_at timestamptz;
alter table contact_messages add column if not exists handled_note text;

alter table prospectos add column if not exists tags text[] not null default '{}';

alter table remodel_projects add column if not exists status text check (status in ('por_iniciar', 'en_obra', 'pausado', 'terminado'));
alter table remodel_projects add column if not exists start_date date;
alter table remodel_projects add column if not exists end_date date;
alter table remodel_projects add column if not exists contractor text;

alter table remodel_progress_entries add column if not exists stage text check (stage in ('antes', 'durante', 'despues'));

-- Se muestran en el sitio: son enlaces que entrega la constructora.
alter table developments add column if not exists video_url text;
alter table developments add column if not exists tour_url text;
alter table developments add column if not exists brochure_url text;

alter table secretaria_llaves add column if not exists property_id uuid references properties(id) on delete set null;

create table if not exists visit_report_sends (
  month text not null check (month ~ '^\d{4}-\d{2}$'),
  property_id uuid not null references properties(id) on delete cascade,
  sent_by text default auth.email(),
  sent_at timestamptz not null default now(),
  primary key (month, property_id)
);
alter table visit_report_sends enable row level security;
drop policy if exists "Rol con apartado visitas maneja informes enviados" on visit_report_sends;
create policy "Rol con apartado visitas maneja informes enviados" on visit_report_sends for all
  using (has_admin_section('visitas')) with check (has_admin_section('visitas'));

create table if not exists prospecto_asesores (
  id bigint generated always as identity primary key,
  prospecto_id uuid not null references prospectos(id) on delete cascade,
  advisor_id uuid references advisors(id) on delete set null,
  at timestamptz not null default now(),
  actor text
);
create index if not exists idx_prospecto_asesores_prospecto on prospecto_asesores(prospecto_id, at);
alter table prospecto_asesores enable row level security;
drop policy if exists "Ver cambios de asesor de mis prospectos" on prospecto_asesores;
create policy "Ver cambios de asesor de mis prospectos" on prospecto_asesores for select
  using (exists (select 1 from prospectos p where p.id = prospecto_asesores.prospecto_id));
revoke insert, update, delete, truncate on prospecto_asesores from anon, authenticated;

create or replace function log_prospect_advisor() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.advisor_id is distinct from old.advisor_id then
    insert into prospecto_asesores (prospecto_id, advisor_id, actor) values (new.id, new.advisor_id, auth.email());
  end if;
  return new;
end $$;
revoke execute on function log_prospect_advisor() from public, anon, authenticated;

drop trigger if exists trg_log_prospect_advisor on prospectos;
create trigger trg_log_prospect_advisor
after update of advisor_id on prospectos
for each row execute function log_prospect_advisor();

-- Rol de «solo lectura» (migración 0118): toda tabla nueva lleva sus tres políticas restrictivas.
drop policy if exists "Solo lectura: no inserta" on visit_report_sends;
create policy "Solo lectura: no inserta" on visit_report_sends as restrictive for insert to authenticated with check (not (select is_read_only_admin()));
drop policy if exists "Solo lectura: no modifica" on visit_report_sends;
create policy "Solo lectura: no modifica" on visit_report_sends as restrictive for update to authenticated using (not (select is_read_only_admin())) with check (not (select is_read_only_admin()));
drop policy if exists "Solo lectura: no borra" on visit_report_sends;
create policy "Solo lectura: no borra" on visit_report_sends as restrictive for delete to authenticated using (not (select is_read_only_admin()));
drop policy if exists "Solo lectura: no inserta" on prospecto_asesores;
create policy "Solo lectura: no inserta" on prospecto_asesores as restrictive for insert to authenticated with check (not (select is_read_only_admin()));
drop policy if exists "Solo lectura: no modifica" on prospecto_asesores;
create policy "Solo lectura: no modifica" on prospecto_asesores as restrictive for update to authenticated using (not (select is_read_only_admin())) with check (not (select is_read_only_admin()));
drop policy if exists "Solo lectura: no borra" on prospecto_asesores;
create policy "Solo lectura: no borra" on prospecto_asesores as restrictive for delete to authenticated using (not (select is_read_only_admin()));

-- ─────────────────────────────────────────────
-- Historial y avisos que faltaban en el panel (2026-12-29)
-- Quién editó una propiedad, por qué se mandó a la papelera, dónde está publicada, historial de precios de unidades, segunda
-- búsqueda de un prospecto, aviso al nuevo asesor, registro de exportaciones, resultado de las alertas, nombre del personal,
-- informes mensuales en una sola consulta y captura de pantalla al reportar un problema.
-- Sin correr esto el panel sigue funcionando; solo faltan esos datos.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

alter table prospectos add column if not exists second_search jsonb;
alter table property_alerts add column if not exists last_send_at timestamptz;
alter table property_alerts add column if not exists last_send_error text;
alter table admin_access add column if not exists display_name text;

create table if not exists property_trash_notes (
  property_id uuid primary key references properties(id) on delete cascade,
  reason text not null,
  actor text default auth.email(),
  at timestamptz not null default now()
);
alter table property_trash_notes enable row level security;
drop policy if exists "Quien maneja propiedades anota la papelera" on property_trash_notes;
create policy "Quien maneja propiedades anota la papelera" on property_trash_notes for all
  using (has_admin_section('propiedades') or has_admin_section('naves_industriales'))
  with check (has_admin_section('propiedades') or has_admin_section('naves_industriales'));

-- Rol de «solo lectura» (migración 0118).
drop policy if exists "Solo lectura: no inserta" on property_trash_notes;
create policy "Solo lectura: no inserta" on property_trash_notes as restrictive for insert to authenticated with check (not (select is_read_only_admin()));
drop policy if exists "Solo lectura: no modifica" on property_trash_notes;
create policy "Solo lectura: no modifica" on property_trash_notes as restrictive for update to authenticated using (not (select is_read_only_admin())) with check (not (select is_read_only_admin()));
drop policy if exists "Solo lectura: no borra" on property_trash_notes;
create policy "Solo lectura: no borra" on property_trash_notes as restrictive for delete to authenticated using (not (select is_read_only_admin()));

create table if not exists property_publications (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references properties(id) on delete cascade,
  channel text not null,
  url text,
  since date not null default current_date,
  created_at timestamptz not null default now()
);
create index if not exists idx_property_publications_property on property_publications(property_id);
alter table property_publications enable row level security;
drop policy if exists "Quien maneja propiedades anota dónde está publicada" on property_publications;
create policy "Quien maneja propiedades anota dónde está publicada" on property_publications for all
  using (has_admin_section('propiedades') or has_admin_section('naves_industriales'))
  with check (has_admin_section('propiedades') or has_admin_section('naves_industriales'));

-- Rol de «solo lectura» (migración 0118).
drop policy if exists "Solo lectura: no inserta" on property_publications;
create policy "Solo lectura: no inserta" on property_publications as restrictive for insert to authenticated with check (not (select is_read_only_admin()));
drop policy if exists "Solo lectura: no modifica" on property_publications;
create policy "Solo lectura: no modifica" on property_publications as restrictive for update to authenticated using (not (select is_read_only_admin())) with check (not (select is_read_only_admin()));
drop policy if exists "Solo lectura: no borra" on property_publications;
create policy "Solo lectura: no borra" on property_publications as restrictive for delete to authenticated using (not (select is_read_only_admin()));

create table if not exists development_price_log (
  id bigint generated always as identity primary key,
  development_id uuid not null references developments(id) on delete cascade,
  unit text not null,
  old_price numeric,
  new_price numeric,
  actor text,
  at timestamptz not null default now()
);
create index if not exists idx_development_price_log on development_price_log(development_id, at desc);
alter table development_price_log enable row level security;
drop policy if exists "Quien maneja propiedades ve precios de unidades" on development_price_log;
create policy "Quien maneja propiedades ve precios de unidades" on development_price_log for select using (has_admin_section('propiedades'));
revoke insert, update, delete, truncate on development_price_log from anon, authenticated;

-- Rol de «solo lectura» (migración 0118).
drop policy if exists "Solo lectura: no inserta" on development_price_log;
create policy "Solo lectura: no inserta" on development_price_log as restrictive for insert to authenticated with check (not (select is_read_only_admin()));
drop policy if exists "Solo lectura: no modifica" on development_price_log;
create policy "Solo lectura: no modifica" on development_price_log as restrictive for update to authenticated using (not (select is_read_only_admin())) with check (not (select is_read_only_admin()));
drop policy if exists "Solo lectura: no borra" on development_price_log;
create policy "Solo lectura: no borra" on development_price_log as restrictive for delete to authenticated using (not (select is_read_only_admin()));

create or replace function log_development_prices() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into development_price_log (development_id, unit, old_price, new_price, actor)
  select new.id, n.u ->> 'number', (o.u ->> 'price')::numeric, (n.u ->> 'price')::numeric, auth.email()
  from jsonb_array_elements(coalesce(new.units, '[]'::jsonb)) n(u)
  join jsonb_array_elements(coalesce(old.units, '[]'::jsonb)) o(u) on o.u ->> 'number' = n.u ->> 'number'
  where (o.u ->> 'price') is distinct from (n.u ->> 'price');
  return new;
end $$;
revoke execute on function log_development_prices() from public, anon, authenticated;
drop trigger if exists trg_log_development_prices on developments;
create trigger trg_log_development_prices after update of units on developments
for each row execute function log_development_prices();

-- Quién cambió qué en una propiedad (sale del registro de actividad, que solo ve el apartado Roles).
create or replace function get_property_edits(p_id uuid)
returns table (at timestamptz, actor text, action text, changed text[])
language plpgsql stable security definer set search_path = public as $$
begin
  if not (has_admin_section('propiedades') or has_admin_section('naves_industriales')) then
    raise exception 'Sin acceso al apartado Propiedades' using errcode = '42501';
  end if;
  return query
    select a.at, a.actor, a.action, a.changed from audit_log a
    where a.table_name in ('properties', 'property_advisors') and a.row_id = p_id::text
    order by a.at desc limit 200;
end $$;
revoke all on function get_property_edits(uuid) from public, anon;
grant execute on function get_property_edits(uuid) to authenticated;

-- Descargas de datos personales en Actividad.
alter table audit_log drop constraint if exists audit_log_action_check;
alter table audit_log add constraint audit_log_action_check check (action in ('INSERT', 'UPDATE', 'DELETE', 'EXPORT'));
create or replace function log_data_export(p_table text, p_count int) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_table <> 'clients' or not has_admin_section('clientes') or is_read_only_admin() then
    raise exception 'Sin acceso' using errcode = '42501';
  end if;
  insert into audit_log (actor, table_name, action, label) values (auth.email(), p_table, 'EXPORT', greatest(p_count, 0)::text || ' registros');
end $$;
revoke all on function log_data_export(text, int) from public, anon;
grant execute on function log_data_export(text, int) to authenticated;

-- Los informes del mes en una sola consulta.
create or replace function visit_reports(p_ids uuid[]) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not has_admin_section('visitas') then
    raise exception 'Sin acceso al apartado Visitas' using errcode = '42501';
  end if;
  return coalesce((select jsonb_object_agg(i, _visit_report_payload(i)) from unnest(p_ids) i), '{}'::jsonb);
end $$;
revoke all on function visit_reports(uuid[]) from public, anon;
grant execute on function visit_reports(uuid[]) to authenticated;

-- Al reasignar un prospecto, el nuevo asesor recibe el aviso en su teléfono con los últimos contactos.
create or replace function notify_prospect_reassigned() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  recent text;
begin
  if new.advisor_id is not null and new.advisor_id is distinct from old.advisor_id then
    begin
      select string_agg(concat_ws(': ', c.channel, c.note), ' · ' order by c.at desc) into recent
      from (select channel, note, at from prospecto_contactos where prospecto_id = new.id order by at desc limit 2) c;
      perform net.http_post(
        url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/enviar-push',
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'publishable_key'),
          'x-cron-secret', cron_secret_for('enviar-push')
        ),
        body := jsonb_build_object(
          'advisorId', new.advisor_id,
          'title', 'Te asignaron un prospecto: ' || new.name,
          'body', left(coalesce(recent, new.looking_for, 'Todavía sin contactos anotados.'), 150),
          'url', '/admin/prospectos/' || new.id
        )
      );
    exception when others then
      raise warning 'No se pudo avisar la reasignación: %', sqlerrm; -- el cambio de asesor se guarda igual
    end;
  end if;
  return new;
end $$;
revoke execute on function notify_prospect_reassigned() from public, anon, authenticated;
drop trigger if exists trg_notify_prospect_reassigned on prospectos;
create trigger trg_notify_prospect_reassigned after update of advisor_id on prospectos
for each row execute function notify_prospect_reassigned();

-- Capturas al reportar un problema: las sube cualquiera del equipo y solo las ve el apartado Roles.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('problem-screenshots', 'problem-screenshots', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists "El equipo sube capturas de problemas" on storage.objects;
create policy "El equipo sube capturas de problemas" on storage.objects for insert to authenticated
  with check (bucket_id = 'problem-screenshots' and exists (select 1 from admin_access a where a.email = lower(auth.email())));
drop policy if exists "El apartado roles ve capturas de problemas" on storage.objects;
create policy "El apartado roles ve capturas de problemas" on storage.objects for select to authenticated
  using (bucket_id = 'problem-screenshots' and has_admin_section('roles'));

-- ─────────────────────────────────────────────
-- Secretaría, testimonios, bitácora, comisiones, solicitudes y accesos (2026-12-29)
-- Auditoría 1072, 1078, 1108, 1109, 1141, 1162, 1164, 1165, 1166, 1167, 1169, 1174 y 1175.
-- Solo agrega columnas y funciones: nada se borra ni cambia lo ya capturado.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

-- ── Secretaría: llave ligada a la propiedad, devolución prometida, correcciones con constancia y firma ──
alter table secretaria_llaves add column if not exists property_id uuid references properties(id) on delete set null;
alter table secretaria_llaves add column if not exists due_at timestamptz;
alter table secretaria_llaves add column if not exists signature text check (signature is null or char_length(signature) <= 300000);
alter table secretaria_llaves add column if not exists edits jsonb not null default '[]';
alter table secretaria_documentos add column if not exists signature text check (signature is null or char_length(signature) <= 300000);
alter table secretaria_documentos add column if not exists edits jsonb not null default '[]';

-- Cada corrección deja quién, cuándo y cómo estaba antes (la devolución de una llave no es una corrección).
create or replace function secretaria_keep_edit()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  skip text[] := array['edits', 'signature', 'returned_at', 'signed_reception'];
  antes jsonb;
begin
  select coalesce(jsonb_object_agg(o.key, o.value), '{}'::jsonb) into antes
  from jsonb_each(to_jsonb(old) - skip) o
  where (to_jsonb(new) -> o.key) is distinct from o.value;
  new.edits := old.edits;
  if antes <> '{}'::jsonb then
    new.edits := old.edits || jsonb_build_object('at', now(), 'by', auth.email(), 'before', antes);
  end if;
  return new;
end;
$$;

drop trigger if exists trg_secretaria_edit on secretaria_llaves;
create trigger trg_secretaria_edit before update on secretaria_llaves for each row execute function secretaria_keep_edit();
drop trigger if exists trg_secretaria_edit on secretaria_documentos;
create trigger trg_secretaria_edit before update on secretaria_documentos for each row execute function secretaria_keep_edit();

-- ── Testimonios: autorización para publicar, orden y destacado ──
alter table testimonials add column if not exists consent_on date;
alter table testimonials add column if not exists sort_order integer not null default 0;
alter table testimonials add column if not exists featured boolean not null default false;

-- ── Bitácora: proveedor, forma de pago y reembolso ──
alter table property_log add column if not exists proveedor text check (proveedor is null or char_length(proveedor) <= 120);
alter table property_log add column if not exists forma_pago text check (forma_pago is null or forma_pago in ('efectivo', 'transferencia', 'tarjeta', 'cheque'));
alter table property_log add column if not exists reembolsado boolean not null default false;

-- ── Comisiones: cómo se pagó ──
alter table commissions add column if not exists paid_method text check (paid_method is null or paid_method in ('efectivo', 'transferencia', 'tarjeta', 'cheque'));
alter table commissions add column if not exists paid_reference text check (paid_reference is null or char_length(paid_reference) <= 120);

-- ── Gastos: una cotización corregida es una versión nueva; la anterior se conserva ──
alter table expense_reports add column if not exists replaces_id uuid references expense_reports(id) on delete set null;

-- ── Avalúo y crédito: en qué van ──
alter table solicitudes_avaluo add column if not exists estatus text not null default 'pedido' check (estatus in ('pedido', 'visita', 'entregado', 'cancelado'));
alter table solicitudes_avaluo add column if not exists valuador text check (valuador is null or char_length(valuador) <= 120);
alter table solicitudes_avaluo add column if not exists costo numeric check (costo is null or costo >= 0);
alter table solicitudes_avaluo add column if not exists fecha_prometida date;
alter table solicitudes_credito add column if not exists estatus text not null default 'capturada' check (estatus in ('capturada', 'ingresada', 'dictaminada', 'firmada', 'rechazada'));
alter table solicitudes_credito add column if not exists seguimiento_el date;
alter table solicitudes_credito add column if not exists prospecto_id uuid references prospectos(id) on delete set null;

-- ── Derechos ARCO: rectificación y oposición, con fecha límite y estado ──
alter table arco_requests drop constraint if exists arco_requests_kind_check;
alter table arco_requests add constraint arco_requests_kind_check check (kind in ('acceso', 'cancelacion', 'rectificacion', 'oposicion'));
alter table arco_requests add column if not exists status text not null default 'atendida' check (status in ('abierta', 'atendida'));
alter table arco_requests add column if not exists due_on date;

-- 20 días hábiles (sin contar sábados ni domingos; los festivos no se descuentan, así la fecha nunca queda más tarde de lo debido).
create or replace function arco_fecha_limite(p_desde date)
returns date
language sql
immutable
as $$
  select d::date from generate_series(p_desde + 1, p_desde + 40, interval '1 day') as g(d)
  where extract(isodow from d) < 6 order by d offset 19 limit 1;
$$;

create or replace function arco_registrar(p_query text, p_kind text)
returns uuid
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  e text;
  p text;
  nuevo uuid;
begin
  if is_read_only_admin() then raise exception 'Tu rol es de solo lectura' using errcode = '42501'; end if;
  perform arco_guard();
  if p_kind not in ('rectificacion', 'oposicion') then
    raise exception 'Tipo de solicitud no válido' using errcode = '22023';
  end if;
  select o_email, o_phone into e, p from arco_parse(p_query);
  insert into arco_requests (kind, subject_hash, performed_by, status, due_on)
  values (p_kind, encode(sha256(convert_to(coalesce(e, p), 'utf8')), 'hex'), arco_actor(), 'abierta', arco_fecha_limite((now() at time zone 'America/Monterrey')::date))
  returning id into nuevo;
  return nuevo;
end;
$$;

create or replace function arco_atender(p_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = public
as $$
begin
  if is_read_only_admin() then raise exception 'Tu rol es de solo lectura' using errcode = '42501'; end if;
  perform arco_guard();
  update arco_requests set status = 'atendida' where id = p_id;
end;
$$;

revoke execute on function arco_fecha_limite(date) from public, anon;
revoke execute on function arco_registrar(text, text), arco_atender(uuid) from public, anon;
grant execute on function arco_registrar(text, text), arco_atender(uuid) to authenticated;

-- ── Accesos: cuándo entró cada quien por última vez (solo para quien maneja los accesos) ──
create or replace function admin_last_sign_ins()
returns table (email text, last_sign_in_at timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select lower(a.email), max(u.last_sign_in_at)
  from admin_access a join auth.users u on lower(u.email) = lower(a.email)
  where has_admin_section('roles')
  group by 1;
$$;

revoke execute on function admin_last_sign_ins() from public, anon;
grant execute on function admin_last_sign_ins() to authenticated;

-- ─────────────────────────────────────────────
-- Tarifas, plantillas, metas, reporte semanal, actividad y trámites (2026-12-29)
-- Auditoría 1074, 1086, 1095, 1115, 1120, 1132, 1145, 1148 y 1188.
-- Solo agrega columnas, una tabla y permisos de lectura: nada se borra ni cambia lo ya capturado.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

-- ── Gastos: desde cuándo aplica cada tarifa y su historial (1074) ──
alter table expense_concepts add column if not exists vigente_desde date;
alter table expense_concepts add column if not exists updated_by text;

create table if not exists expense_concept_history (
  id bigint generated always as identity primary key,
  concept_id uuid not null,
  municipality text not null,
  profile text not null,
  name text not null,
  kind text not null,
  value numeric not null,
  vigente_desde date,
  changed_at timestamptz not null default now(),
  changed_by text
);
create index if not exists idx_expense_concept_history on expense_concept_history (concept_id, changed_at desc);
alter table expense_concept_history enable row level security;
drop policy if exists "Rol con apartado gastos ve el historial de tarifas" on expense_concept_history;
create policy "Rol con apartado gastos ve el historial de tarifas" on expense_concept_history for select using (has_admin_section('gastos'));
revoke insert, update, delete, truncate on expense_concept_history from anon, authenticated;
grant select on expense_concept_history to authenticated;
drop policy if exists "Solo lectura: no inserta" on expense_concept_history;
create policy "Solo lectura: no inserta" on expense_concept_history as restrictive for insert to authenticated with check (not (select is_read_only_admin()));
drop policy if exists "Solo lectura: no modifica" on expense_concept_history;
create policy "Solo lectura: no modifica" on expense_concept_history as restrictive for update to authenticated using (not (select is_read_only_admin())) with check (not (select is_read_only_admin()));
drop policy if exists "Solo lectura: no borra" on expense_concept_history;
create policy "Solo lectura: no borra" on expense_concept_history as restrictive for delete to authenticated using (not (select is_read_only_admin()));

create or replace function expense_concept_keep_history()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.updated_by := auth.email();
  if tg_op = 'UPDATE' and (new.value, new.kind, new.name, new.vigente_desde) is distinct from (old.value, old.kind, old.name, old.vigente_desde) then
    insert into expense_concept_history (concept_id, municipality, profile, name, kind, value, vigente_desde, changed_by)
    values (old.id, old.municipality, old.profile, old.name, old.kind, old.value, old.vigente_desde, auth.email());
  end if;
  return new;
end;
$$;
revoke execute on function expense_concept_keep_history() from public, anon, authenticated;
drop trigger if exists trg_expense_concept_history on expense_concepts;
create trigger trg_expense_concept_history before insert or update on expense_concepts
  for each row execute function expense_concept_keep_history();

-- ── Valuación: ajustes por estado, antigüedad y esquina (1086) ──
alter table valuation_estimates add column if not exists adjustments jsonb;

-- ── Materiales: el porcentaje para avisar de un alza es de toda la oficina (1095) ──
drop policy if exists "Personal de materiales crea el umbral de alzas" on site_settings;
create policy "Personal de materiales crea el umbral de alzas" on site_settings for insert
  with check (key = 'material_rise_threshold' and has_admin_section('materiales'));
drop policy if exists "Personal de materiales edita el umbral de alzas" on site_settings;
create policy "Personal de materiales edita el umbral de alzas" on site_settings for update
  using (key = 'material_rise_threshold' and has_admin_section('materiales'))
  with check (key = 'material_rise_threshold' and has_admin_section('materiales'));

-- ── Plantillas de documentos: se guardan las últimas cinco versiones (1115) ──
alter table document_templates add column if not exists versions jsonb not null default '[]';

create or replace function document_template_keep_version()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.versions := old.versions;
  if (new.name, new.body, new.custom_fields) is distinct from (old.name, old.body, old.custom_fields) then
    select coalesce(jsonb_agg(v order by n), '[]'::jsonb) into new.versions
    from jsonb_array_elements(
      jsonb_build_array(jsonb_build_object('at', now(), 'by', auth.email(), 'name', old.name, 'body', old.body, 'custom_fields', old.custom_fields)) || old.versions
    ) with ordinality as x(v, n)
    where n <= 5;
  end if;
  return new;
end;
$$;
drop trigger if exists trg_document_template_version on document_templates;
create trigger trg_document_template_version before update on document_templates
  for each row execute function document_template_keep_version();

-- ── Trámite del cliente: lo que pide la notaría, con fecha y responsable (1120) ──
alter table client_tramites add column if not exists notary_checklist jsonb not null default '{}';

-- ── Reportes: quien ve reportes también ve las metas (1132) ──
drop policy if exists "Reportes ve las metas" on advisor_goals;
create policy "Reportes ve las metas" on advisor_goals for select using (has_admin_section('reportes'));

-- ── Operaciones compartidas ligadas a la venta registrada (1145) ──
alter table shared_operations add column if not exists venta_id uuid references ventas(id) on delete set null;

-- ── Reporte semanal: a quién ya le llegó, para reintentar solo con quien faltó (1148) ──
alter table reporte_semanal_enviados add column if not exists enviados text[] not null default '{}';

-- ── Actividad: antes y después de los datos que no son personales (1188) ──
alter table audit_log add column if not exists diff jsonb;

create or replace function audit_row_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  j jsonb;
  o jsonb;
  changed_cols text[];
  cambios jsonb;
  visibles text[] := array['price', 'status', 'active', 'featured', 'stage', 'zone', 'type', 'operation', 'price_per_m2', 'land_price_per_m2',
                          'm2', 'land_m2', 'built_m2', 'bedrooms', 'bathrooms', 'monto', 'amount', 'total', 'fecha_venta', 'read_only', 'sections'];
begin
  if tg_op = 'DELETE' then
    j := to_jsonb(old);
  else
    j := to_jsonb(new);
  end if;

  if tg_op = 'UPDATE' then
    o := to_jsonb(old);
    select array_agg(k order by k) into changed_cols
    from jsonb_object_keys(j) k
    where k <> 'updated_at' and (j -> k) is distinct from (o -> k);
    -- Si lo único que cambió fue updated_at, no vale la pena registrarlo.
    if changed_cols is null then
      return new;
    end if;
    select jsonb_object_agg(k, jsonb_build_array(o -> k, j -> k)) into cambios
    from unnest(changed_cols) k
    where k = any(visibles);
  end if;

  insert into audit_log (actor, table_name, action, row_id, label, changed, diff)
  values (
    auth.email(),
    tg_table_name,
    tg_op,
    coalesce(j ->> 'id', j ->> 'property_id'),
    left(coalesce(j ->> 'name', j ->> 'title', j ->> 'reference', j ->> 'key_label', j ->> 'address', j ->> 'email', j ->> 'doc_type', j ->> 'slug', j ->> 'id'), 120),
    changed_cols,
    cambios
  );

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;
revoke execute on function audit_row_change() from public, anon, authenticated;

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

-- ─────────────────────────────────────────────
-- Expediente compartido con enlace que vence y resumen diario por correo (2026-12-29)
-- Auditoría 1122 y 1159.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

-- ── Enlaces del expediente para el notario o el banco (1122) ──
-- El enlace solo no basta: hace falta el código de 6 números, que se muestra una vez. A los 5 códigos mal se bloquea.
create table if not exists client_file_shares (
  id uuid primary key default gen_random_uuid(),
  token text not null unique default replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''),
  client_id uuid not null references clients(id) on delete cascade,
  label text check (label is null or char_length(label) <= 120),
  code_hash text not null,
  failed_attempts int not null default 0,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_by text,
  created_at timestamptz not null default now()
);
create index if not exists idx_client_file_shares on client_file_shares (client_id, created_at desc);
create table if not exists client_file_share_opens (
  id uuid primary key default gen_random_uuid(),
  share_id uuid not null references client_file_shares(id) on delete cascade,
  opened_at timestamptz not null default now(),
  ip text
);
create index if not exists idx_client_file_share_opens on client_file_share_opens (share_id, opened_at desc);

alter table client_file_shares enable row level security;
alter table client_file_share_opens enable row level security;
revoke insert, update, delete, truncate on client_file_shares, client_file_share_opens from anon, authenticated;
grant select on client_file_shares, client_file_share_opens to authenticated;
grant update (revoked_at) on client_file_shares to authenticated;

drop policy if exists "Clientes ve sus enlaces de expediente" on client_file_shares;
create policy "Clientes ve sus enlaces de expediente" on client_file_shares for select using (has_admin_section('clientes'));
drop policy if exists "Clientes revoca enlaces de expediente" on client_file_shares;
create policy "Clientes revoca enlaces de expediente" on client_file_shares for update using (has_admin_section('clientes')) with check (has_admin_section('clientes'));
drop policy if exists "Clientes ve quién abrió el expediente" on client_file_share_opens;
create policy "Clientes ve quién abrió el expediente" on client_file_share_opens for select using (has_admin_section('clientes'));
drop policy if exists "Dos pasos para datos sensibles" on client_file_shares;
create policy "Dos pasos para datos sensibles" on client_file_shares as restrictive for all to authenticated using (mfa_ok()) with check (mfa_ok());
drop policy if exists "Solo lectura: no inserta" on client_file_shares;
create policy "Solo lectura: no inserta" on client_file_shares as restrictive for insert to authenticated with check (not (select is_read_only_admin()));
drop policy if exists "Solo lectura: no modifica" on client_file_shares;
create policy "Solo lectura: no modifica" on client_file_shares as restrictive for update to authenticated using (not (select is_read_only_admin())) with check (not (select is_read_only_admin()));
drop policy if exists "Solo lectura: no borra" on client_file_shares;
create policy "Solo lectura: no borra" on client_file_shares as restrictive for delete to authenticated using (not (select is_read_only_admin()));
drop policy if exists "Solo lectura: no inserta" on client_file_share_opens;
create policy "Solo lectura: no inserta" on client_file_share_opens as restrictive for insert to authenticated with check (not (select is_read_only_admin()));
drop policy if exists "Solo lectura: no modifica" on client_file_share_opens;
create policy "Solo lectura: no modifica" on client_file_share_opens as restrictive for update to authenticated using (not (select is_read_only_admin())) with check (not (select is_read_only_admin()));
drop policy if exists "Solo lectura: no borra" on client_file_share_opens;
create policy "Solo lectura: no borra" on client_file_share_opens as restrictive for delete to authenticated using (not (select is_read_only_admin()));

create or replace function client_share_create(p_client_id uuid, p_days int default 7, p_label text default null)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  new_code text := _signing_new_code();
  r client_file_shares;
begin
  if not has_admin_section('clientes') or not mfa_ok() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if is_read_only_admin() then
    raise exception 'Tu rol es de solo lectura' using errcode = '42501';
  end if;
  insert into client_file_shares (client_id, label, code_hash, expires_at, created_by)
  values (p_client_id, nullif(left(btrim(coalesce(p_label, '')), 120), ''), 'pending', now() + make_interval(days => greatest(1, least(coalesce(p_days, 7), 30))), auth.email())
  returning * into r;
  update client_file_shares set code_hash = _signing_code_hash(r.token, new_code) where id = r.id;
  return jsonb_build_object('token', r.token, 'code', new_code, 'expires_at', r.expires_at);
end;
$$;
revoke execute on function client_share_create(uuid, int, text) from public, anon;
grant execute on function client_share_create(uuid, int, text) to authenticated;

-- Solo la función del servidor (service role) valida el código y anota quién abrió.
create or replace function client_share_open(p_token text, p_code text, p_ip text default null)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  r client_file_shares;
begin
  select * into r from client_file_shares where token = p_token for update;
  -- Inexistente, vencido o revocado se contestan igual.
  if not found or r.revoked_at is not null or r.expires_at <= now() then return jsonb_build_object('error', 'not_found'); end if;
  if r.failed_attempts >= 5 then return jsonb_build_object('error', 'locked'); end if;
  if r.code_hash <> _signing_code_hash(p_token, p_code) then
    update client_file_shares set failed_attempts = failed_attempts + 1 where id = r.id;
    return jsonb_build_object('error', 'invalid_code');
  end if;
  insert into client_file_share_opens (share_id, ip) values (r.id, left(p_ip, 60));
  return jsonb_build_object('client_id', r.client_id, 'expires_at', r.expires_at);
end;
$$;
revoke execute on function client_share_open(text, text, text) from public, anon, authenticated;
grant execute on function client_share_open(text, text, text) to service_role;

-- ── Resumen diario por correo para quien lo pida en «Mis avisos» (1159): 8:00 a. m. de México ──
select cron.schedule(
  'resumen-correo-diario',
  '0 14 * * *',
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/resumen-correo-diario',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'publishable_key'),
      'x-cron-secret', cron_secret_for('resumen-correo-diario')
    ),
    body := '{}'::jsonb
  );
  $$
);
-- ─────────────────────────────────────────────
-- 1060: el folio de cada inspección nueva es consecutivo (INSP-00001) y ya no cambia.
-- Los folios que ya se emitieron se quedan como están.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

create sequence if not exists property_inspection_folio_seq;
revoke all on sequence property_inspection_folio_seq from public, anon, authenticated;

create or replace function property_inspection_set_folio() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  n bigint;
begin
  if tg_op = 'UPDATE' then
    new.folio := old.folio;
    return new;
  end if;
  if coalesce(trim(new.folio), '') = '' then
    loop
      n := nextval('property_inspection_folio_seq');
      new.folio := 'INSP-' || case when n < 100000 then lpad(n::text, 5, '0') else n::text end;
      exit when not exists (select 1 from property_inspections where folio = new.folio);
    end loop;
  elsif new.folio ~ '^INSP-[0-9]{5,9}$' then
    -- Al restaurar un respaldo llegan folios ya emitidos: el contador sigue desde el mayor.
    n := substring(new.folio from 6)::bigint;
    perform setval('property_inspection_folio_seq', greatest(n, (select last_value from property_inspection_folio_seq)));
  end if;
  return new;
end $$;

revoke all on function property_inspection_set_folio() from public, anon, authenticated;

drop trigger if exists property_inspection_folio on property_inspections;
create trigger property_inspection_folio before insert or update on property_inspections
  for each row execute function property_inspection_set_folio();
-- ─────────────────────────────────────────────
-- Cada mensaje del sitio se vuelve prospecto solo (2026-12-30)
-- Antes alguien tenía que abrir Mensajes y tocar «Pasar a prospecto»; lo que nadie pasaba se podía perder, porque la depuración (0129),
-- si está encendida, borra los mensajes a la semana. Ahora, al llegar un mensaje de un interesado:
-- · Si ya hay un prospecto ABIERTO con ese teléfono (últimos 10 dígitos) o correo, el mensaje se le suma (nota y seguimiento para hoy):
--   no se duplica a la persona ni se le cambia de asesor ni de etapa. Uno cerrado o perdido no cuenta como abierto.
-- · Si no, se crea en «nuevo» con asesor: uno de la propiedad que le interesa o, si no hay, el que menos prospectos abiertos tiene. Son
--   las reglas de «Asignar automáticamente» (src/lib/assignAdvisor.js): solo activos, y se salta a quien está ausente hoy.
-- · Al asesor le llega un push. Si nadie lo atiende, sigue el aviso de siempre (1 h al asesor, 3 h después a la oficina).
-- Solo para los canales de message_becomes_prospect(): las visitas y la tarjeta del asesor ya crean el suyo, y un canal nuevo no entra
-- hasta que se agregue. Sin teléfono ni correo, o si es spam, tampoco.
-- · Marcar un mensaje como spam quita el prospecto que creó, solo si nadie lo ha tocado; «No es spam» lo vuelve a crear.
-- · contact_messages.prospecto_id dice en qué prospecto quedó cada mensaje (el público no lo puede escribir).
-- Si algo de esto falla, el mensaje se guarda igual (queda un WARNING y el botón de siempre). Los mensajes anteriores no se tocan.
-- Las mismas reglas, para el modo demo, en src/lib/messagePromotion.js.
-- (bloque re-ejecutable: puede copiarse y pegarse solo en el SQL Editor)
-- ─────────────────────────────────────────────

alter table contact_messages add column if not exists prospecto_id uuid references prospectos(id) on delete set null;
create index if not exists idx_contact_messages_prospecto on contact_messages(prospecto_id) where prospecto_id is not null;

drop policy if exists "Public can insert contact messages" on contact_messages;
create policy "Public can insert contact messages" on contact_messages for insert with check (prospecto_id is null);

create or replace function message_becomes_prospect(p_channel text) returns boolean
language sql immutable
as $$ select coalesce(p_channel, 'formulario') in ('formulario', 'solicitud', 'whatsapp', 'simulador', 'estimacion', 'comparador', 'guia', 'alerta') $$;

-- A quién le toca un prospecto nuevo (null si no hay ningún asesor activo).
create or replace function pick_prospect_advisor(p_property_id uuid) returns uuid
language sql
stable
security definer
set search_path = public
as $$
  with today as (
    select (now() at time zone 'America/Mexico_City')::date as d
  ), active as (
    select a.id, a.name,
      not exists (select 1 from advisor_time_off o, today where o.advisor_id = a.id and today.d between o.fecha_inicio and o.fecha_fin) as present
    from advisors a
    where a.active is not false
  ), pool as (
    -- Si todos están ausentes se reparte entre todos: es mejor que quede con alguien.
    select id, name from active where present or not exists (select 1 from active where present)
  ), of_property as (
    select p.id from pool p join property_advisors pa on pa.advisor_id = p.id where pa.property_id = p_property_id
  )
  select p.id
  from pool p
  left join prospectos k on k.advisor_id = p.id
  where p.id in (select id from of_property) or not exists (select 1 from of_property)
  group by p.id, p.name
  order by
    count(k.id) filter (where k.stage in ('nuevo', 'contactado', 'interesado', 'negociacion')),
    count(k.id) filter (where k.created_at >= now() - interval '7 days'),
    p.name, p.id
  limit 1;
$$;

revoke all on function pick_prospect_advisor(uuid) from public, anon, authenticated;

-- Pasa UN mensaje a prospecto y devuelve el id del prospecto (null si no aplica). Llamarla dos veces no duplica nada.
create or replace function promote_contact_message(p_message_id uuid) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  m contact_messages;
  existing prospectos;
  today date := (now() at time zone 'America/Mexico_City')::date;
  v_phone text;
  v_email text;
  v_advisor uuid;
  v_id uuid;
  v_new boolean := false;
begin
  select * into m from contact_messages where id = p_message_id;
  if m.id is null or m.status = 'spam' or not message_becomes_prospect(m.channel) then return null; end if;
  v_phone := normalize_contact_phone(m.phone);
  v_email := normalize_contact_email(m.email);
  if v_phone is null and v_email is null then return null; end if;

  -- Dos mensajes de la misma persona al mismo tiempo: el segundo espera y encuentra al prospecto del primero.
  if v_phone is not null then perform pg_advisory_xact_lock(hashtextextended('prospecto-tel:' || v_phone, 0)); end if;
  if v_email is not null then perform pg_advisory_xact_lock(hashtextextended('prospecto-correo:' || v_email, 0)); end if;

  select id into v_id from prospectos where message_id = m.id;
  if v_id is not null then
    update contact_messages set prospecto_id = v_id where id = m.id and prospecto_id is distinct from v_id;
    return v_id;
  end if;
  if m.prospecto_id is not null then return m.prospecto_id; end if;

  select * into existing from prospectos
  where stage in ('nuevo', 'contactado', 'interesado', 'negociacion')
    and (normalize_contact_phone(phone) = v_phone or normalize_contact_email(email) = v_email)
  order by created_at desc
  limit 1;

  if found then
    v_id := existing.id;
    v_advisor := existing.advisor_id;
    if v_advisor is null or exists (select 1 from advisors where id = v_advisor and active is false) then
      v_advisor := coalesce(pick_prospect_advisor(coalesce(existing.property_id, m.property_id)), v_advisor);
    end if;
    update prospectos
    set advisor_id = v_advisor,
        phone = coalesce(nullif(btrim(phone), ''), nullif(btrim(coalesce(m.phone, '')), '')),
        email = coalesce(nullif(btrim(email), ''), nullif(btrim(m.email), '')),
        property_id = coalesce(property_id, m.property_id),
        next_followup_at = least(next_followup_at, today),
        notes = concat_ws(E'\n', nullif(btrim(notes), ''), 'Volvió a escribir el ' || to_char(today, 'DD/MM/YYYY') || ': ' || left(m.message, 1000)),
        updated_at = now()
    where id = v_id;
  else
    v_new := true;
    v_advisor := pick_prospect_advisor(m.property_id);
    insert into prospectos (name, phone, email, source, stage, advisor_id, property_id, message_id, notes, search_criteria, created_by)
    values (
      coalesce(nullif(btrim(m.name), ''), 'Sin nombre'), nullif(btrim(coalesce(m.phone, '')), ''), nullif(btrim(m.email), ''),
      case when m.channel in ('whatsapp', 'simulador', 'estimacion', 'comparador', 'alerta') then m.channel else 'sitio' end,
      'nuevo', v_advisor, m.property_id, m.id, m.message,
      -- Quien pidió avisos ya dijo qué busca: se copia para cruzarlo con las propiedades.
      case when m.channel = 'alerta' then (
        select a.criteria from property_alerts a
        where a.kind = 'search' and a.active and a.criteria <> '{}'::jsonb
          and (normalize_contact_phone(a.phone) = v_phone or normalize_contact_email(a.email) = v_email)
        order by a.created_at desc limit 1
      ) end,
      'sitio'
    )
    returning id into v_id;
  end if;

  update contact_messages set prospecto_id = v_id where id = m.id;

  -- Si a uno que ya existía se le puso asesor, ya le avisa trg_notify_prospect_reassigned (0174).
  if v_advisor is not null and (v_new or v_advisor is not distinct from existing.advisor_id) then
    -- Un push que no sale no debe deshacer el prospecto.
    begin
      perform net.http_post(
        url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/enviar-push',
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'publishable_key'),
          'x-cron-secret', cron_secret_for('enviar-push')
        ),
        body := jsonb_build_object(
          'advisorId', v_advisor,
          'title', case when v_new then 'Te tocó un prospecto: ' else 'Volvió a escribir: ' end || case when v_new then m.name else existing.name end,
          'body', left(m.message, 150),
          'url', '/admin/prospectos'
        )
      );
    exception when others then
      raise warning 'No se pudo avisar al asesor del prospecto %: %', v_id, sqlerrm;
    end;
  end if;
  return v_id;
end;
$$;

revoke all on function promote_contact_message(uuid) from public, anon, authenticated;

create or replace function contact_message_to_prospect() returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  begin
    if tg_op = 'UPDATE' and new.status = 'spam' then
      -- Solo el prospecto que creó este mensaje y que nadie ha tocado: sin ediciones (updated_at), contactos, citas, selecciones,
      -- solicitudes de crédito, cliente ni otro mensaje.
      delete from prospectos p
      where p.message_id = new.id and p.created_by = 'sitio' and p.stage = 'nuevo'
        and p.updated_at = p.created_at and p.last_contact_at is null and p.next_followup_at is null and p.client_id is null
        and not exists (select 1 from contact_messages c where c.prospecto_id = p.id and c.id <> new.id)
        and not exists (select 1 from prospecto_contactos c where c.prospecto_id = p.id)
        and not exists (select 1 from agenda_citas c where c.prospecto_id = p.id)
        and not exists (select 1 from property_selections s where s.prospecto_id = p.id)
        and not exists (select 1 from solicitudes_credito s where s.prospecto_id = p.id);
    else
      perform promote_contact_message(new.id);
    end if;
  exception when others then
    raise warning 'El mensaje % no se pudo pasar a prospecto: %', new.id, sqlerrm;
  end;
  return null;
end;
$$;

revoke all on function contact_message_to_prospect() from public, anon, authenticated;

drop trigger if exists trg_contact_message_to_prospect on contact_messages;
create trigger trg_contact_message_to_prospect
after insert on contact_messages
for each row when (new.status is distinct from 'spam') execute function contact_message_to_prospect();

drop trigger if exists trg_contact_message_spam_prospect on contact_messages;
create trigger trg_contact_message_spam_prospect
after update of status on contact_messages
for each row when ((new.status = 'spam') is distinct from (old.status = 'spam')) execute function contact_message_to_prospect();

-- Fusionar dos prospectos también pasa los mensajes del que se borra; si no, volverían a ofrecer «Pasar a prospecto». Se agrega solo
-- esa línea a la función tal como está en la base (como en 0119), para no quitarle el candado de solo lectura que ya trae.
do $$
declare
  def text := pg_get_functiondef('merge_prospects(uuid, uuid)'::regprocedure);
  anchor text := '  delete from prospectos where id = r.id;';
begin
  if def like '%update contact_messages set prospecto_id%' then return; end if;
  if position(anchor in def) = 0 then raise exception 'merge_prospects cambió: revisar cómo pasar los mensajes'; end if;
  execute replace(def, anchor, '  update contact_messages set prospecto_id = k.id where prospecto_id = r.id;' || E'\n' || anchor);
end $$;
