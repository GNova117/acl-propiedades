import { Outlet } from "react-router-dom";
import { AuthProvider } from "./AuthContext";
import LoadingState from "../components/LoadingState";
import { useAdminLocale } from "../i18n/useAdminLocale";

// Ruta «envoltorio» del panel: la sesión (AuthProvider) solo se inicializa dentro de /admin/*, no para quien navega el sitio público.
// Aquí también se bajan los textos que solo usa el panel (no viajan en la carga inicial del sitio): ninguna pantalla del panel se pinta
// antes de tenerlos.
export default function AuthShell() {
  const textsReady = useAdminLocale();
  if (!textsReady) return <LoadingState />;
  return (
    <AuthProvider>
      <Outlet />
    </AuthProvider>
  );
}
