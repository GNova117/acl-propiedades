import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { db } from "../lib/dataStore";
import { formatOpenHouse, fromLocalInput, openHouseInProgress, toLocalInput, validateOpenHouse, MAX_OPEN_HOUSE_NOTES } from "../lib/openHouses";
import { confirmDialog, notify } from "../lib/toast";
import { notifyLoadError } from "../lib/loadError";
import "./OpenHouses.css";

// Casas abiertas de una propiedad (371), en su formulario de edición: agregar fechas con horario y quitarlas. Se guardan al
// momento (no esperan el botón «Guardar» de la propiedad), como las notas internas.
export default function OpenHousesPanel({ propertyId }) {
  const { t } = useTranslation();
  const [rows, setRows] = useState([]);
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [notes, setNotes] = useState("");
  const endTouched = useRef(false); // si la persona ya eligió el cierre, no se le cambia solo
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => {
    Promise.resolve(db.getOpenHouses({ propertyId, all: true })).then(setRows).catch(notifyLoadError);
  }, [propertyId]);
  useEffect(load, [load]);

  // Al elegir la hora de inicio, el cierre se propone 3 horas después (se puede cambiar; si ya lo cambiaron, se respeta).
  const changeStart = (value) => {
    setStart(value);
    if (value && !endTouched.current) {
      const d = new Date(value);
      if (!Number.isNaN(d.getTime())) setEnd(toLocalInput(new Date(d.getTime() + 3 * 3600e3)));
    }
  };

  const add = async (e) => {
    e.preventDefault();
    const data = { property_id: propertyId, starts_at: fromLocalInput(start), ends_at: fromLocalInput(end), notes };
    const problem = validateOpenHouse(data);
    if (problem) {
      setError(t(`openHousesAdmin.errors.${problem}`, { max: MAX_OPEN_HOUSE_NOTES }));
      return;
    }
    setError("");
    setSaving(true);
    try {
      await db.addOpenHouse(data);
      setStart("");
      setEnd("");
      endTouched.current = false;
      setNotes("");
      notify(t("openHousesAdmin.added"));
      load();
    } catch (err) {
      notify(err.message || t("common.saveError"));
    } finally {
      setSaving(false);
    }
  };

  const remove = async (id) => {
    if (!(await confirmDialog(t("openHousesAdmin.deleteConfirm")))) return;
    try {
      await db.deleteOpenHouse(id);
      load();
    } catch (err) {
      notify(err.message || t("common.saveError"));
    }
  };

  const now = Date.now();
  return (
    <section className="card open-houses open-houses--admin" data-testid="open-houses-panel" aria-labelledby="oh-admin-title">
      <h2 id="oh-admin-title">{t("openHousesAdmin.title")}</h2>
      <p className="form-hint">{t("openHousesAdmin.hint")}</p>

      {rows.length === 0 ? (
        <p className="form-hint">{t("openHousesAdmin.none")}</p>
      ) : (
        <ul className="open-houses__list">
          {rows.map((oh) => {
            const past = new Date(oh.ends_at).getTime() < now;
            return (
              <li key={oh.id} data-testid="open-house-row" className={past ? "open-houses__past" : ""}>
                <div>
                  <strong>{formatOpenHouse(oh)}</strong>
                  {past && <span className="badge badge-sold open-houses__now">{t("openHousesAdmin.past")}</span>}
                  {openHouseInProgress(oh, now) && <span className="badge badge-available open-houses__now">{t("openHouses.now")}</span>}
                  {oh.notes && <p className="form-hint">{oh.notes}</p>}
                </div>
                <button type="button" className="btn btn-outline" data-write-only onClick={() => remove(oh.id)}>{t("common.delete")}</button>
              </li>
            );
          })}
        </ul>
      )}

      <form data-write-only className="open-houses__form" onSubmit={add} noValidate>
        <div className="form-row">
          <div className="form-field">
            <label htmlFor="oh-start">{t("openHousesAdmin.start")}</label>
            <input id="oh-start" type="datetime-local" value={start} onChange={(e) => changeStart(e.target.value)} />
          </div>
          <div className="form-field">
            <label htmlFor="oh-end">{t("openHousesAdmin.end")}</label>
            <input id="oh-end" type="datetime-local" value={end} onChange={(e) => { endTouched.current = true; setEnd(e.target.value); }} />
          </div>
        </div>
        <div className="form-field">
          <label htmlFor="oh-notes">{t("openHousesAdmin.notes")}</label>
          <input id="oh-notes" value={notes} maxLength={MAX_OPEN_HOUSE_NOTES} onChange={(e) => setNotes(e.target.value)} placeholder={t("openHousesAdmin.notesPlaceholder")} />
        </div>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button type="submit" className="btn btn-primary" disabled={saving}>{t("openHousesAdmin.add")}</button>
      </form>
    </section>
  );
}
