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
];

// El rol con este slug es el único con permiso para crear/editar/borrar roles
// y accesos (ver política RLS is_admin_role() en supabase/schema.sql). No es
// editable ni borrable desde /admin/roles para no dejar el sitio sin nadie que
// pueda gestionar accesos.
export const ADMIN_ROLE_SLUG = "admin";

// Rol de visita (solo lectura): mira los apartados que se le den, pero no escribe nada (ver supabase/migrations/0118).
// Solo puede tener ESTOS apartados —nunca clientes, prospectos, mensajes, utilidades, gastos, reportes, documentos
// legales, agenda, roles…—. La base de datos lo exige con un check en admin_roles (0118) y una prueba revisa que esta lista
// y la de la migración coincidan; si se cambia una, se cambia la otra.
export const READ_ONLY_SECTION_KEYS = ["propiedades", "naves_industriales", "zonas", "asesores", "blog", "testimonios"];

// Los apartados que se pueden marcar en un rol: todos, o solo los de la lista si el rol es de solo lectura.
export const sectionsFor = (readOnly) => (readOnly ? READ_ONLY_SECTION_KEYS : SECTION_KEYS);

// Quita de una lista de apartados los que un rol de solo lectura no puede tener.
export const onlyReadOnlySections = (sections) => (sections || []).filter((key) => READ_ONLY_SECTION_KEYS.includes(key));
