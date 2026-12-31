import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { db } from "../../lib/dataStore";
import { exportToCsv } from "../../lib/csvExport";
import { stripAccents } from "../../lib/propertySearch";
import "./admin.css";
import "./AdminSecretaria.css";
import LoadingState from "../../components/LoadingState";
import { confirmDialog, notify } from "../../lib/toast";
import SignatureModal from "../../components/SignatureModal";
import { queries } from "../../lib/queries";
import { useQuery } from "../../lib/useQuery";

// Bitácoras de Secretaría: (1) control de llaves y (2) entradas/salidas de
// documentos. Es un registro interno: solo se agregan filas y, en llaves, se
// registra la devolución. Los textos fijos están en es/en (auditoría 179);
// lo que se captura en la bitácora queda tal cual lo escribió quien lo registra.

const pad = (n) => String(n).padStart(2, "0");
const todayStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
const nowTimeStr = () => {
  const d = new Date();
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const toIso = (date, time) => new Date(`${date}T${time || "00:00"}`).toISOString();
const fmtDate = (iso, locale) => (iso ? new Date(iso).toLocaleDateString(locale, { day: "2-digit", month: "2-digit", year: "2-digit" }) : "—");
const fmtTime = (iso, locale) => (iso ? new Date(iso).toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit", hour12: false }) : "—");
const sameDay = (iso, ymd) => Boolean(iso) && new Date(iso).toDateString() === new Date(`${ymd}T00:00`).toDateString();

const emptyKey = () => ({ date: todayStr(), time: nowTimeStr(), address: "", key_label: "", receiver_name: "", receiver_phone: "", signed_delivery: false, notes: "", property_id: "", due: "", signature: "" });
const emptyDoc = () => ({ date: todayStr(), time: nowTimeStr(), doc_type: "", property_client: "", movement: "entrada", person_name: "", person_id: "", signed: false, secretary_name: "", signature: "" });
const isOverdue = (row) => !row.returned_at && row.due_at && new Date(row.due_at) < new Date();
const localParts = (iso) => {
  const d = new Date(iso);
  return { date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, time: `${pad(d.getHours())}:${pad(d.getMinutes())}` };
};
const NONE = [];

export default function AdminSecretaria() {
  const { t, i18n } = useTranslation();
  const locale = i18n.language?.startsWith("en") ? "en-US" : "es-MX";
  const yes = t("secretaria.yes");
  const no = t("secretaria.no");
  const [tab, setTab] = useState("keys");
  const [keys, setKeys] = useState([]);
  const [docs, setDocs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [keyForm, setKeyForm] = useState(emptyKey);
  const [docForm, setDocForm] = useState(emptyDoc);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const [onlyPending, setOnlyPending] = useState(false);
  // 1072: fila que se está corrigiendo (queda el rastro). 1108: a quién se le pide la firma.
  const [editingKey, setEditingKey] = useState(null);
  const [editingDoc, setEditingDoc] = useState(null);
  const [signing, setSigning] = useState("");
  const properties = useQuery(queries.properties).data ?? NONE;

  const load = () => {
    setLoading(true);
    Promise.all([db.getSecretariaLog("keys"), db.getSecretariaLog("docs")])
      .then(([k, d]) => {
        setKeys(k);
        setDocs(d);
        setError("");
      })
      .catch((err) => setError(err.message || "—"))
      .finally(() => setLoading(false));
  };
  useEffect(load, []);

  const pending = useMemo(() => keys.filter((k) => !k.returned_at), [keys]);
  const matches = (row, fields) => {
    const q = stripAccents(search.trim());
    return !q || fields.some((f) => stripAccents(row[f]).includes(q));
  };
  const visibleKeys = keys.filter((k) => (!onlyPending || !k.returned_at) && matches(k, ["address", "key_label", "receiver_name", "receiver_phone"]));
  const visibleDocs = docs.filter((d) => matches(d, ["doc_type", "property_client", "person_name", "person_id", "secretary_name"]));

  const run = async (fn) => {
    setSaving(true);
    try {
      await fn();
      load();
    } catch (err) {
      notify(err.message || t("secretaria.saveError"));
    } finally {
      setSaving(false);
    }
  };

  const submitKey = (e) => {
    e.preventDefault();
    const f = keyForm;
    run(async () => {
      const values = {
        logged_at: toIso(f.date, f.time),
        // 968: la casa de la llave (migración 0173). Sin casa elegida no se manda.
        ...(f.property_id ? { property_id: f.property_id } : {}),
        address: f.address.trim(),
        key_label: f.key_label.trim(),
        receiver_name: f.receiver_name.trim(),
        receiver_phone: f.receiver_phone.trim() || null,
        signed_delivery: f.signed_delivery,
        notes: f.notes.trim() || null,
        property_id: f.property_id || null,
        due_at: f.due ? new Date(f.due).toISOString() : null,
        signature: f.signature || null,
      };
      if (editingKey) await db.updateSecretariaLog("keys", editingKey, values);
      else await db.addSecretariaLog("keys", { ...values, returned_at: null, signed_reception: false });
      setEditingKey(null);
      setKeyForm(emptyKey());
    });
  };

  const submitDoc = (e) => {
    e.preventDefault();
    const f = docForm;
    run(async () => {
      const values = {
        logged_at: toIso(f.date, f.time),
        doc_type: f.doc_type.trim(),
        property_client: f.property_client.trim(),
        movement: f.movement,
        person_name: f.person_name.trim(),
        person_id: f.person_id.trim() || null,
        signed: f.signed,
        secretary_name: f.secretary_name.trim() || null,
        signature: f.signature || null,
      };
      if (editingDoc) await db.updateSecretariaLog("docs", editingDoc, values);
      else await db.addSecretariaLog("docs", values);
      setEditingDoc(null);
      setDocForm({ ...emptyDoc(), secretary_name: f.secretary_name });
    });
  };

  const startEditKey = (r) => {
    setEditingKey(r.id);
    const due = r.due_at ? localParts(r.due_at) : null;
    setKeyForm({ ...emptyKey(), ...localParts(r.logged_at), address: r.address || "", key_label: r.key_label || "", receiver_name: r.receiver_name || "", receiver_phone: r.receiver_phone || "", signed_delivery: Boolean(r.signed_delivery), notes: r.notes || "", property_id: r.property_id || "", due: due ? `${due.date}T${due.time}` : "", signature: r.signature || "" });
    window.scrollTo({ top: 0 });
  };
  const startEditDoc = (r) => {
    setEditingDoc(r.id);
    setDocForm({ ...emptyDoc(), ...localParts(r.logged_at), doc_type: r.doc_type || "", property_client: r.property_client || "", movement: r.movement, person_name: r.person_name || "", person_id: r.person_id || "", signed: Boolean(r.signed), secretary_name: r.secretary_name || "", signature: r.signature || "" });
    window.scrollTo({ top: 0 });
  };
  const chooseProperty = (e) => {
    const property = properties.find((p) => p.id === e.target.value);
    setKeyForm((prev) => ({ ...prev, property_id: e.target.value, address: prev.address || property?.address || property?.title || "" }));
  };
  const accept = ({ image }) => {
    if (signing === "keys") setKeyForm((prev) => ({ ...prev, signature: image, signed_delivery: true }));
    else setDocForm((prev) => ({ ...prev, signature: image, signed: true }));
    setSigning("");
  };
  const editedMark = (r) =>
    r.edits?.length ? (
      <span className="form-hint" title={r.edits.map((e) => `${fmtDate(e.at, locale)} ${fmtTime(e.at, locale)} ${e.by || ""}: ${Object.entries(e.before || {}).map(([k, v]) => `${k}=${v ?? "—"}`).join(", ")}`).join("\n")}>
        {t("secretaria.edited", { count: r.edits.length })}
      </span>
    ) : null;
  const signatureField = (kind, value) => (
    <div className="form-field">
      <button type="button" className="btn btn-outline btn-sm" onClick={() => setSigning(kind)}>{value ? t("secretaria.signAgain") : t("secretaria.signHere")}</button>
      {value && <img className="sec-signature" src={value} alt={t("secretaria.col.signature")} />}
    </div>
  );

  const registerReturn = async (row) => {
    const signed = await confirmDialog(t("secretaria.returnConfirm", { key: row.key_label }), { confirmLabel: t("secretaria.signedYes"), cancelLabel: t("secretaria.signedNo"), dismissible: true });
    if (signed === null) return; // cerrar la pregunta no registra la devolución
    run(() => db.updateSecretariaLog("keys", row.id, { returned_at: new Date().toISOString(), signed_reception: signed }));
  };

  const remove = async (kind, id) => {
    if (!await confirmDialog(t("secretaria.deleteConfirm"))) return;
    run(() => db.deleteSecretariaLog(kind, id));
  };

  const closingToday = useMemo(() => {
    const today = todayStr();
    return { out: keys.filter((k) => sameDay(k.logged_at, today)).length, back: keys.filter((k) => sameDay(k.returned_at, today)).length };
  }, [keys]);

  const exportKeys = () =>
    exportToCsv(t("secretaria.keysCsvFile"), visibleKeys, [
      { label: t("secretaria.col.date"), value: (r) => fmtDate(r.logged_at, locale) },
      { label: t("secretaria.col.time"), value: (r) => fmtTime(r.logged_at, locale) },
      { label: t("secretaria.field.address"), key: "address" },
      { label: t("secretaria.field.keyLabel"), key: "key_label" },
      { label: t("secretaria.field.receiverName"), key: "receiver_name" },
      { label: t("secretaria.field.receiverPhone"), key: "receiver_phone" },
      { label: t("secretaria.col.signedDelivery"), value: (r) => (r.signed_delivery ? yes : no) },
      { label: t("secretaria.col.returnTime"), value: (r) => fmtTime(r.returned_at, locale) },
      { label: t("secretaria.col.signedReception"), value: (r) => (r.returned_at ? (r.signed_reception ? yes : no) : "") },
      { label: t("secretaria.field.notes"), key: "notes" },
    ]);

  const exportDocs = () =>
    exportToCsv(t("secretaria.docsCsvFile"), visibleDocs, [
      { label: t("secretaria.col.date"), value: (r) => fmtDate(r.logged_at, locale) },
      { label: t("secretaria.col.time"), value: (r) => fmtTime(r.logged_at, locale) },
      { label: t("secretaria.field.docType"), key: "doc_type" },
      { label: t("secretaria.field.propertyClient"), key: "property_client" },
      { label: t("secretaria.field.movement"), value: (r) => t(`secretaria.movement.${r.movement === "entrada" ? "in" : "out"}`) },
      { label: t("secretaria.field.personName"), key: "person_name" },
      { label: t("secretaria.field.personId"), key: "person_id" },
      { label: t("secretaria.col.docSigned"), value: (r) => (r.signed ? yes : no) },
      { label: t("secretaria.field.secretaryName"), key: "secretary_name" },
    ]);

  const setK = (k) => (e) => setKeyForm({ ...keyForm, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value });
  const setD = (k) => (e) => setDocForm({ ...docForm, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value });

  return (
    <div>
      <div className="admin-header">
        <h1>{t("secretaria.title")}</h1>
      </div>

      {error && <p className="form-error" role="alert">{t("secretaria.loadError", { error })}</p>}

      <div className="sec-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={tab === "keys"} className={tab === "keys" ? "is-active" : ""} onClick={() => setTab("keys")}>
          {t("secretaria.tabKeys")} {pending.length > 0 && <span className="sec-badge">{pending.length}</span>}
        </button>
        <button type="button" role="tab" aria-selected={tab === "docs"} className={tab === "docs" ? "is-active" : ""} onClick={() => setTab("docs")}>
          {t("secretaria.tabDocs")}
        </button>
      </div>

      <div className="card sec-tips">
        <strong>{t("secretaria.tipsTitle")}</strong>
        <ul>
          <li><b>{t("secretaria.tip1Title")}</b> {t("secretaria.tip1")}</li>
          <li><b>{t("secretaria.tip2Title")}</b> {t("secretaria.tip2")}</li>
          <li><b>{t("secretaria.tip3Title")}</b> {t("secretaria.tip3")}</li>
        </ul>
      </div>

      <div className="form-field sec-search">
        <label htmlFor="sec-search">{t("secretaria.search")}</label>
        <input id="sec-search" type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t("secretaria.searchPlaceholder")} />
      </div>

      {tab === "keys" ? (
        <>
          <div className={`card sec-closing ${pending.length ? "sec-closing--warn" : "sec-closing--ok"}`}>
            <strong>{t("secretaria.closingTitle")}</strong>{" "}
            {pending.length === 0
              ? t("secretaria.allKeysIn")
              : t("secretaria.keysOut", { count: pending.length, list: pending.map((k) => `${k.key_label} (${k.receiver_name})`).join(", ") })}
            <span className="sec-closing__today">{t("secretaria.today", { out: closingToday.out, back: closingToday.back })}</span>
          </div>

          <form className="card sec-form" onSubmit={submitKey}>
            <h2>{editingKey ? t("secretaria.editing") : t("secretaria.keyFormTitle")}</h2>
            <div className="sec-grid">
              <div className="form-field">
                <label htmlFor="sec-key-property">{t("secretaria.field.property")}</label>
                <select id="sec-key-property" value={keyForm.property_id} onChange={chooseProperty}>
                  <option value="">—</option>
                  {properties.map((p) => (
                    <option key={p.id} value={p.id}>{p.code ? `${p.code} · ` : ""}{p.title}</option>
                  ))}
                </select>
              </div>
              <div className="form-field"><label htmlFor="sec-key-due">{t("secretaria.field.due")}</label><input id="sec-key-due" type="datetime-local" value={keyForm.due} onChange={setK("due")} /></div>
              <div className="form-field"><label htmlFor="sec-key-date">{t("secretaria.col.date")}</label><input id="sec-key-date" type="date" required value={keyForm.date} onChange={setK("date")} /></div>
              <div className="form-field"><label htmlFor="sec-key-time">{t("secretaria.col.time")}</label><input id="sec-key-time" type="time" required value={keyForm.time} onChange={setK("time")} /></div>
              <div className="form-field"><label htmlFor="sec-key-address">{t("secretaria.field.address")}</label><input id="sec-key-address" required value={keyForm.address} onChange={setK("address")} placeholder={t("secretaria.ph.address")} /></div>
              <div className="form-field"><label htmlFor="sec-key-label">{t("secretaria.field.keyLabel")}</label><input id="sec-key-label" required value={keyForm.key_label} onChange={setK("key_label")} placeholder={t("secretaria.ph.keyLabel")} /></div>
              <div className="form-field"><label htmlFor="sec-key-receiver">{t("secretaria.field.receiverName")}</label><input id="sec-key-receiver" required value={keyForm.receiver_name} onChange={setK("receiver_name")} placeholder={t("secretaria.ph.receiverName")} /></div>
              <div className="form-field"><label htmlFor="sec-key-phone">{t("secretaria.field.receiverPhone")}</label><input id="sec-key-phone" required value={keyForm.receiver_phone} onChange={setK("receiver_phone")} placeholder="871-XXX-XXXX" /></div>
              <div className="form-field sec-grid__wide"><label htmlFor="sec-key-notes">{t("secretaria.field.notes")}</label><input id="sec-key-notes" value={keyForm.notes} onChange={setK("notes")} placeholder={t("secretaria.ph.notes")} /></div>
              <label className="sec-check"><input type="checkbox" checked={keyForm.signed_delivery} onChange={setK("signed_delivery")} /> {t("secretaria.signedDeliveryCheck")}</label>
              {signatureField("keys", keyForm.signature)}
            </div>
            <button type="submit" className="btn btn-primary" disabled={saving}>{t("secretaria.saveKey")}</button>
            {editingKey && <button type="button" className="btn btn-outline" onClick={() => { setEditingKey(null); setKeyForm(emptyKey()); }}>{t("common.cancel")}</button>}
          </form>

          <div className="sec-toolbar">
            <label className="sec-check"><input type="checkbox" checked={onlyPending} onChange={(e) => setOnlyPending(e.target.checked)} /> {t("secretaria.onlyPending")}</label>
            <button type="button" className="btn btn-outline" onClick={exportKeys} disabled={visibleKeys.length === 0}>{t("secretaria.exportCsv")}</button>
          </div>

          <div className="card admin-table-wrapper">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>{t("secretaria.col.date")}</th><th>{t("secretaria.col.time")}</th><th>{t("secretaria.field.address")}</th><th>{t("secretaria.col.key")}</th><th>{t("secretaria.col.receiver")}</th><th>{t("secretaria.col.phone")}</th>
                  <th>{t("secretaria.col.signedDelivery")}</th><th>{t("secretaria.col.return")}</th><th>{t("secretaria.col.signedReception")}</th><th>{t("secretaria.field.notes")}</th><th>{t("secretaria.col.actions")}</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={11}><LoadingState variant="rows" /></td></tr>
                ) : visibleKeys.length === 0 ? (
                  <tr><td colSpan={11}>{keys.length === 0 ? t("secretaria.noKeys") : t("secretaria.noResults")}</td></tr>
                ) : (
                  visibleKeys.map((r) => (
                    <tr key={r.id} className={isOverdue(r) ? "sec-row--overdue" : r.returned_at ? "" : "sec-row--pending"}>
                      <td>{fmtDate(r.logged_at, locale)}</td>
                      <td>{fmtTime(r.logged_at, locale)}</td>
                      <td>{r.address}</td>
                      <td>{r.key_label}</td>
                      <td>{r.receiver_name}</td>
                      <td>{r.receiver_phone || "—"}</td>
                      <td>{r.signed_delivery ? yes : no}{r.signature && <img className="sec-signature" src={r.signature} alt="" />}</td>
                      <td>{r.returned_at ? `${fmtDate(r.returned_at, locale)} ${fmtTime(r.returned_at, locale)}` : <span className="sec-pill">{isOverdue(r) ? t("secretaria.overdue") : t("secretaria.lent")}</span>}{!r.returned_at && r.due_at ? <div className="form-hint">{t("secretaria.dueOn", { date: `${fmtDate(r.due_at, locale)} ${fmtTime(r.due_at, locale)}` })}</div> : null}</td>
                      <td>{r.returned_at ? (r.signed_reception ? yes : no) : "—"}</td>
                      <td>{r.notes || "—"} {editedMark(r)}</td>
                      <td className="admin-table__actions">
                        {!r.returned_at && <button type="button" className="btn btn-primary btn-sm" onClick={() => registerReturn(r)} disabled={saving}>{t("secretaria.registerReturn")}</button>}
                        <button type="button" className="btn btn-outline btn-sm" onClick={() => startEditKey(r)} disabled={saving}>{t("secretaria.edit")}</button>
                        <button type="button" className="btn btn-danger btn-sm" onClick={() => remove("keys", r.id)} disabled={saving}>{t("secretaria.delete")}</button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <>
          <form className="card sec-form" onSubmit={submitDoc}>
            <h2>{editingDoc ? t("secretaria.editing") : t("secretaria.docFormTitle")}</h2>
            <div className="sec-grid">
              <div className="form-field"><label htmlFor="sec-doc-date">{t("secretaria.col.date")}</label><input id="sec-doc-date" type="date" required value={docForm.date} onChange={setD("date")} /></div>
              <div className="form-field"><label htmlFor="sec-doc-time">{t("secretaria.col.time")}</label><input id="sec-doc-time" type="time" required value={docForm.time} onChange={setD("time")} /></div>
              <div className="form-field"><label htmlFor="sec-doc-type">{t("secretaria.field.docType")}</label><input id="sec-doc-type" required value={docForm.doc_type} onChange={setD("doc_type")} placeholder={t("secretaria.ph.docType")} /></div>
              <div className="form-field"><label htmlFor="sec-doc-property">{t("secretaria.field.propertyClient")}</label><input id="sec-doc-property" required value={docForm.property_client} onChange={setD("property_client")} placeholder={t("secretaria.ph.propertyClient")} /></div>
              <div className="form-field">
                <label htmlFor="sec-doc-movement">{t("secretaria.field.movement")}</label>
                <select id="sec-doc-movement" value={docForm.movement} onChange={setD("movement")}>
                  <option value="entrada">{t("secretaria.movement.in")}</option>
                  <option value="salida">{t("secretaria.movement.out")}</option>
                </select>
              </div>
              <div className="form-field"><label htmlFor="sec-doc-person">{t("secretaria.field.personName")}</label><input id="sec-doc-person" required value={docForm.person_name} onChange={setD("person_name")} placeholder={t("secretaria.ph.personName")} /></div>
              <div className="form-field"><label htmlFor="sec-doc-personid">{t("secretaria.field.personId")}</label><input id="sec-doc-personid" required value={docForm.person_id} onChange={setD("person_id")} placeholder={t("secretaria.ph.personId")} /></div>
              <div className="form-field"><label htmlFor="sec-doc-secretary">{t("secretaria.field.secretaryName")}</label><input id="sec-doc-secretary" required value={docForm.secretary_name} onChange={setD("secretary_name")} placeholder={t("secretaria.ph.secretaryName")} /></div>
              <label className="sec-check"><input type="checkbox" checked={docForm.signed} onChange={setD("signed")} /> {t("secretaria.signedDocCheck")}</label>
              {signatureField("docs", docForm.signature)}
            </div>
            <button type="submit" className="btn btn-primary" disabled={saving}>{t("secretaria.saveDoc")}</button>
            {editingDoc && <button type="button" className="btn btn-outline" onClick={() => { setEditingDoc(null); setDocForm(emptyDoc()); }}>{t("common.cancel")}</button>}
          </form>

          <div className="sec-toolbar">
            <span />
            <button type="button" className="btn btn-outline" onClick={exportDocs} disabled={visibleDocs.length === 0}>{t("secretaria.exportCsv")}</button>
          </div>

          <div className="card admin-table-wrapper">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>{t("secretaria.col.date")}</th><th>{t("secretaria.col.time")}</th><th>{t("secretaria.field.docType")}</th><th>{t("secretaria.field.propertyClient")}</th><th>{t("secretaria.field.movement")}</th>
                  <th>{t("secretaria.col.person")}</th><th>{t("secretaria.col.idShort")}</th><th>{t("secretaria.col.signature")}</th><th>{t("secretaria.col.responsible")}</th><th>{t("secretaria.col.actions")}</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={10}><LoadingState variant="rows" /></td></tr>
                ) : visibleDocs.length === 0 ? (
                  <tr><td colSpan={10}>{docs.length === 0 ? t("secretaria.noDocs") : t("secretaria.noResults")}</td></tr>
                ) : (
                  visibleDocs.map((r) => (
                    <tr key={r.id}>
                      <td>{fmtDate(r.logged_at, locale)}</td>
                      <td>{fmtTime(r.logged_at, locale)}</td>
                      <td>{r.doc_type}</td>
                      <td>{r.property_client}</td>
                      <td><span className={`sec-pill sec-pill--${r.movement}`}>{t(`secretaria.movement.${r.movement === "entrada" ? "in" : "out"}`)}</span></td>
                      <td>{r.person_name}</td>
                      <td>{r.person_id || "—"}</td>
                      <td>{r.signed ? yes : no}{r.signature && <img className="sec-signature" src={r.signature} alt="" />}</td>
                      <td>{r.secretary_name || "—"} {editedMark(r)}</td>
                      <td className="admin-table__actions">
                        <button type="button" className="btn btn-outline btn-sm" onClick={() => startEditDoc(r)} disabled={saving}>{t("secretaria.edit")}</button>
                        <button type="button" className="btn btn-danger btn-sm" onClick={() => remove("docs", r.id)} disabled={saving}>{t("secretaria.delete")}</button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
      {signing && <SignatureModal title={t("secretaria.signHere")} onAccept={accept} onCancel={() => setSigning("")} />}
    </div>
  );
}
