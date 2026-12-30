import { lazy, Suspense, useEffect, useRef, useState } from "react";
import SiteNotice from "./components/SiteNotice";
import { lazyPage } from "./i18n/lazyPage";
import { lazyRoute } from "./lib/lazyRoute";
import { registerPublicRoutes } from "./lib/publicRoutes";
import { useFormErrorLinks } from "./lib/formErrorLinks";
import { useTranslation } from "react-i18next";
import { Routes, Route, useLocation } from "react-router-dom";
import { useLandingCities } from "./lib/useLandingCities";
import { useOfficeSettings } from "./lib/useOfficeSettings";
import { useSiteTexts } from "./lib/useSiteTexts";
import Header from "./components/Header";
import Footer from "./components/Footer";
import PublicTabBar from "./components/PublicTabBar";
import BackToTop from "./components/BackToTop";
import PublicInstallBanner from "./components/PublicInstallBanner";
import { applyManifest } from "./lib/manifest";
import ChatWidget from "./components/ChatWidget";
import Toaster from "./components/Toaster";
import { db } from "./lib/dataStore";
import { applyPropertyTypeLabels } from "./lib/propertyTypeLabels";
import RequireSection from "./components/RequireSection";
import ReadOnlyScope, { HideFromReadOnly, RequireWrite } from "./components/ReadOnlyScope";
import ProtectedRoute from "./components/ProtectedRoute";
import ErrorBoundary from "./components/ErrorBoundary";
import SeasonalGarland from "./components/SeasonalGarland";
import SeasonalParticles from "./components/SeasonalParticles";
import { showsSeasonalParticles } from "./lib/seasonalRoutes";
import { SPECIAL_SECTION_TYPES } from "./lib/format";
import CookieBanner from "./components/CookieBanner";
import { initAnalytics, setAnalyticsConsent, trackPageview } from "./lib/analytics";
import { pageKeyOf } from "./lib/pageKey";
import { getConsent, subscribeConsent } from "./lib/consent";
import LoadingState from "./components/LoadingState";
import { installConversionClicks } from "./lib/conversions";

// Cada página pública en su propio chunk: quien entra a /calculadora no
// descarga el código de /blog, etc. 558: el inicio también (antes iba en el
// código inicial y lo bajaba cualquier página, con sus estilos). Ya no hay
// espera de más: el HTML pide desde el principio el código de la página que
// se abrió, sea cual sea (scripts/routePreload.js), y main.jsx lo espera antes
// de pintar (preloadRoute). Va con `lazyRoute` y no con `lazyPage` porque sus
// textos viajan en la carga inicial.
const Home = lazyRoute(() => import("./pages/Home"));
const Properties = lazyPage(() => import("./pages/Properties"));
const PropertyDetail = lazyPage(() => import("./pages/PropertyDetail"));
const AdvisorPage = lazyPage(() => import("./pages/AdvisorPage"));
const ZoneLanding = lazyPage(() => import("./pages/ZoneLanding"));
const Development = lazyPage(() => import("./pages/Development"));
const Developments = lazyPage(() => import("./pages/Developments"));
const Testimonials = lazyPage(() => import("./pages/Testimonials"));
const Calculator = lazyPage(() => import("./pages/Calculator"));
const AuthShell = lazyPage(() => import("./context/AuthShell"));
const SellYourHome = lazyPage(() => import("./pages/SellYourHome"));
const CreditCompare = lazyPage(() => import("./pages/CreditCompare"));
const CreditSimulator = lazyPage(() => import("./pages/CreditSimulator"));
const BuyerGuide = lazyPage(() => import("./pages/BuyerGuide"));
const AlertUnsubscribe = lazyPage(() => import("./pages/AlertUnsubscribe"));
const About = lazyPage(() => import("./pages/About"));
const Contact = lazyPage(() => import("./pages/Contact"));
const Faq = lazyPage(() => import("./pages/Faq"));
const Favorites = lazyPage(() => import("./pages/Favorites"));
const MySpace = lazyPage(() => import("./pages/MySpace"));
const Compare = lazyPage(() => import("./pages/Compare"));
const Privacy = lazyPage(() => import("./pages/Privacy"));
const Rights = lazyPage(() => import("./pages/Rights"));
const Terms = lazyPage(() => import("./pages/Terms"));
const Blog = lazyPage(() => import("./pages/Blog"));
const BlogPost = lazyPage(() => import("./pages/BlogPost"));
const NotFound = lazyPage(() => import("./pages/NotFound"));

