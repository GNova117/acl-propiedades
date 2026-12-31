import { dateLocale } from "../../lib/dateLocale";
import { useMemo, useState } from "react";
import { expedienteStatus } from "../../lib/clientExpedienteStatus";
import { Link, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useAuth } from "../../context/useAuth.js";
import ProspectsAsContacts from "../../components/ProspectsAsContacts";
import { db } from "../../lib/dataStore";
import { exportToCsv } from "../../lib/csvExport";
import ClientPdfModal from "../../components/ClientPdfModal";
import ClientIntakePanel from "../../components/ClientIntakePanel";
import BulkActionsBar from "../../components/BulkActionsBar";
import AdminFilters from "../../components/AdminFilters";
import RowMore from "../../components/RowMore";
import { FINANCIAMIENTO_TYPES } from "../../lib/format";
import { telHref, whatsappLink } from "../../lib/prospectActions";
import { queries } from "../../lib/queries";
import { useQuery } from "../../lib/useQuery";
import { useMediaQuery } from "../../lib/useMediaQuery";
import { stripAccents } from "../../lib/propertySearch";
import "./admin.css";
import OfficeRenewals from "../../components/OfficeRenewals";
import LoadingState from "../../components/LoadingState";
import SortableTh from "../../components/SortableTh";
import ColumnPicker from "../../components/ColumnPicker";
import { loadHiddenColumns, nextSort, saveHiddenColumns, sortRows, toggleColumn } from "../../lib/tableTools";
import { confirmDialog, notify } from "../../lib/toast";
import { tagCounts } from "../../lib/clientFollowup";
import { tryAction } from "../../lib/loadError";
import TrashPanel from "../../components/TrashPanel";

function clientTypeLabel(t, type) {
  return t(`clients.${type === "comprador" ? "buyer" : type === "vendedor" ? "seller" : "both"}`);
}

function financiamientoLabel(t, value) {
  return value ? t(`clients.financiamientoOptions.${value}`) : "—";
}

const NONE = [];

const HIDEABLE = ["type", "financiamiento", "phone", "email", "created_at", "advisor", "last_contact"];
const SORT_BY = { name: (c) => c.name, type: (c) => c.type, financiamiento: (c) => c.financiamiento, phone: (c) => c.phone, email: (c) => c.email, created_at: (c) => c.created_at, advisor: (c) => c.advisorName, last_contact: (c) => c.lastContact };

