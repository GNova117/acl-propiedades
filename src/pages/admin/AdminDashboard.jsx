import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { db } from "../../lib/dataStore";
import { formatMXN, propertyListPath, propertyTypeLabel } from "../../lib/format";
import { useAuth } from "../../context/useAuth.js";
import { isBackupStale } from "../../lib/backup";
import { loadLayout, moveBlock, saveLayout, toggleBlock } from "../../lib/dashboardLayout";
import { OPEN_STAGES } from "../../lib/prospects";
import { unconvertedProspects } from "../../lib/contacts";
import { activeCitas } from "../../lib/agendaCitas";
import PendingToday from "../../components/PendingToday";
import UmaExpiredNotice from "../../components/UmaExpiredNotice";
import DashboardCharts from "../../components/DashboardCharts";
import { monthTrend } from "../../lib/monthTrend";
import "../../components/LoadingState.css";
import "./admin.css";
import { notifyLoadError } from "../../lib/loadError";
import LoadFailed from "../../components/LoadFailed";

export default function AdminDashboard() {
  const { t } = useTranslation();
  const { sections, hasSection, advisorId, session } = useAuth();
  const [properties, setProperties] = useState([]);
  // 566: hasta que llegan las propiedades, las cifras guardan el lugar de lo que falta (ver admin-stat-card--loading).
  const [propertiesLoaded, setPropertiesLoaded] = useState(false);
  const [advisors, setAdvisors] = useState([]);
  const [clients, setClients] = useState([]);
  const [remodelProjects, setRemodelProjects] = useState([]);
  const [propertyTypes, setPropertyTypes] = useState([]);
  const [messages, setMessages] = useState([]);
  const [citas, setCitas] = useState([]);
  const [analytics, setAnalytics] = useState({ loading: true, data: null });
  const [myVentas, setMyVentas] = useState([]);
  const [ventaProperties, setVentaProperties] = useState([]);
  const [myProspects, setMyProspects] = useState([]);

  const userKey = session?.user?.email;
  const [layout, setLayout] = useState(() => loadLayout(userKey));
  const changeLayout = (next) => {
    setLayout(next);
    saveLayout(userKey, next);
  };
  // El orden se aplica con `order` de flexbox; lo oculto no se pinta.
  const block = (key, children) =>
    layout.hidden.includes(key) ? null : (
      <div key={key} data-block={key} style={{ order: layout.order.indexOf(key) }}>
        {children}
      </div>
    );

  const sectionsKey = sections.join(",");
  const seesAllAgendas = advisorId == null;

  // 920: qué listas ya llegaron y cuáles fallaron. Mientras no llegan, la cifra es un guion, no un «0» que parece dato.
  const [status, setStatus] = useState({});
  const [attempt, setAttempt] = useState(0);
  const failed = Object.values(status).includes("error");
  const count = (key, value) => (status[key] === "ok" ? value : "—");

  useEffect(() => {
    const track = (key, promise, set) =>
      promise
        .then((data) => {
          set(data);
          setStatus((s) => ({ ...s, [key]: "ok" }));
        })
        .catch((err) => {
          console.error("No se pudo cargar", key, err);
          setStatus((s) => ({ ...s, [key]: "error" }));
        });
    if (hasSection("propiedades")) {
      track("properties", db.getProperties({}), setProperties).finally(() => setPropertiesLoaded(true));
      db.getPropertyTypes().then(setPropertyTypes).catch(notifyLoadError);
    }
    if (hasSection("asesores") || hasSection("agenda")) track("advisors", db.getAdvisors(), setAdvisors);
    if (hasSection("clientes") || hasSection("agenda")) track("clients", db.getClients(), setClients);
    if (hasSection("remodelaciones")) track("remodel", db.getRemodelProjects(), setRemodelProjects);
    if (hasSection("mensajes")) track("messages", db.getContactMessages(), setMessages);
    if (hasSection("agenda")) track("citas", db.getAgendaCitas(), setCitas);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sectionsKey, attempt]);

  // "Mis ventas": solo para un login vinculado a un asesor (advisorId), sin
  // pedir ningún apartado — ver las propias ventas no debería depender de
  // 'reportes' (cifras de todo el equipo) ni de 'liquidaciones' (margen de
  // la oficina). RLS en Supabase ya filtra a solo-las-propias para este
  // tipo de login (ver schema.sql, política "Asesor ve sus propias
  // ventas"); en modo demo (sin RLS real) se filtra aquí mismo con el
  // mismo criterio para que el comportamiento sea idéntico. `properties`
  // se trae aparte de la del bloque de arriba (gateada por 'propiedades')
  // porque un asesor puede no tener ese apartado y aun así necesitar los
  // títulos/precios de sus propias casas vendidas.
  useEffect(() => {
    if (advisorId == null) {
      setMyVentas([]);
      return;
    }
    Promise.all([db.getVentas(), db.getProperties({})])
      .then(([ventas, props]) => {
        setMyVentas(ventas.filter((v) => v.advisor_id === advisorId));
        setVentaProperties(props);
      })
      .catch(() => {
        setMyVentas([]);
        setVentaProperties([]);
      });
  }, [advisorId]);

  // "Mi embudo": conteo rápido del propio pipeline abierto, para complementar
  // a "Mis ventas" (lo ya cerrado) con lo que todavía está en curso sin tener
  // que entrar a Prospectos o Estadísticas del embudo. Mismo criterio que
  // "Mis ventas": solo con login vinculado a un asesor, y requiere el
  // apartado 'prospectos' (RLS de prospectos lo exige también del lado de
  // Supabase). Filtra por advisor_id aquí mismo por el mismo motivo que
  // "Mis ventas": en modo demo no hay RLS real que ya lo haga.
  useEffect(() => {
    if (advisorId == null || !hasSection("prospectos")) {
      setMyProspects([]);
      return;
    }
    db.getProspects()
      .then((prospects) => setMyProspects(prospects.filter((p) => p.advisor_id === advisorId)))
      .catch(() => setMyProspects([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [advisorId, sectionsKey]);

  // 474: los prospectos que todavía no son cliente también cuentan junto al contador de Clientes (antes decía «0» aunque hubiera prospectos).
  const [allProspects, setAllProspects] = useState([]);
  useEffect(() => {
    if (!hasSection("prospectos") || !hasSection("clientes")) {
      setAllProspects([]);
      return;
    }
    db.getProspects()
      .then(setAllProspects)
      .catch(() => setAllProspects([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sectionsKey]);
  const pendingContacts = useMemo(() => unconvertedProspects(allProspects, clients).length, [allProspects, clients]);

  const myPipelineByStage = useMemo(
    () => OPEN_STAGES.map((stage) => ({ stage, count: myProspects.filter((p) => p.stage === stage).length })),
    [myProspects]
  );
  const myPipelineTotal = myPipelineByStage.reduce((sum, s) => sum + s.count, 0);

  // No hay sección propia para esto (es tráfico agregado del sitio, no
  // dato de cliente ni financiero) — se muestra a cualquiera que llegue
  // al Dashboard, igual que este ya se ve completo sin RequireSection. En
  // modo demo no hay access_token real, así que simplemente no se llama
  // al endpoint (tampoco habría a qué Vercel Function pegarle).
  useEffect(() => {
    const token = session?.access_token;
    if (!token) {
      setAnalytics({ loading: false, data: null });
      return;
    }
    fetch("/api/analytics-summary", { headers: { Authorization: `Bearer ${token}` } })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => setAnalytics({ loading: false, data }))
      .catch(() => setAnalytics({ loading: false, data: null }));
  }, [session]);

  const byType = propertyTypes.map((pt) => ({
    type: pt.key,
    count: properties.filter((p) => p.type === pt.key).length,
  }));

  // 922: la cifra grande son las que hoy se pueden ofrecer (sin naves, que tienen su propio apartado).
  const availableCount = properties.filter((p) => p.type !== "nave_industrial" && (p.status ?? "disponible") === "disponible" && p.active && !p.archived_at).length;

  const newMessagesCount = messages.filter((m) => (m.status || "nuevo") === "nuevo").length;

  const todayCitas = useMemo(() => {
    const today = new Date().toLocaleDateString("en-CA");
    return activeCitas(citas)
      .filter((c) => c.fecha === today)
      .slice()
      .sort((a, b) => (a.hora || "").localeCompare(b.hora || ""));
  }, [citas]);

  const recentProperties = useMemo(() => {
    return properties
      .filter((p) => p.created_at)
      .slice()
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
      .slice(0, 5);
  }, [properties]);

  const ventaProperty = (id) => ventaProperties.find((p) => p.id === id);

  const myVentasStats = useMemo(() => {
    const year = new Date().getFullYear();
    const thisYear = myVentas.filter((v) => v.fecha_venta?.slice(0, 4) === String(year));
    const volume = thisYear.reduce((sum, v) => sum + (Number(v.final_price ?? ventaProperty(v.property_id)?.price) || 0), 0);
    const recent = myVentas
      .slice()
      .sort((a, b) => (b.fecha_venta || "").localeCompare(a.fecha_venta || ""))
      .slice(0, 5);
    return { count: thisYear.length, volume, recent, year };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myVentas, ventaProperties]);

  const advisorName = (id) => advisors.find((a) => a.id === id)?.name || "—";
  const clientName = (id) => (id ? clients.find((c) => c.id === id)?.name : null) || t("agenda.noClient");

  return (
    <div>
      <div className="admin-header">
        <h1>{t("admin.dashboard")}</h1>
        <details className="column-picker">
          <summary className="btn btn-outline">{t("admin.customize")}</summary>
          <div className="column-picker__panel card">
            {layout.order.map((key, i) => (
              <div key={key} className="column-picker__option">
                <label className="column-picker__option">
                  <input type="checkbox" checked={!layout.hidden.includes(key)} onChange={() => changeLayout(toggleBlock(layout, key))} />
                  {t(`admin.blocks.${key}`)}
                </label>
                <button type="button" className="btn btn-outline btn-sm" disabled={i === 0} aria-label={t("admin.moveUp", { name: t(`admin.blocks.${key}`) })} onClick={() => changeLayout(moveBlock(layout, key, -1))}>
                  ↑
                </button>
              </div>
            ))}
          </div>
        </details>
      </div>

      {hasSection("roles") && isBackupStale() && (
        <div className="card" style={{ padding: "1rem 1.25rem", marginBottom: "1.25rem" }}>
          <strong>{t("backup.reminderTitle")}</strong>{" "}
          <span className="form-hint">{t("backup.reminderText", { days: 7 })}</span>{" "}
          <Link to="/admin/respaldo" className="btn btn-outline btn-sm">{t("backup.reminderLink")}</Link>
        </div>
      )}

      {hasSection("sitio") && <UmaExpiredNotice />}
      <div className="admin-dashboard-blocks">
      {block("pending", <PendingToday />)}

      {failed && <LoadFailed onRetry={() => { setStatus({}); setAttempt((n) => n + 1); }} />}

      {block("stats", <div className="admin-stats">
        {hasSection("propiedades") && (
          <Link to="/admin/propiedades?estatus=disponible&activa=si" className="card admin-stat-card">
            <span className="admin-stat-card__value">{count("properties", availableCount)}</span>
            <span className="admin-stat-card__label">{t("admin.availableProperties")}</span>
            <span className="admin-stat-card__note">{t("admin.totalPropertiesNote", { count: properties.length })}</span>
            <MonthTrend items={properties} pending={!propertiesLoaded} />
          </Link>
        )}
        {hasSection("asesores") && (
          <Link to="/admin/asesores" className="card admin-stat-card">
            <span className="admin-stat-card__value">{count("advisors", advisors.filter((a) => a.active !== false).length)}</span>
            <span className="admin-stat-card__label">{t("admin.activeAdvisors")}</span>
          </Link>
        )}
        {hasSection("clientes") && (
          <Link to="/admin/clientes" className="card admin-stat-card">
            <span className="admin-stat-card__value">{count("clients", clients.length)}</span>
            <span className="admin-stat-card__label">{t("clients.title")}</span>
            {pendingContacts > 0 && <span className="admin-stat-card__note" data-testid="pending-contacts">{t("contacts.dashboardNote", { count: pendingContacts })}</span>}
            <MonthTrend items={clients} />
          </Link>
        )}
        {hasSection("remodelaciones") && (
          <Link to="/admin/remodelaciones" className="card admin-stat-card">
            <span className="admin-stat-card__value">{count("remodel", remodelProjects.length)}</span>
            <span className="admin-stat-card__label">{t("admin.remodelProjects")}</span>
            <MonthTrend items={remodelProjects} />
          </Link>
        )}
        {hasSection("mensajes") && (
          <Link to="/admin/mensajes" className="card admin-stat-card">
            <span className="admin-stat-card__value">{count("messages", newMessagesCount)}</span>
            <span className="admin-stat-card__label">{t("admin.newMessages")}</span>
          </Link>
        )}
        {/* 566: una tarjeta por tipo de propiedad; mientras no llegan, unas en silueta en su lugar (antes aparecía otro renglón de
            tarjetas de golpe y empujaba todo lo de abajo). */}
        {hasSection("propiedades") &&
          !propertiesLoaded &&
          [0, 1, 2, 3].map((i) => (
            <span key={i} className="card admin-stat-card admin-stat-card--loading" aria-hidden="true">
              <span className="skeleton admin-stat-card__skeleton-value" />
              <span className="skeleton skeleton--line" />
            </span>
          ))}
        {hasSection("propiedades") &&
          byType.map(({ type, count: total }) => (
            <Link to={type === "nave_industrial" ? propertyListPath(type) : `/admin/propiedades?tipo=${encodeURIComponent(type)}`} className="card admin-stat-card" key={type}>
              <span className="admin-stat-card__value">{status.properties === "ok" ? total : "—"}</span>
              <span className="admin-stat-card__label">{propertyTypeLabel(t, type)}</span>
            </Link>
          ))}
      </div>)}

      {block("charts", <DashboardCharts />)}

      {block("panels", (hasSection("agenda") || hasSection("propiedades") || analytics.data || advisorId != null) && (
        <div className="admin-dashboard-panels">
          {advisorId != null && (
            <div className="card admin-dashboard-panel">
              <div className="admin-dashboard-panel__header">
                <h2>{t("admin.myVentasTitle")}</h2>
                <Link to="/admin/mis-ventas" className="btn btn-outline btn-sm">
                  {t("admin.myVentasMore")}
                </Link>
              </div>
              <div className="admin-dashboard-panel__analytics-totals">
                <div>
                  <span className="admin-stat-card__value">{myVentasStats.count}</span>
                  <span className="admin-stat-card__label">{t("admin.myVentasCount", { year: myVentasStats.year })}</span>
                </div>
                <div>
                  <span className="admin-stat-card__value">{formatMXN(myVentasStats.volume)}</span>
                  <span className="admin-stat-card__label">{t("admin.myVentasVolume")}</span>
                </div>
              </div>
              {myVentasStats.recent.length === 0 ? (
                <p className="form-hint">{t("admin.myVentasEmpty")}</p>
              ) : (
                <div className="admin-dashboard-panel__list">
                  {myVentasStats.recent.map((v) => {
                    const property = ventaProperty(v.property_id);
                    return (
                      <Link key={v.id} to="/admin/mis-ventas" className="admin-dashboard-panel__row">
                        <span>{property?.title || "—"}</span>
                        <span className="admin-dashboard-panel__row-meta">{property ? formatMXN(v.final_price ?? property.price) : "—"}</span>
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {advisorId != null && hasSection("prospectos") && (
            <div className="card admin-dashboard-panel">
              <div className="admin-dashboard-panel__header">
                <h2>{t("admin.myPipelineTitle")}</h2>
                <Link to="/admin/prospectos" className="btn btn-outline btn-sm">
                  {t("admin.viewAll")}
                </Link>
              </div>
              {myPipelineTotal === 0 ? (
                <p className="form-hint">{t("admin.myPipelineEmpty")}</p>
              ) : (
                <div className="admin-dashboard-panel__list">
                  {myPipelineByStage.map(({ stage, count }) => (
                    <div key={stage} className="admin-dashboard-panel__row">
                      <span>{t(`prospects.stages.${stage}`)}</span>
                      <span className="admin-dashboard-panel__row-meta">{count}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {analytics.data && (
            <div className="card admin-dashboard-panel">
              <div className="admin-dashboard-panel__header">
                <h2>{t("admin.analyticsTitle")}</h2>
              </div>
              {analytics.data.configured === false ? (
                <p className="form-hint">{t("admin.analyticsNotConfigured")}</p>
              ) : (
                <>
                  <div className="admin-dashboard-panel__analytics-totals">
                    <div>
                      <span className="admin-stat-card__value">{analytics.data.activeUsers}</span>
                      <span className="admin-stat-card__label">{t("admin.analyticsUsers")}</span>
                      <AnalyticsChange now={analytics.data.activeUsers} before={analytics.data.previousActiveUsers} />
                    </div>
                    <div>
                      <span className="admin-stat-card__value">{analytics.data.pageViews}</span>
                      <span className="admin-stat-card__label">{t("admin.analyticsPageViews")}</span>
                      <AnalyticsChange now={analytics.data.pageViews} before={analytics.data.previousPageViews} />
                    </div>
                  </div>
                  {analytics.data.topPages?.length > 0 && (
                    <div className="admin-dashboard-panel__list">
                      {analytics.data.topPages.map((page) => (
                        <div key={page.title} className="admin-dashboard-panel__row">
                          <span>{page.title}</span>
                          <span className="admin-dashboard-panel__row-meta">{page.views}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {hasSection("agenda") && (
            <div className="card admin-dashboard-panel">
              <div className="admin-dashboard-panel__header">
                <h2>{t("admin.todayAppointments")}</h2>
                <Link to="/admin/agenda" className="btn btn-outline btn-sm">
                  {t("admin.viewAll")}
                </Link>
              </div>
              {status.citas !== "ok" ? (
                <p className="form-hint">—</p>
              ) : todayCitas.length === 0 ? (
                <p className="form-hint">{t("admin.noAppointmentsToday")}</p>
              ) : (
                <div className="admin-dashboard-panel__list">
                  {todayCitas.map((cita) => (
                    <Link key={cita.id} to={`/admin/agenda/${cita.id}`} className="admin-dashboard-panel__row">
                      <span>
                        {cita.titulo}
                        <span className="admin-dashboard-panel__row-meta">
                          {" · "}
                          {clientName(cita.client_id)}
                          {seesAllAgendas ? ` · ${advisorName(cita.advisor_id)}` : ""}
                        </span>
                      </span>
                      <span className="admin-dashboard-panel__row-meta">{cita.hora ? cita.hora.slice(0, 5) : "—"}</span>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          )}

          {hasSection("propiedades") && (
            <div className="card admin-dashboard-panel">
              <div className="admin-dashboard-panel__header">
                <h2>{t("admin.recentProperties")}</h2>
                <Link to="/admin/propiedades" className="btn btn-outline btn-sm">
                  {t("admin.viewAll")}
                </Link>
              </div>
              {status.properties !== "ok" ? (
                <p className="form-hint">—</p>
              ) : recentProperties.length === 0 ? (
                <p className="form-hint">{t("properties.noResults")}</p>
              ) : (
                <div className="admin-dashboard-panel__list">
                  {recentProperties.map((property) => (
                    <Link key={property.id} to={`${propertyListPath(property.type)}/${property.id}`} className="admin-dashboard-panel__row">
                      <span>
                        {property.title}
                        <span className="admin-dashboard-panel__row-meta">
                          {" · "}
                          {property.zone}
                        </span>
                      </span>
                      <span className="admin-dashboard-panel__row-meta">{formatMXN(property.price)}</span>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      ))}
      </div>
    </div>
  );
}

// 926: cuánto subieron o bajaron las visitas contra los 30 días anteriores.
function AnalyticsChange({ now, before }) {
  const { t } = useTranslation();
  if (!before) return null;
  const pct = Math.round(((now - before) / before) * 100);
  return <span className="admin-stat-card__trend">{t("admin.analyticsChange", { change: `${pct > 0 ? "+" : ""}${pct} %` })}</span>;
}

// 331: «+N este mes» (y cuántos fueron el mes pasado) bajo una cifra del inicio; no sale si no hay fechas o no hubo altas.
function MonthTrend({ items, pending = false }) {
  const { t } = useTranslation();
  const { thisMonth, lastMonth, dated } = monthTrend(items);
  // 566: mientras cargan, el renglón ya ocupa su lugar (vacío) para que la tarjeta no crezca al llegar los datos.
  if (pending) return <span className="admin-stat-card__trend" aria-hidden="true">&nbsp;</span>;
  if (dated === 0 || (thisMonth === 0 && lastMonth === 0)) return null;
  return (
    <span className="admin-stat-card__trend">
      {t("admin.trendThisMonth", { count: thisMonth })} · {t("admin.trendLastMonth", { count: lastMonth })}
    </span>
  );
}