// Todo /admin va en su propio chunk, separado del bundle público — un
// visitante que solo ve propiedades nunca descarga el código del panel de
// administración. `Suspense` (con el mismo fallback que ya usan las
// páginas del admin mientras cargan datos) cubre el instante de red que
// tarda en bajar el chunk la primera vez que alguien entra a /admin.
const AdminLogin = lazy(() => import("./pages/admin/AdminLogin"));
const AdminCommissions = lazy(() => import("./pages/admin/AdminCommissions"));
const AdminHelp = lazy(() => import("./pages/admin/AdminHelp"));
const AdminSecurity = lazy(() => import("./pages/admin/AdminSecurity"));
const AdminNotificationPrefs = lazy(() => import("./pages/admin/AdminNotificationPrefs"));
const AdminSharedOperations = lazy(() => import("./pages/admin/AdminSharedOperations"));
const AdminBackup = lazy(() => import("./pages/admin/AdminBackup"));
const AdminErrors = lazy(() => import("./pages/admin/AdminErrors"));
const AdminInstallApp = lazy(() => import("./pages/admin/AdminInstallApp"));
const AdminPasswordReset = lazy(() => import("./pages/admin/AdminPasswordReset"));
const AdminLayout = lazy(() => import("./pages/admin/AdminLayout"));
const AdminDashboard = lazy(() => import("./pages/admin/AdminDashboard"));
const AdminHome = lazy(() => import("./pages/admin/AdminHome"));
const AdminProperties = lazy(() => import("./pages/admin/AdminProperties"));
const AdminPropertyTrash = lazy(() => import("./pages/admin/AdminPropertyTrash"));
const AdminPropertyForm = lazy(() => import("./pages/admin/AdminPropertyForm"));
const AdminDevelopments = lazy(() => import("./pages/admin/AdminDevelopments"));
const AdminDevelopmentForm = lazy(() => import("./pages/admin/AdminDevelopmentForm"));
const AdminPropertyLiquidacion = lazy(() => import("./pages/admin/AdminPropertyLiquidacion"));
const AdminPropertyHistory = lazy(() => import("./pages/admin/AdminPropertyHistory"));
const AdminAdvisors = lazy(() => import("./pages/admin/AdminAdvisors"));
const AdminAdvisorForm = lazy(() => import("./pages/admin/AdminAdvisorForm"));
const AdminMyProfile = lazy(() => import("./pages/admin/AdminMyProfile"));
const AdminShare = lazy(() => import("./pages/admin/AdminShare"));
const AdminMySales = lazy(() => import("./pages/admin/AdminMySales"));
const AdminMyDay = lazy(() => import("./pages/admin/AdminMyDay"));
const AdminZones = lazy(() => import("./pages/admin/AdminZones"));
const AdminClients = lazy(() => import("./pages/admin/AdminClients"));
const AdminClientForm = lazy(() => import("./pages/admin/AdminClientForm"));
const AdminClientDocuments = lazy(() => import("./pages/admin/AdminClientDocuments"));
const AdminClientProfiling = lazy(() => import("./pages/admin/AdminClientProfiling"));
const AdminClientJoint = lazy(() => import("./pages/admin/AdminClientJoint"));
const AdminRemodelProjects = lazy(() => import("./pages/admin/AdminRemodelProjects"));
const AdminRemodelProjectForm = lazy(() => import("./pages/admin/AdminRemodelProjectForm"));
const AdminRemodelProgress = lazy(() => import("./pages/admin/AdminRemodelProgress"));
const AdminMaterialsCatalog = lazy(() => import("./pages/admin/AdminMaterialsCatalog"));
const AdminMaterialCatalogForm = lazy(() => import("./pages/admin/AdminMaterialCatalogForm"));
const AdminConstruccionProjects = lazy(() => import("./pages/admin/AdminConstruccionProjects"));
const AdminConstruccionForm = lazy(() => import("./pages/admin/AdminConstruccionForm"));
const AdminConstruccionProject = lazy(() => import("./pages/admin/AdminConstruccionProject"));
const AdminInfonavitSimulator = lazy(() => import("./pages/admin/AdminInfonavitSimulator"));
const AdminValuation = lazy(() => import("./pages/admin/AdminValuation"));
const AdminSolicitudAvaluo = lazy(() => import("./pages/admin/AdminSolicitudAvaluo"));
const AdminSolicitudCredito = lazy(() => import("./pages/admin/AdminSolicitudCredito"));
const AdminInspections = lazy(() => import("./pages/admin/AdminInspections"));
const AdminInspectionForm = lazy(() => import("./pages/admin/AdminInspectionForm"));
const AdminInspectionCompare = lazy(() => import("./pages/admin/AdminInspectionCompare"));
const AdminRoles = lazy(() => import("./pages/admin/AdminRoles"));
const AdminLegalDocs = lazy(() => import("./pages/admin/AdminLegalDocs"));
const AdminDocumentTemplates = lazy(() => import("./pages/admin/AdminDocumentTemplates"));
const AdminDocumentTemplateForm = lazy(() => import("./pages/admin/AdminDocumentTemplateForm"));
const AdminAgenda = lazy(() => import("./pages/admin/AdminAgenda"));
const AdminAgendaForm = lazy(() => import("./pages/admin/AdminAgendaForm"));
const AdminAgendaExpedientes = lazy(() => import("./pages/admin/AdminAgendaExpedientes"));
const AdminMessages = lazy(() => import("./pages/admin/AdminMessages"));
const AdminMessageTemplates = lazy(() => import("./pages/admin/AdminMessageTemplates"));
const AdminSiteSettings = lazy(() => import("./pages/admin/AdminSiteSettings"));
const AdminTestimonials = lazy(() => import("./pages/admin/AdminTestimonials"));
const AdminSalesReports = lazy(() => import("./pages/admin/AdminSalesReports"));
const AdminPropertyBitacora = lazy(() => import("./pages/admin/AdminPropertyBitacora"));
const AdminSecretaria = lazy(() => import("./pages/admin/AdminSecretaria"));
const AdminProspects = lazy(() => import("./pages/admin/AdminProspects"));
const AdminTeamDay = lazy(() => import("./pages/admin/AdminTeamDay"));
const AdminActivity = lazy(() => import("./pages/admin/AdminActivity"));
const AdminNotFound = lazy(() => import("./pages/admin/AdminNotFound"));
const AdminArco = lazy(() => import("./pages/admin/AdminArco"));
const AdminClientHistory = lazy(() => import("./pages/admin/AdminClientHistory"));
const AdminProspectForm = lazy(() => import("./pages/admin/AdminProspectForm"));
const AdminExpenses = lazy(() => import("./pages/admin/AdminExpenses"));
const AdminExpenseHistory = lazy(() => import("./pages/admin/AdminExpenseHistory"));
const AdminVisits = lazy(() => import("./pages/admin/AdminVisits"));
const AdminVisitReports = lazy(() => import("./pages/admin/AdminVisitReports"));
const AdminVisitForm = lazy(() => import("./pages/admin/AdminVisitForm"));
const AdminPropertyVisits = lazy(() => import("./pages/admin/AdminPropertyVisits"));
// Informe que recibe el vendedor por enlace privado. Es público (sin login) pero
// no es una página del sitio: ver la ruta /informe/:token más abajo.
const PublicVisitReport = lazyPage(() => import("./pages/PublicVisitReport"));
const PublicRemodelProgress = lazyPage(() => import("./pages/PublicRemodelProgress"));
const PublicClientFile = lazyPage(() => import("./pages/PublicClientFile"));
const PublicSign = lazyPage(() => import("./pages/PublicSign"));
// Portal de documentos del cliente (Constancia de Situación Fiscal + Acta de
// nacimiento). Público (sin login) pero no es una página del sitio: ver la
// ruta /documentos/:token más abajo, igual patrón que /informe/:token y /firmar/:token.
const PortalDocuments = lazyPage(() => import("./pages/PortalDocuments"));
const PublicVisit = lazyPage(() => import("./pages/PublicVisit"));
const PublicSurvey = lazyPage(() => import("./pages/PublicSurvey"));
const PublicSelection = lazyPage(() => import("./pages/PublicSelection"));
const PublicClientIntake = lazyPage(() => import("./pages/PublicClientIntake"));
const AdminSignatures = lazy(() => import("./pages/admin/AdminSignatures"));
const AdminFunnel = lazy(() => import("./pages/admin/AdminFunnel"));
const AdminMonthlyReport = lazy(() => import("./pages/admin/AdminMonthlyReport"));
const AdminAlerts = lazy(() => import("./pages/admin/AdminAlerts"));
const AdminBlog = lazy(() => import("./pages/admin/AdminBlog"));
const AdminBlogForm = lazy(() => import("./pages/admin/AdminBlogForm"));
const AdminNovedades = lazy(() => import("./pages/admin/AdminNovedades"));
const AdminNovedadesForm = lazy(() => import("./pages/admin/AdminNovedadesForm"));

