import { useState } from "react";
import { useTranslation } from "react-i18next";
import { queries } from "../lib/queries";
import { useQuery } from "../lib/useQuery";
import { notify } from "../lib/toast";

const ESTATUS_AVALUO = ["pedido", "visita", "entregado", "cancelado"];
const ESTATUS_CREDITO = ["capturada", "ingresada", "dictaminada", "firmada", "rechazada"];
const NONE = [];

// 1164 y 1165: en qué va una solicitud de avalúo o de crédito. `record` es la solicitud completa; `save` la guarda.
export default function SolicitudSeguimiento({ kind, record, save, onSaved }) {
  const { t } = useTranslation();
  const credit = kind === "credito";
  const prospects = useQuery(queries.prospects).data ?? NONE;
  const [values, setValues] = useState(() =>
    credit
      ? { estatus: record.estatus || "capturada", seguimiento_el: record.seguimiento_el || "", prospecto_id: record.prospecto_id || "" }
      : { estatus: record.estatus || "pedido", valuador: record.valuador || "", costo: record.costo ?? "", fecha_prometida: record.fecha_prometida || "" }
  );
  const [saving, setSaving] = useState(false);
  const set = (key) => (e) => setValues((v) => ({ ...v, [key]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = credit
        ? { estatus: values.estatus, seguimiento_el: values.seguimiento_el || null, prospecto_id: values.prospecto_id || null }
        : { estatus: values.estatus, valuador: values.valuador.trim() || null, costo: values.costo === "" ? null : Number(values.costo), fecha_prometida: values.fecha_prometida || null };
      onSaved(await save(record.id, payload));
      notify(t("tracking.saved"));
    } catch (err) {
      notify(err.message || t("tracking.error"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className="mb-2" onSubmit={submit}>
      <h2 className="profiling-section-title">{t("tracking.title")}</h2>
      <div className="form-row">
        <div className="form-field">
          <label htmlFor="seg-status">{t("tracking.status")}</label>
          <select id="seg-status" value={values.estatus} onChange={set("estatus")}>
            {(credit ? ESTATUS_CREDITO : ESTATUS_AVALUO).map((s) => (
              <option key={s} value={s}>{t(`tracking.statuses.${s}`)}</option>
            ))}
          </select>
        </div>
        {credit ? (
          <>
            <div className="form-field">
              <label htmlFor="seg-next">{t("tracking.followUp")}</label>
              <input id="seg-next" type="date" value={values.seguimiento_el} onChange={set("seguimiento_el")} />
            </div>
            <div className="form-field">
              <label htmlFor="seg-prospect">{t("tracking.prospect")}</label>
              <select id="seg-prospect" value={values.prospecto_id} onChange={set("prospecto_id")}>
                <option value="">—</option>
                {prospects.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </div>
          </>
        ) : (
          <>
            <div className="form-field">
              <label htmlFor="seg-appraiser">{t("tracking.appraiser")}</label>
              <input id="seg-appraiser" value={values.valuador} onChange={set("valuador")} />
            </div>
            <div className="form-field">
              <label htmlFor="seg-cost">{t("tracking.cost")}</label>
              <input id="seg-cost" type="number" min="0" inputMode="decimal" value={values.costo} onChange={set("costo")} />
            </div>
            <div className="form-field">
              <label htmlFor="seg-promised">{t("tracking.promised")}</label>
              <input id="seg-promised" type="date" value={values.fecha_prometida} onChange={set("fecha_prometida")} />
            </div>
          </>
        )}
      </div>
      <button type="submit" className="btn btn-outline btn-sm" disabled={saving}>{t("tracking.save")}</button>
    </form>
  );
}
