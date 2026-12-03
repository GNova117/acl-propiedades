import { Navigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useAuth } from "../context/AuthContext";
import LoadingState from "./LoadingState";

// Rol de visita (solo lectura, ver supabase/migrations/0118): la pantalla se muestra completa para consultarla, pero todos
// sus campos y botones quedan desactivados (un <fieldset disabled> los apaga todos, también los de componentes hijos), los de
// guardar y borrar se ocultan (ver .readonly-scope en admin.css) y los enlaces para volver o ver otra pantalla siguen
// funcionando. Para cualquier otro rol no hace nada. La barrera real es la base de datos; esto es para que se vea claro.
export default function ReadOnlyScope({ children }) {
  const { readOnly } = useAuth();
  if (!readOnly) return children;
  return (
    <fieldset disabled className="readonly-scope">
      {children}
    </fieldset>
  );
}

// Pantallas de «crear»: una visita no tiene nada que hacer ahí, vuelve a la lista.
export function RequireWrite({ to, children }) {
  const { readOnly, loading } = useAuth();
  if (loading) return <LoadingState />;
  if (readOnly) return <Navigate to={to} replace />;
  return children;
}

// Pantallas que enseñan datos internos del equipo (historial de cambios con correos): no se muestran a una visita.
export function HideFromReadOnly({ children }) {
  const { readOnly, loading } = useAuth();
  const { t } = useTranslation();
  if (loading) return <LoadingState />;
  if (readOnly) return <div className="empty-state">{t("accessControl.restricted")}</div>;
  return children;
}