export default function AdminClients() {
  const { t } = useTranslation();
  const { hasSection } = useAuth();
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState(null);
  const [hiddenCols, setHiddenCols] = useState(() => loadHiddenColumns("clientes", HIDEABLE));
  const col = (key) => ({ "data-col": key, hidden: hiddenCols.has(key) || undefined });
  const changeColumns = (next) => {
    setHiddenCols(next);
    saveHiddenColumns("clientes", next);
  };
  const [typeFilter, setTypeFilter] = useState("");
  const [financiamientoFilter, setFinanciamientoFilter] = useState("");
  const [tagFilter, setTagFilter] = useState(""); // 435
  const [monthFilter, setMonthFilter] = useState("");
  const [yearFilter, setYearFilter] = useState("");
  const [showPdfModal, setShowPdfModal] = useState(false);
  const narrow = useMediaQuery("(max-width: 640px)");
  // La campana de notificaciones manda aquí con ?registros=1 para abrir el panel de enlaces de registro.
  const [searchParams] = useSearchParams();
  const [showIntake, setShowIntake] = useState(searchParams.get("registros") === "1");
  const [selected, setSelected] = useState(() => new Set());
  const [bulkBusy, setBulkBusy] = useState(false);
  const [trashTick, setTrashTick] = useState(0);

  // La lista sale del caché (ver dataCache.js): si ya se pidió en otra pantalla, se pinta al instante
  // y se actualiza al llegar lo nuevo. Cada filtro de tipo tiene su propia entrada.
  const clientsQ = useQuery(queries.clients(typeFilter));
  const clientRows = clientsQ.data ?? NONE;
  // 1005: el asesor y el último contacto salen del prospecto ligado al cliente.
  const prospects = useQuery(queries.prospects).data ?? NONE;
  const advisors = useQuery(queries.advisors).data ?? NONE;
  const clients = useMemo(
    () =>
      clientRows.map((c) => {
        const mine = prospects.filter((p) => p.client_id === c.id);
        const advisorId = mine.find((p) => p.advisor_id)?.advisor_id;
        const lastContact = mine.map((p) => p.last_contact_at).filter(Boolean).sort().pop() || "";
        return { ...c, advisorName: advisors.find((a) => a.id === advisorId)?.name || "", lastContact };
      }),
    [clientRows, prospects, advisors]
  );
  const loading = clientsQ.loading;
  const load = () => clientsQ.reload().catch(() => {});

  const months = t("dateFilter.months", { returnObjects: true });

  const years = useMemo(() => {
    const set = new Set(clients.filter((c) => c.created_at).map((c) => new Date(c.created_at).getFullYear()));
    return Array.from(set).sort((a, b) => b - a);
  }, [clients]);

  const filteredClients = useMemo(() => {
    const term = stripAccents(search.trim());
    // 1003: «871 123» encuentra «8711234567»: los teléfonos se comparan solo por sus dígitos.
    const digits = /^[\d\s()+-]+$/.test(term) ? term.replace(/\D/g, "") : "";
    const matching = clients.filter((c) => {
      if (term && ![c.name, c.phone, c.email, ...(c.tags || [])].some((v) => stripAccents(v).includes(term)) && !(digits && String(c.phone || "").replace(/\D/g, "").includes(digits))) return false;
      if (tagFilter && !(c.tags || []).includes(tagFilter)) return false;
      if (financiamientoFilter && c.financiamiento !== financiamientoFilter) return false;
      if (!c.created_at && (monthFilter || yearFilter)) return false;
      if (monthFilter || yearFilter) {
        const d = new Date(c.created_at);
        if (monthFilter && d.getMonth() + 1 !== Number(monthFilter)) return false;
        if (yearFilter && d.getFullYear() !== Number(yearFilter)) return false;
      }
      return true;
    });
    return sortRows(matching, sort, SORT_BY);
  }, [clients, search, tagFilter, financiamientoFilter, monthFilter, yearFilter, sort]);
  const tags = useMemo(() => tagCounts(clients), [clients]);

  const handleDelete = async (id) => {
    const name = clients.find((c) => c.id === id)?.name || "";
    if (!await confirmDialog(t("trash.clientConfirm", { name }))) return;
    if (!(await tryAction(() => db.trashClient(id)))) return;
    setTrashTick((n) => n + 1);
    load();
  };

  const toggleOne = (id) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const allVisibleSelected = filteredClients.length > 0 && filteredClients.every((c) => selected.has(c.id));

  const toggleAll = () => {
    setSelected((prev) => {
      const next = new Set(prev);
      filteredClients.forEach((c) => (allVisibleSelected ? next.delete(c.id) : next.add(c.id)));
      return next;
    });
  };

  // Una por una, no en paralelo — ver la misma nota en AdminProperties.jsx:
  // el backend de modo demo no es seguro para escrituras concurrentes.
  const handleBulkDelete = async () => {
    const ids = Array.from(selected);
    if (ids.length === 0) return;
    if (!await confirmDialog(t("trash.clientsConfirm", { count: ids.length }))) return;
    setBulkBusy(true);
    let failed = false;
    try {
      for (const id of ids) {
        try {
          await db.trashClient(id);
        } catch {
          failed = true;
        }
      }
      if (failed) notify(t("bulkActions.someFailed"));
      setSelected(new Set());
      setTrashTick((n) => n + 1);
      load();
    } finally {
      setBulkBusy(false);
    }
  };

  const handleExport = (ext = "csv") => {
    // 1008: la descarga de datos personales queda anotada en Actividad.
    Promise.resolve(db.logDataExport("clients", filteredClients.length)).catch(() => {});
    exportToCsv(`clientes.${ext}`, filteredClients, [
      { label: t("clients.name"), key: "name" },
      { label: t("clients.type"), value: (c) => clientTypeLabel(t, c.type) },
      { label: t("clients.financiamiento"), value: (c) => financiamientoLabel(t, c.financiamiento) },
      { label: t("clients.phone"), key: "phone" },
      { label: t("clients.email"), key: "email" },
      { label: t("clients.notes"), key: "notes" },
      { label: t("messages.date"), value: (c) => (c.created_at ? new Date(c.created_at).toLocaleDateString(dateLocale()) : "") },
    ]);
  };

  const activeFilters = [typeFilter, financiamientoFilter, tagFilter, monthFilter, yearFilter].filter(Boolean).length;

  // En el teléfono columnas, exportar y el PDF quedan tras «⋯ Más», como en Propiedades: «Nuevo cliente» y «Enlace de
  // registro» (lo de todos los días) siguen a la vista y la lista empieza en la primera pantalla.
  const secondaryActions = (
    <>
      <ColumnPicker
        columns={HIDEABLE.map((key) => ({ key, label: t(`clients.${key}`) }))}
        hidden={hiddenCols}
        onToggle={(key) => changeColumns(toggleColumn(hiddenCols, key, HIDEABLE))}
        onReset={() => changeColumns(new Set())}
      />
      <button type="button" className="btn btn-outline" onClick={() => handleExport("csv")} disabled={filteredClients.length === 0} title={filteredClients.length === 0 ? t("clients.nothingToExport") : undefined}>
        {t("common.exportCsv")}
      </button>
      <button type="button" className="btn btn-outline" onClick={() => handleExport("xlsx")} disabled={filteredClients.length === 0} title={filteredClients.length === 0 ? t("clients.nothingToExport") : undefined}>
        {t("common.exportXlsx")}
      </button>
      <button type="button" className="btn btn-outline" onClick={() => setShowPdfModal(true)}>
        {t("clients.downloadPdf")}
      </button>
    </>
  );

  return (
    <div>
      <div className="admin-header">
        <h1>{t("clients.title")}</h1>
        <div className="admin-header__actions">
          <Link to="/admin/clientes/nuevo" className="btn btn-primary">
            {t("admin.newClient")}
          </Link>
          <button type="button" className="btn btn-outline" onClick={() => setShowIntake((v) => !v)} aria-expanded={showIntake}>
            {t("clientIntake.button")}
          </button>
          {narrow ? <RowMore label={`⋯ ${t("common.more")}`}>{secondaryActions}</RowMore> : secondaryActions}
        </div>
      </div>

      <OfficeRenewals />

      {showIntake && <ClientIntakePanel onClose={() => setShowIntake(false)} onClientCreated={load} />}

      {showPdfModal && <ClientPdfModal initialTypeFilter={typeFilter} onClose={() => setShowPdfModal(false)} />}

      <AdminFilters
        activeCount={activeFilters}
        search={
          <div className="form-field">
            <label htmlFor="client-search">{t("common.search")}</label>
            <input
              id="client-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t("clients.searchPlaceholder")}
            />
          </div>
        }
      >
        <div className="form-field">
          <label htmlFor="client-type-filter">{t("clients.type")}</label>
          <select id="client-type-filter" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
            <option value="">{t("clients.allTypesFilter")}</option>
            <option value="comprador">{t("clients.buyer")}</option>
            <option value="vendedor">{t("clients.seller")}</option>
            <option value="ambos">{t("clients.both")}</option>
          </select>
        </div>
        {tags.length > 0 && (
          <div className="form-field">
            <label htmlFor="client-tag-filter">{t("clients.tag")}</label>
            <select id="client-tag-filter" value={tagFilter} onChange={(e) => setTagFilter(e.target.value)}>
              <option value="">{t("clients.allTags")}</option>
              {tags.map(({ tag, count }) => (
                <option key={tag} value={tag}>{tag} ({count})</option>
              ))}
            </select>
          </div>
        )}
        <div className="form-field">
          <label htmlFor="client-financiamiento-filter">{t("clients.financiamiento")}</label>
          <select
            id="client-financiamiento-filter"
            value={financiamientoFilter}
            onChange={(e) => setFinanciamientoFilter(e.target.value)}
          >
            <option value="">{t("clients.allFinancing")}</option>
            {FINANCIAMIENTO_TYPES.map((value) => (
              <option key={value} value={value}>
                {t(`clients.financiamientoOptions.${value}`)}
              </option>
            ))}
          </select>
        </div>
        <div className="form-field">
          <label htmlFor="client-month-filter">{t("dateFilter.month")}</label>
          <select id="client-month-filter" value={monthFilter} onChange={(e) => setMonthFilter(e.target.value)}>
            <option value="">{t("dateFilter.allMonths")}</option>
            {months.map((name, i) => (
              <option key={i} value={i + 1}>{name}</option>
            ))}
          </select>
        </div>
        <div className="form-field">
          <label htmlFor="client-year-filter">{t("dateFilter.year")}</label>
          <select id="client-year-filter" value={yearFilter} onChange={(e) => setYearFilter(e.target.value)}>
            <option value="">{t("dateFilter.allYears")}</option>
            {years.map((y) => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>
        </div>
      </AdminFilters>

      <BulkActionsBar count={selected.size} onClear={() => setSelected(new Set())} busy={bulkBusy}>
        <button type="button" className="btn btn-danger btn-sm" onClick={handleBulkDelete} disabled={bulkBusy}>
          {t("bulkActions.deleteSelected")}
        </button>
      </BulkActionsBar>

      {/* En el teléfono cada fila es una tarjeta (ver admin-table--cards en admin.css). */}
      {hasSection("prospectos") && !loading && <ProspectsAsContacts clients={clients} search={search} onConverted={load} />}

      <div className="card admin-table-wrapper admin-table-wrapper--cards">
        <table className="admin-table admin-table--cards admin-table--clients">
          <thead>
            <tr>
              <th className="cell-select" data-label={t("bulkActions.selectAll")}>
                <input
                  type="checkbox"
                  checked={allVisibleSelected}
                  onChange={toggleAll}
                  aria-label={t("bulkActions.selectAll")}
                />
              </th>
              <SortableTh column="name" sort={sort} onSort={(c) => setSort((s) => nextSort(s, c))}>
                {t("clients.name")}
              </SortableTh>
              <SortableTh column="type" sort={sort} onSort={(c) => setSort((s) => nextSort(s, c))} colProps={col("type")}>
                {t("clients.type")}
              </SortableTh>
              <SortableTh column="financiamiento" sort={sort} onSort={(c) => setSort((s) => nextSort(s, c))} colProps={col("financiamiento")}>
                {t("clients.financiamiento")}
              </SortableTh>
              <SortableTh column="phone" sort={sort} onSort={(c) => setSort((s) => nextSort(s, c))} colProps={col("phone")}>
                {t("clients.phone")}
              </SortableTh>
              <SortableTh column="email" sort={sort} onSort={(c) => setSort((s) => nextSort(s, c))} colProps={col("email")}>
                {t("clients.email")}
              </SortableTh>
              <SortableTh column="created_at" sort={sort} onSort={(c) => setSort((s) => nextSort(s, c))} colProps={col("created_at")}>
                {t("clients.addedOn")}
              </SortableTh>
              <SortableTh column="advisor" sort={sort} onSort={(c) => setSort((s) => nextSort(s, c))} colProps={col("advisor")}>
                {t("clients.advisor")}
              </SortableTh>
              <SortableTh column="last_contact" sort={sort} onSort={(c) => setSort((s) => nextSort(s, c))} colProps={col("last_contact")}>
                {t("clients.last_contact")}
              </SortableTh>
              <th>{t("common.actions")}</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={10}><LoadingState variant="rows" /></td>
              </tr>
            ) : filteredClients.length === 0 ? (
              <tr>
                <td colSpan={10}>{clients.length === 0 ? t("clients.emptyInvite") : t("clients.noResults")}</td>
              </tr>
            ) : (
              filteredClients.map((client) => {
                const call = telHref(client.phone);
                const wa = whatsappLink(client.phone);
                return (
                  <tr key={client.id} className="admin-row">
                    <td className="cell-select">
                      <input
                        type="checkbox"
                        checked={selected.has(client.id)}
                        onChange={() => toggleOne(client.id)}
                        aria-label={t("bulkActions.selectRow")}
                      />
                    </td>
                    <td className="cell-name">
                      <Link to={`/admin/clientes/${client.id}`} className="cell-name__text cell-title__link">{client.name}</Link>
                      {(client.tags || []).length > 0 && (
                        <span className="client-tags" data-testid="client-tags">
                          {client.tags.map((tag) => (
                            <button key={tag} type="button" className="client-tag" onClick={() => setTagFilter(tag)} title={t("clients.filterByTag", { tag })}>
                              {tag}
                            </button>
                          ))}
                        </span>
                      )}
                      {(() => {
                        const status = expedienteStatus(client);
                        const missing = status.missing.map((m) => m.label).join(", ");
                        return (
                          <div className={`property-completeness property-completeness--${status.level}`} title={missing ? t("clients.expediente.missing", { items: missing }) : t("clients.expediente.complete")}>
                            <span className="property-completeness__bar" aria-hidden="true">
                              <span style={{ width: `${status.total ? Math.round((status.filled / status.total) * 100) : 0}%` }} />
                            </span>
                            <span>{status.level === "ok" ? t("clients.expediente.complete") : `${t("clients.expediente.incomplete")} · ${t("clients.expediente.pending", { count: status.missing.length })}`}</span>
                          </div>
                        );
                      })()}
                    </td>
                    <td className="cell-type" {...col("type")}>{clientTypeLabel(t, client.type)}</td>
                    <td className={`cell-fin${client.financiamiento ? "" : " cell-empty"}`} data-label={t("clients.financiamiento")} {...col("financiamiento")}>
                      {financiamientoLabel(t, client.financiamiento)}
                    </td>
                    <td className="cell-phone" {...col("phone")}>{call ? <a href={call}>{client.phone}</a> : client.phone}</td>
                    <td className={`cell-email${client.email ? "" : " cell-empty"}`} {...col("email")}>
                      {client.email ? <a href={`mailto:${client.email}`}>{client.email}</a> : null}
                    </td>
                    <td {...col("created_at")}>{client.created_at ? new Date(client.created_at).toLocaleDateString(dateLocale(), { day: "numeric", month: "short", year: "numeric" }) : "—"}</td>
                    <td {...col("advisor")}>{client.advisorName || "—"}</td>
                    <td {...col("last_contact")}>{client.lastContact ? new Date(client.lastContact).toLocaleDateString(dateLocale(), { day: "numeric", month: "short" }) : "—"}</td>
                    <td className="admin-table__actions cell-actions">
                      {call && (
                        <a href={call} className="btn btn-outline btn-sm show-on-phone">
                          {t("myDay.call")}
                        </a>
                      )}
                      {wa && (
                        <a href={wa} target="_blank" rel="noopener noreferrer" className="btn btn-outline btn-sm">
                          WhatsApp
                        </a>
                      )}
                      <Link to={`/admin/clientes/${client.id}`} className="btn btn-outline btn-sm">
                        {t("common.edit")}
                      </Link>
                      <RowMore>
                        <Link to={`/admin/clientes/${client.id}/historial`} className="btn btn-outline btn-sm">
                          {t("clientHistory.button")}
                        </Link>
                        <Link to={`/admin/clientes/${client.id}/perfilamiento`} className="btn btn-outline btn-sm">
                          {t("profiling.title")}
                        </Link>
                        <Link to={`/admin/clientes/${client.id}/documentos`} className="btn btn-outline btn-sm">
                          {t("clients.viewDocuments")}
                        </Link>
                        <button type="button" className="btn btn-danger btn-sm" onClick={() => handleDelete(client.id)}>
                          {t("common.delete")}
                        </button>
                      </RowMore>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <TrashPanel
        load={() => db.getClients({ trashed: true })}
        describe={(c) => ({ name: c.name, detail: c.phone || c.email })}
        onRestore={(id) => db.restoreClient(id)}
        onDelete={(id) => db.deleteClient(id)}
        onChanged={load}
        reload={trashTick}
      />
    </div>
  );
}