const SPECIAL_SECTION_KEYS = Object.keys(SPECIAL_SECTION_TYPES);

function PublicLayout({ children }) {
  const { t } = useTranslation();
  // key={page}, no location.search: cambiar de página desvanece el
  // contenido de entrada, pero cambiar solo un filtro (?tipo=casa) en la
  // misma página no — eso ya lo maneja cada página por su cuenta.
  // 566: page es la ruta, salvo cuando una redirección solo corrige la dirección (ver lib/pageKey.js): ahí la página no se
  // vuelve a montar (ni a pedir sus datos) y la visita se cuenta una vez.
  const location = useLocation();
  const { pathname } = location;
  const page = pageKeyOf(location);
  const trackedPage = useRef(null);
  // Google Analytics solo corre si la persona lo aceptó en el aviso de cookies (CookieBanner).
  const [consent, setConsentState] = useState(getConsent);
  useFormErrorLinks(); // 261: errores ligados a su campo y foco al primer error tras enviar

  useEffect(() => subscribeConsent(setConsentState), []);

  useEffect(() => {
    if (consent !== "granted") {
      if (consent === "denied") setAnalyticsConsent(false);
      return;
    }
    // initAnalytics() se llama aquí (no en main.jsx) y no en AdminLayout —
    // así el script de GA nunca se carga si alguien entra directo a
    // /admin sin pasar por una página pública en la misma visita. Es
    // idempotente (guardia interna en analytics.js), así que llamarla en
    // cada cambio de ruta no reinicia nada.
    initAnalytics();
    if (trackedPage.current === page) return;
    trackedPage.current = page;
    trackPageview(pathname);
  }, [page, pathname, consent]);

  // Toques a WhatsApp o al teléfono de la oficina, en cualquier parte del sitio público (lib/conversions.js).
  useEffect(() => installConversionClicks(), []);

  return (
    <>
      <a href="#main-content" className="skip-link">{t("a11y.skipToContent")}</a>
      {/* Cada pieza fuera del contenido va en su propio ErrorBoundary: si una falla se quita ella sola y la página sigue (antes un
          error en el encabezado, el pie o el chat dejaba todo en blanco). */}
      <ErrorBoundary fallback={null}><SiteNotice /></ErrorBoundary>
      <ErrorBoundary fallback={null}><Header /></ErrorBoundary>
      <ErrorBoundary fallback={null}><SeasonalGarland /></ErrorBoundary>
      <main id="main-content" key={page} className="page-transition" style={{ flex: 1 }}>
        <ErrorBoundary>{children}</ErrorBoundary>
      </main>
      <ErrorBoundary fallback={null}><PublicInstallBanner /></ErrorBoundary>
      <ErrorBoundary fallback={null}><Footer /></ErrorBoundary>
      <ErrorBoundary fallback={null}><PublicTabBar /></ErrorBoundary>
      <ErrorBoundary fallback={null}><ChatWidget /></ErrorBoundary>
      <ErrorBoundary fallback={null}><BackToTop /></ErrorBoundary>
      <ErrorBoundary fallback={null}><CookieBanner /></ErrorBoundary>
    </>
  );
}

