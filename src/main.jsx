import { StrictMode, useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { watchBack } from "./lib/navigationGuard";
import "./fonts.css";
import "./index.css";
import "./utilities.css";
import { i18nReady } from "./i18n";
import { installDialogFocus } from "./lib/dialogFocus";
import { installErrorReporting } from "./lib/errorReporter";
import { installStore } from "./lib/installPrompt";
import { db, dbReady } from "./lib/dataStore";
import App from "./App.jsx";
import { preloadRoute } from "./lib/publicRoutes";
import { ThemeProvider } from "./context/ThemeContext";
import { FavoritesProvider } from "./context/FavoritesContext";
import { CompareProvider } from "./context/CompareContext";
import LoadingScreen from "./components/LoadingScreen";

watchBack(); // antes de que se monte el router (ver navigationGuard.js)

// Después de un despliegue nuevo, una pestaña que ya tenía la página abierta
// puede intentar cargar un fragmento de código (Vite divide el bundle en
// varios archivos) cuyo nombre con hash ya no existe en el sitio actual —
// en vez de mostrarle al usuario el error crudo de "Failed to fetch
// dynamically imported module", se recarga la página una sola vez para
// traer la versión vigente. La bandera en sessionStorage evita un bucle si
// el problema fuera realmente de red y no de una versión vieja.
// Con el almacenamiento bloqueado (Safari con cookies bloqueadas) sessionStorage lanza: sin el try la app ni se montaba.
window.addEventListener("vite:preloadError", () => {
  try {
    if (sessionStorage.getItem("acl_reload_once")) return;
    sessionStorage.setItem("acl_reload_once", "1");
  } catch {
    return; // sin almacenamiento no hay forma de evitar un bucle de recargas: mejor no recargar
  }
  window.location.reload();
});
window.setTimeout(() => {
  try {
    sessionStorage.removeItem("acl_reload_once");
  } catch {
    /* sin almacenamiento */
  }
}, 3000);

// El navegador ofrece instalar la app una sola vez, al cargar: se guarda desde aquí (ver lib/installPrompt.js).
installStore.start();

// App instalable del panel: el service worker (public/sw.js) solo da la pantalla
// de "sin conexión" y guarda los archivos con hash; las páginas y los datos
// siempre vienen de la red. Solo en producción (en desarrollo estorbaría).
if ("serviceWorker" in navigator && import.meta.env.PROD) {
  const registerWorker = () => navigator.serviceWorker.register("/sw.js").catch(() => {});
  // Este archivo puede terminar de evaluarse DESPUÉS del evento `load`: si ya pasó, se registra de inmediato; si no, al cargar.
  if (document.readyState === "complete") registerWorker();
  else window.addEventListener("load", registerWorker);
}

// La pantalla de marca solo sale en la primera visita de la sesión y en el sitio público: ni al volver a abrir una página, ni en el
// panel, ni en los enlaces privados (firma, documentos, visita, registro…), donde la persona viene a hacer algo y la espera estorba.
const SPLASH_KEY = "acl_splash_seen";
const NO_SPLASH = /^\/(admin|firmar|documentos|visita|opinion|seleccion|registro|informe)(\/|$)/;

function shouldShowSplash() {
  if (NO_SPLASH.test(window.location.pathname)) return false;
  try {
    if (sessionStorage.getItem(SPLASH_KEY)) return false;
    sessionStorage.setItem(SPLASH_KEY, "1");
  } catch {
    /* sin almacenamiento: se muestra, pero solo una vez por carga */
  }
  return true;
}

// 538: la pantalla de arranque que trae el HTML (scripts/bootSplash.js) se quita en cuanto la app se monta.
const hadBootSplash = typeof document !== "undefined" && Boolean(document.getElementById("boot-splash"));

// La pantalla de marca dura 1.5 s (los últimos 0.4 s se desvanece). 558: se cuentan desde que llegan las traducciones, que es
// cuando antes se montaba la app, y no desde que se monta: esperar el código de la página no la alarga. Si la página tarda
// más que eso, al montar solo se desvanece.
const SPLASH_MS = 1500;
const SPLASH_FADE_MS = 400;
let splashFrom = null;
const startSplashClock = () => {
  splashFrom ??= performance.now();
};
i18nReady.then(startSplashClock, startSplashClock);

// eslint-disable-next-line react/only-export-components -- ayudante que vive junto a su componente
function Root() {
  const [showLoader, setShowLoader] = useState(shouldShowSplash);
  const [splashMs] = useState(() => Math.max(SPLASH_FADE_MS, SPLASH_MS - (performance.now() - (splashFrom ?? performance.now()))));

  useEffect(() => {
    document.getElementById("boot-splash")?.remove();
  }, []);

  useEffect(() => {
    if (!showLoader) return undefined;
    const timer = setTimeout(() => setShowLoader(false), splashMs);
    return () => clearTimeout(timer);
  }, [showLoader, splashMs]);

  return (
    <ThemeProvider>
      <FavoritesProvider>
        <CompareProvider>
          <BrowserRouter>
            {showLoader && <LoadingScreen continued={hadBootSplash} duration={splashMs} fadeMs={SPLASH_FADE_MS} />}
            <App />
          </BrowserRouter>
        </CompareProvider>
      </FavoritesProvider>
    </ThemeProvider>
  );
}

// Foco del teclado en todas las ventanas emergentes (ver lib/dialogFocus.js).
installDialogFocus();
// Errores del navegador → /admin/errores (ver lib/errorReporter.js). En desarrollo no se mandan (ruido de recarga en caliente).
// 566: en modo demostración el backend llega un momento después (dbReady); un error de antes se manda en cuanto llega.
if (!import.meta.env.DEV) installErrorReporting((payload) => dbReady.then(() => db.reportClientError(payload)));

// El idioma activo ya debe estar cargado antes de pintar (el inglés se baja bajo demanda; ver src/i18n/index.js).
// 558: y el código de la página pública que se abrió (ya lo venía bajando el HTML, ver scripts/routePreload.js): así la primera
// pintada ya es la página y no «cargando». Mientras tanto se sigue viendo el logo de arranque. Tope de 8 s por si la red se
// atora: entonces se pinta como antes y la página termina de bajar sola.
// 566: en modo demostración, también el backend local (dbReady; con Supabase ya está listo).
const routeReady = Promise.race([preloadRoute(window.location.pathname), new Promise((resolve) => setTimeout(resolve, 8000))]);
Promise.all([i18nReady.catch(() => {}), routeReady, dbReady.catch(() => {})]).finally(() => {
  createRoot(document.getElementById("root")).render(
    <StrictMode>
      <Root />
    </StrictMode>
  );
});
