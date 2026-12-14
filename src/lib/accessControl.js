// Apartados del admin que se pueden otorgar/quitar por rol (admin_roles.sections
// en Supabase). "Panel" no está aquí a propósito: todo el que inicia sesión lo ve,
// no es un permiso. Si se agrega un apartado nuevo al admin en el futuro, se
// agrega su clave aquí y se le asigna a los roles que corresponda desde
// /admin/roles — no hace falta tocar RLS ni código de rutas para eso.
export const SECTION_KEYS = [
  "propiedades",
  "naves_industriales",
  "asesores",
  "zonas",
  "clientes",
  "remodelaciones",
  "materiales",
  "credito_infonavit",
  "liquidaciones",
  "documentos_legales",
  "roles",
  "agenda",
  "mensajes",
  "testimonios",
  "reportes",
  "bitacora",
  "valuacion",
  "inspecciones",
  "construccion",
  "visitas",
  "gastos",
  "secretaria",
  "prospectos",
  "blog",
  "novedades",
  "membrete",
  "sitio",
  "arco",
  // No es una pantalla: permiso para ver (descifrar) la contraseña del portal de crédito de los clientes. Necesita también
  // «clientes». En la base: can_view_portal_passwords() (migración 0160).
  "contrasenas_portal",
];

// El rol con este slug es el único con permiso para crear/editar/borrar roles
// y accesos (ver política RLS is_admin_role() en supabase/schema.sql). No es
// editable ni borrable desde /admin/roles para no dejar el sitio sin nadie que
// pueda gestionar accesos.
export const ADMIN_ROLE_SLUG = "admin";

// Rol de visita (solo lectura): puede tener CUALQUIER apartado (los verá, pero no podrá escribir nada). Lo único que no puede
// ser de solo lectura es el rol «admin». La base de datos lo hace cumplir (migraciones 0118 y 0119): políticas restrictivas
// de escritura en todas las tablas y candado en las funciones que escriben saltándose RLS.