// 558: las páginas públicas (con su marco) van en una constante: <Routes> las usa tal cual y main.jsx, con preloadRoute()
// (lib/publicRoutes.js), baja el código de la que se abrió ANTES de pintar por primera vez. Así React no pasa por «cargando»
// (LoadingState) ni espera los 300 ms que se toma siempre para quitarlo: la página sale en cuanto su código llega, y mientras
// tanto se ve el logo de arranque.
// scripts/routePreload.js lee estas mismas líneas para saber qué archivos pedir desde el HTML: deben seguir con la forma
// <Route path="/ruta" element={<PublicLayout><Pagina … />.
const PUBLIC_ROUTES = (
  <>
    <Route path="/" element={<PublicLayout><Home /></PublicLayout>} />
    <Route path="/propiedades" element={<PublicLayout><Properties excludeTypes={SPECIAL_SECTION_KEYS} seoDescriptionKey="properties.seoDescription" /></PublicLayout>} />
    <Route path="/propiedades/zona/:zoneSlug" element={<PublicLayout><ZoneLanding /></PublicLayout>} />
    <Route path="/propiedades/zona/:zoneSlug/:colonySlug" element={<PublicLayout><ZoneLanding /></PublicLayout>} />
    <Route path="/propiedades/:id" element={<PublicLayout><PropertyDetail /></PublicLayout>} />
    <Route path="/asesor/:slug" element={<PublicLayout><AdvisorPage /></PublicLayout>} />
    <Route path="/desarrollos" element={<PublicLayout><Developments /></PublicLayout>} />
    <Route path="/desarrollos/:slug" element={<PublicLayout><Development /></PublicLayout>} />
    <Route path="/testimonios" element={<PublicLayout><Testimonials /></PublicLayout>} />
    <Route
      path="/rentas"
      element={
        <PublicLayout>
          <Properties rentOnly titleKey="properties.rentsTitle" subtitleKey="properties.rentsSubtitle" seoDescriptionKey="properties.rentsSeoDescription" />
        </PublicLayout>
      }
    />
    <Route
      path="/naves-industriales"
      element={
        <PublicLayout>
          <Properties fixedType="nave_industrial" titleKey="properties.industrialTitle" subtitleKey="properties.industrialSubtitle" seoDescriptionKey="properties.industrialSeoDescription" />
        </PublicLayout>
      }
    />
    <Route
      path="/terrenos"
      element={
        <PublicLayout>
          <Properties fixedType="terreno" titleKey="properties.landTitle" subtitleKey="properties.landSubtitle" seoDescriptionKey="properties.landSeoDescription" />
        </PublicLayout>
      }
    />
    <Route
      path="/locales-comerciales"
      element={
        <PublicLayout>
          <Properties fixedType="local_comercial" titleKey="properties.commercialTitle" subtitleKey="properties.commercialSubtitle" seoDescriptionKey="properties.commercialSeoDescription" />
        </PublicLayout>
      }
    />
    <Route path="/calculadora" element={<PublicLayout><Calculator /></PublicLayout>} />
    <Route path="/vende-tu-casa" element={<PublicLayout><SellYourHome /></PublicLayout>} />
    <Route path="/comparar-creditos" element={<PublicLayout><CreditCompare /></PublicLayout>} />
    <Route path="/simulador-credito" element={<PublicLayout><CreditSimulator /></PublicLayout>} />
    <Route path="/guia-del-comprador" element={<PublicLayout><BuyerGuide /></PublicLayout>} />
    <Route path="/alertas/baja/:token" element={<PublicLayout><AlertUnsubscribe /></PublicLayout>} />
    <Route path="/nosotros" element={<PublicLayout><About /></PublicLayout>} />
    <Route path="/contacto" element={<PublicLayout><Contact /></PublicLayout>} />
    <Route path="/favoritos" element={<PublicLayout><Favorites /></PublicLayout>} />
    <Route path="/mi-espacio" element={<PublicLayout><MySpace /></PublicLayout>} />
    <Route path="/comparar" element={<PublicLayout><Compare /></PublicLayout>} />
    <Route path="/aviso-de-privacidad" element={<PublicLayout><Privacy /></PublicLayout>} />
    <Route path="/carta-de-derechos" element={<PublicLayout><Rights /></PublicLayout>} />
    <Route path="/terminos-y-condiciones" element={<PublicLayout><Terms /></PublicLayout>} />
    <Route path="/preguntas-frecuentes" element={<PublicLayout><Faq /></PublicLayout>} />
    <Route path="/blog" element={<PublicLayout><Blog /></PublicLayout>} />
    <Route path="/blog/:slug" element={<PublicLayout><BlogPost /></PublicLayout>} />
  </>
);

registerPublicRoutes(PUBLIC_ROUTES);

export default function App() {
  const { pathname } = useLocation();
  useOfficeSettings(); // 456: teléfono, correo, dirección y horario de la oficina vienen del panel (se piden una vez por visita)
  useSiteTexts(); // 457: textos del inicio y de Nosotros editables desde el panel (se piden una vez por visita)
  useLandingCities(); // 506: ciudades con página propia (pie, zonas, formularios); se piden una vez por visita

  // Qué app instalable se ofrece según la zona (pública o panel): ver lib/manifest.js.
  useEffect(() => applyManifest(pathname), [pathname]);

  // 558: el inicio ya no viene en la carga inicial. Si se entró por otra página pública, se baja con calma unos segundos después
  // (cuando el navegador está desocupado), para que volver al inicio sea inmediato como antes. En el panel no hace falta.
  useEffect(() => {
    if (window.location.pathname.startsWith("/admin")) return undefined;
    let idle = 0;
    const timer = setTimeout(() => {
      const load = () => Home.preload().catch(() => {});
      idle = window.requestIdleCallback ? window.requestIdleCallback(load, { timeout: 5000 }) : setTimeout(load, 0);
    }, 4000);
    return () => {
      clearTimeout(timer);
      if (idle && window.cancelIdleCallback) window.cancelIdleCallback(idle);
    };
  }, []);

  // Nombres de tipos de propiedad editables desde /admin/zonas: se inyectan en
  // las traducciones para que se vean en todo el sitio (ver propertyTypeLabels.js).
  useEffect(() => {
    db.getPropertyTypes().then(applyPropertyTypeLabels).catch(() => {});
  }, []);

  return (
    <>
    <Suspense fallback={<LoadingState />}>
    {showsSeasonalParticles(pathname) && <SeasonalParticles />}
    <Routes>
      {PUBLIC_ROUTES}
      {/* Sin PublicLayout a propósito: ese layout manda cada ruta a Google
          Analytics y el token del enlace (que es lo que da acceso) no debe
          llegar ahí; tampoco necesita el menú ni las decoraciones del sitio. */}
      <Route path="/informe/:token" element={<ErrorBoundary><PublicVisitReport /></ErrorBoundary>} />
      {/* 451: avance de obra para el cliente; fuera de PublicLayout por lo mismo que /informe (el token no va a analítica). */}
      {/* 1122: expediente para notario o banco; fuera de PublicLayout por lo mismo que /avance. */}
      <Route path="/expediente/:token" element={<ErrorBoundary><PublicClientFile /></ErrorBoundary>} />
      <Route path="/avance/:token" element={<ErrorBoundary><PublicRemodelProgress /></ErrorBoundary>} />
      <Route path="/firmar/:token" element={<ErrorBoundary><PublicSign /></ErrorBoundary>} />
      <Route path="/documentos/:token" element={<ErrorBoundary><PortalDocuments /></ErrorBoundary>} />
      <Route path="/visita/:token" element={<ErrorBoundary><PublicVisit /></ErrorBoundary>} />
      <Route path="/opinion/:token" element={<ErrorBoundary><PublicSurvey /></ErrorBoundary>} />
      <Route path="/seleccion/:token" element={<ErrorBoundary><PublicSelection /></ErrorBoundary>} />
      <Route path="/registro/:token" element={<ErrorBoundary><PublicClientIntake /></ErrorBoundary>} />

      {/* 226: la sesión (AuthProvider) se inicializa solo dentro del panel; el sitio público no la necesita. */}
      <Route element={<AuthShell />}>
        <Route path="/admin/login" element={<AdminLogin />} />
        <Route path="/admin/restablecer" element={<AdminPasswordReset />} />
        {/* Descargar la app del CRM: sin sesión a propósito, para mandarle el enlace a un asesor nuevo. */}
        <Route path="/admin/descargar" element={<AdminInstallApp />} />
        <Route
          path="/admin"
          element={
            <ProtectedRoute>
              <AdminLayout />
            </ProtectedRoute>
          }
        >
          <Route index element={<AdminHome />} />
          <Route path="panel" element={<AdminDashboard />} />
          <Route
            path="propiedades"
            element={
              <RequireSection section="propiedades">
                <AdminProperties excludeTypes={["nave_industrial"]} />
              </RequireSection>
            }
          />
          <Route path="propiedades/papelera" element={<RequireSection section="propiedades"><AdminPropertyTrash /></RequireSection>} />
          <Route path="propiedades/nueva" element={<RequireSection section="propiedades"><RequireWrite to="/admin/propiedades"><AdminPropertyForm /></RequireWrite></RequireSection>} />
          <Route path="desarrollos" element={<RequireSection section="propiedades"><AdminDevelopments /></RequireSection>} />
          <Route path="desarrollos/nuevo" element={<RequireSection section="propiedades"><RequireWrite to="/admin/desarrollos"><AdminDevelopmentForm /></RequireWrite></RequireSection>} />
          <Route path="desarrollos/:id" element={<RequireSection section="propiedades"><ReadOnlyScope><AdminDevelopmentForm /></ReadOnlyScope></RequireSection>} />
          <Route path="propiedades/:id" element={<RequireSection section="propiedades"><AdminPropertyForm /></RequireSection>} />
          <Route path="propiedades/:id/bitacora" element={<RequireSection section="bitacora"><AdminPropertyBitacora /></RequireSection>} />
          <Route
            path="naves-industriales/:id/bitacora"
            element={
              <RequireSection section="bitacora">
                <AdminPropertyBitacora listPath="/admin/naves-industriales" />
              </RequireSection>
            }
          />
          <Route
            path="comisiones"
            element={
              <RequireSection section="liquidaciones">
                <AdminCommissions />
              </RequireSection>
            }
          />
          <Route
            path="propiedades/:id/liquidacion"
            element={
              <RequireSection section="liquidaciones">
                <AdminPropertyLiquidacion />
              </RequireSection>
            }
          />
          <Route
            path="naves-industriales"
            element={
              <RequireSection section="naves_industriales">
                <AdminProperties
                  fixedType="nave_industrial"
                  titleKey="admin.industrialWarehouses"
                  newLabelKey="admin.newIndustrialWarehouse"
                  basePath="/admin/naves-industriales"
                />
              </RequireSection>
            }
          />
          <Route
            path="naves-industriales/nueva"
            element={
              <RequireSection section="naves_industriales">
                <RequireWrite to="/admin/naves-industriales">
                  <AdminPropertyForm
                    fixedType="nave_industrial"
                    listPath="/admin/naves-industriales"
                    newTitleKey="admin.newIndustrialWarehouse"
                    editTitleKey="admin.editIndustrialWarehouse"
                  />
                </RequireWrite>
              </RequireSection>
            }
          />
          <Route
            path="naves-industriales/:id"
            element={
              <RequireSection section="naves_industriales">
                <AdminPropertyForm
                  fixedType="nave_industrial"
                  listPath="/admin/naves-industriales"
                  newTitleKey="admin.newIndustrialWarehouse"
                  editTitleKey="admin.editIndustrialWarehouse"
                />
              </RequireSection>
            }
          />
          <Route path="propiedades/:id/historial" element={<RequireSection section="propiedades"><HideFromReadOnly><AdminPropertyHistory /></HideFromReadOnly></RequireSection>} />
          <Route
            path="naves-industriales/:id/historial"
            element={
              <RequireSection section="naves_industriales">
                <HideFromReadOnly>
                  <AdminPropertyHistory listPath="/admin/naves-industriales" />
                </HideFromReadOnly>
              </RequireSection>
            }
          />
          <Route path="asesores" element={<RequireSection section="asesores"><AdminAdvisors /></RequireSection>} />
          <Route path="asesores/nuevo" element={<RequireSection section="asesores"><RequireWrite to="/admin/asesores"><AdminAdvisorForm /></RequireWrite></RequireSection>} />
          <Route path="asesores/:id" element={<RequireSection section="asesores"><ReadOnlyScope><AdminAdvisorForm /></ReadOnlyScope></RequireSection>} />
          <Route path="mi-perfil" element={<AdminMyProfile />} />
          <Route path="mis-ventas" element={<AdminMySales />} />
          <Route path="mi-dia" element={<AdminMyDay />} />
          <Route path="ayuda" element={<AdminHelp />} />
          <Route path="seguridad" element={<AdminSecurity />} />
          <Route path="mis-avisos" element={<AdminNotificationPrefs />} />
          <Route path="operaciones-compartidas" element={<RequireSection section="reportes"><AdminSharedOperations /></RequireSection>} />
          <Route path="respaldo" element={<RequireSection section="roles"><AdminBackup /></RequireSection>} />
          <Route path="errores" element={<RequireSection section="roles"><AdminErrors /></RequireSection>} />
          <Route path="zonas" element={<RequireSection section="zonas"><ReadOnlyScope><AdminZones /></ReadOnlyScope></RequireSection>} />
          <Route path="clientes" element={<RequireSection section="clientes"><AdminClients /></RequireSection>} />
          <Route path="clientes/nuevo" element={<RequireSection section="clientes"><RequireWrite to="/admin/clientes"><AdminClientForm /></RequireWrite></RequireSection>} />
          <Route path="clientes/:id" element={<RequireSection section="clientes"><AdminClientForm /></RequireSection>} />
          <Route path="clientes/:id/documentos" element={<RequireSection section="clientes"><AdminClientDocuments /></RequireSection>} />
          <Route path="clientes/:id/historial" element={<RequireSection section="clientes"><AdminClientHistory /></RequireSection>} />
          <Route path="clientes/:id/perfilamiento" element={<RequireSection section="clientes"><AdminClientProfiling /></RequireSection>} />
          <Route path="clientes/:id/conjunto" element={<RequireSection section="clientes"><AdminClientJoint /></RequireSection>} />
          <Route path="remodelaciones" element={<RequireSection section="remodelaciones"><AdminRemodelProjects /></RequireSection>} />
          <Route path="remodelaciones/nuevo" element={<RequireSection section="remodelaciones"><RequireWrite to="/admin/remodelaciones"><AdminRemodelProjectForm /></RequireWrite></RequireSection>} />
          <Route path="remodelaciones/:id" element={<RequireSection section="remodelaciones"><ReadOnlyScope><AdminRemodelProjectForm /></ReadOnlyScope></RequireSection>} />
          <Route path="remodelaciones/:id/progreso" element={<RequireSection section="remodelaciones"><AdminRemodelProgress /></RequireSection>} />
          <Route path="materiales" element={<RequireSection section="materiales"><AdminMaterialsCatalog /></RequireSection>} />
          <Route path="materiales/nuevo" element={<RequireSection section="materiales"><RequireWrite to="/admin/materiales"><AdminMaterialCatalogForm /></RequireWrite></RequireSection>} />
          <Route path="materiales/:id" element={<RequireSection section="materiales"><ReadOnlyScope><AdminMaterialCatalogForm /></ReadOnlyScope></RequireSection>} />
          <Route path="construccion" element={<RequireSection section="construccion"><AdminConstruccionProjects /></RequireSection>} />
          <Route path="construccion/nuevo" element={<RequireSection section="construccion"><RequireWrite to="/admin/construccion"><AdminConstruccionForm /></RequireWrite></RequireSection>} />
          <Route path="construccion/:id" element={<RequireSection section="construccion"><AdminConstruccionProject /></RequireSection>} />
          <Route path="credito-infonavit" element={<RequireSection section="credito_infonavit"><AdminInfonavitSimulator /></RequireSection>} />
          <Route path="valuacion" element={<RequireSection section="valuacion"><AdminValuation /></RequireSection>} />
          <Route path="solicitud-avaluo" element={<RequireSection section="valuacion"><AdminSolicitudAvaluo /></RequireSection>} />
          <Route path="solicitud-credito" element={<RequireSection section="credito_infonavit"><AdminSolicitudCredito /></RequireSection>} />
          <Route path="inspecciones" element={<RequireSection section="inspecciones"><AdminInspections /></RequireSection>} />
          <Route path="inspecciones/comparar" element={<RequireSection section="inspecciones"><AdminInspectionCompare /></RequireSection>} />
          <Route path="inspecciones/nueva" element={<RequireSection section="inspecciones"><RequireWrite to="/admin/inspecciones"><AdminInspectionForm /></RequireWrite></RequireSection>} />
          <Route path="inspecciones/:id" element={<RequireSection section="inspecciones"><ReadOnlyScope><AdminInspectionForm /></ReadOnlyScope></RequireSection>} />
          <Route path="firmas" element={<RequireSection section="documentos_legales"><AdminSignatures /></RequireSection>} />
          <Route path="documentos-legales" element={<RequireSection section="documentos_legales"><AdminLegalDocs /></RequireSection>} />
          <Route path="plantillas-documentos" element={<RequireSection section="documentos_legales"><AdminDocumentTemplates /></RequireSection>} />
          <Route path="plantillas-documentos/nueva" element={<RequireSection section="documentos_legales"><RequireWrite to="/admin/plantillas-documentos"><AdminDocumentTemplateForm /></RequireWrite></RequireSection>} />
          <Route path="plantillas-documentos/:id" element={<RequireSection section="documentos_legales"><ReadOnlyScope><AdminDocumentTemplateForm /></ReadOnlyScope></RequireSection>} />
          <Route path="actividad" element={<RequireSection section="roles"><AdminActivity /></RequireSection>} />
          <Route path="arco" element={<RequireSection section="arco"><AdminArco /></RequireSection>} />
          <Route path="sitio" element={<RequireSection section="sitio"><ReadOnlyScope><AdminSiteSettings /></ReadOnlyScope></RequireSection>} />
          <Route path="novedades" element={<RequireSection section="novedades"><AdminNovedades /></RequireSection>} />
          <Route path="novedades/nueva" element={<RequireSection section="novedades"><RequireWrite to="/admin/novedades"><AdminNovedadesForm /></RequireWrite></RequireSection>} />
          <Route path="novedades/:id" element={<RequireSection section="novedades"><ReadOnlyScope><AdminNovedadesForm /></ReadOnlyScope></RequireSection>} />
          <Route path="roles" element={<RequireSection section="roles"><AdminRoles /></RequireSection>} />
          <Route path="agenda" element={<RequireSection section="agenda"><AdminAgenda /></RequireSection>} />
          <Route path="agenda/nueva" element={<RequireSection section="agenda"><RequireWrite to="/admin/agenda"><AdminAgendaForm /></RequireWrite></RequireSection>} />
          <Route path="agenda/:id" element={<RequireSection section="agenda"><ReadOnlyScope><AdminAgendaForm /></ReadOnlyScope></RequireSection>} />
          <Route path="agenda/:id/expedientes" element={<RequireSection section="agenda"><AdminAgendaExpedientes /></RequireSection>} />
          <Route path="mensajes" element={<RequireSection section="mensajes"><AdminMessages /></RequireSection>} />
          <Route path="mensajes/plantillas" element={<RequireSection section="mensajes"><AdminMessageTemplates /></RequireSection>} />
          <Route path="testimonios" element={<RequireSection section="testimonios"><ReadOnlyScope><AdminTestimonials /></ReadOnlyScope></RequireSection>} />
          <Route path="reporte-mensual" element={<RequireSection section="reportes"><AdminMonthlyReport /></RequireSection>} />
          <Route path="reportes" element={<RequireSection section="reportes"><AdminSalesReports /></RequireSection>} />
          <Route path="secretaria" element={<RequireSection section="secretaria"><AdminSecretaria /></RequireSection>} />
          <Route path="estadisticas" element={<RequireSection section="prospectos"><AdminFunnel /></RequireSection>} />
          <Route path="alertas" element={<RequireSection section="prospectos"><AdminAlerts /></RequireSection>} />
          <Route path="blog" element={<RequireSection section="blog"><AdminBlog /></RequireSection>} />
          <Route path="blog/nuevo" element={<RequireSection section="blog"><RequireWrite to="/admin/blog"><AdminBlogForm /></RequireWrite></RequireSection>} />
          <Route path="blog/:id" element={<RequireSection section="blog"><ReadOnlyScope><AdminBlogForm /></ReadOnlyScope></RequireSection>} />
          <Route path="compartir" element={<RequireSection section="prospectos"><RequireWrite to="/admin/prospectos"><AdminShare /></RequireWrite></RequireSection>} />
          <Route path="prospectos" element={<RequireSection section="prospectos"><AdminProspects /></RequireSection>} />
          <Route path="equipo" element={<RequireSection section="prospectos"><AdminTeamDay /></RequireSection>} />
          <Route path="prospectos/nuevo" element={<RequireSection section="prospectos"><RequireWrite to="/admin/prospectos"><AdminProspectForm /></RequireWrite></RequireSection>} />
          <Route path="prospectos/:id" element={<RequireSection section="prospectos"><ReadOnlyScope><AdminProspectForm /></ReadOnlyScope></RequireSection>} />
          <Route path="gastos" element={<RequireSection section="gastos"><AdminExpenses /></RequireSection>} />
          <Route path="gastos/historial" element={<RequireSection section="gastos"><AdminExpenseHistory /></RequireSection>} />
          <Route path="visitas" element={<RequireSection section="visitas"><AdminVisits /></RequireSection>} />
          <Route path="visitas/informes" element={<RequireSection section="visitas"><AdminVisitReports /></RequireSection>} />
          <Route path="visitas/nueva" element={<RequireSection section="visitas"><RequireWrite to="/admin/visitas"><AdminVisitForm /></RequireWrite></RequireSection>} />
          <Route path="visitas/propiedad/:propertyId" element={<RequireSection section="visitas"><AdminPropertyVisits /></RequireSection>} />
          <Route path="visitas/:id" element={<RequireSection section="visitas"><ReadOnlyScope><AdminVisitForm /></ReadOnlyScope></RequireSection>} />
          <Route path="*" element={<AdminNotFound />} />
        </Route>
      </Route>

      <Route path="*" element={<PublicLayout><NotFound /></PublicLayout>} />
    </Routes>
    </Suspense>
    <Toaster />
    </>
  );
}
