import { dateLocale } from "../../lib/dateLocale";
import { useEffect, useMemo, useRef, useState } from "react";
import { cancellableFromHere } from "../../lib/agendaRecurrence";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { db } from "../../lib/dataStore";
import { CITA_KINDS, citaKind } from "../../lib/citaKinds";
import { travelConflicts } from "../../lib/agendaTravel";
import { MAX_OCCURRENCES, RECURRENCE_FREQS, recurrenceDates } from "../../lib/agendaRecurrence";
import { citaContact, citaStatus, findOverlappingCitas, isOpenRequest, visitLink, visitLinkTextKey } from "../../lib/agendaCitas";
import VisitLinkPanel from "../../components/VisitLinkPanel";
import PropertyCombobox from "../../components/PropertyCombobox";
import ClientCombobox from "../../components/ClientCombobox";
import { autoCitaTitle } from "../../lib/citaTitle";
import { QUICK_TIMES, quickDates } from "../../lib/quickSchedule";
import { queries } from "../../lib/queries";
import { useQuery } from "../../lib/useQuery";
import { useAuth } from "../../context/useAuth.js";
import { enqueueCita, isOfflineError, isOnline, newId, withTimeout } from "../../lib/offlineQueue";
import "./admin.css";
import LoadingState from "../../components/LoadingState";
import { confirmDialog, notify } from "../../lib/toast";
import { notifyLoadError, tryAction } from "../../lib/loadError";
import { siteOrigin } from "../../lib/site";
import { useUnsavedChanges } from "../../lib/useUnsavedChanges";
import { absenceFor, todayISO } from "../../lib/absences";
import { useDraftedForm } from "../../lib/useDraftedForm";
import { useRecordName } from "../../lib/recordName";
import { selectableAdvisors } from "../../lib/selectableAdvisors";

const EMPTY = { advisor_id: "", client_id: "", property_id: "", prospecto_id: "", kind: "visita", titulo: "", fecha: "", hora: "", duracion_min: "", actividades: "", lugar: "", contact_name: "", contact_phone: "", contact_email: "" };
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const NONE = [];

export default function AdminAgendaForm() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const { advisorId, hasSection, session } = useAuth();
  const email = session?.user?.email || "";

  // "Agendar cita" desde un mensaje de contacto (/admin/mensajes) llega
  // aquí con state.prefill (título + actividades con el teléfono/correo/
  // texto del mensaje) — a diferencia de la solicitud de visita del sitio
  // público (que llega como mensaje para revisar, no entra directo aquí),
  // esta sí cae directo en la Agenda porque quien la crea ya es alguien
  // del equipo decidiendo agendarla. Fecha/hora se dejan en blanco a
  // propósito: parsear una fecha en texto libre del mensaje no vale el
  // riesgo de adivinar mal, es más rápido que quien agenda la escriba.
  // "Agendar" desde un prospecto (Prospectos, Mi día o su ficha) llega igual, con
  // título, propiedad, contacto y prospecto ya puestos: solo falta fecha y hora.
  // `state.from` es la pantalla a la que se regresa al cancelar o terminar.
  // Agenda propia: el asesor no elige, la cita siempre se crea para sí mismo (desde el primer pintado).
  const [form, setForm] = useState(() => ({
    ...(!isEdit && location.state?.prefill ? { ...EMPTY, ...location.state.prefill } : EMPTY),
    ...(advisorId ? { advisor_id: advisorId } : {}),
  }));
  // Las listas salen del caché (ver dataCache.js): si ya se pidieron en otra pantalla, el formulario
  // abre al instante; si no, se llenan en cuanto llegan (no hace falta esperarlas para empezar a escribir).
  const advisors = useQuery(queries.advisors).data ?? NONE;
  const clients = useQuery(queries.clients()).data ?? NONE;
  const properties = useQuery(queries.properties).data ?? NONE;
  const timeOff = useQuery(queries.timeOff).data ?? NONE;
  const [errors, setErrors] = useState({});
  // El título se llena solo (tipo, propiedad y persona: lib/citaTitle.js) hasta que se escribe uno propio. Al editar, o si
  // la cita llega con título (Agendar desde un prospecto o un mensaje), se respeta el que trae.
  const [titleAuto, setTitleAuto] = useState(() => !isEdit && !location.state?.prefill?.titulo);
  // 434: «Repetir» solo al crear (cada semana / 2 semanas / mes, 2 a 12 veces contando la primera).
  const [repeat, setRepeat] = useState({ freq: "", count: "4" });
  const [applyToNext, setApplyToNext] = useState(false);
  const allCitas = useQuery(queries.citas).data ?? NONE;
  const [saving, setSaving] = useState(false);
  const [savedOffline, setSavedOffline] = useState(null); // { label } cuando se guardó en la cola sin señal
  // Solo al editar hay algo que esperar: la cita guardada.
  const [loading, setLoading] = useState(isEdit);
  // Cerrar la pestaña con cambios sin guardar pide confirmar.
  const markSaved = useUnsavedChanges(form, { ready: !loading, enabled: !saving });
  useRecordName(isEdit ? form.titulo : "");
  const draft = useDraftedForm({ name: "cita", id, form, setForm, ready: !loading });
  // Solicitud de visita sin asesor: no se edita hasta que alguien la toma (desde la Agenda o Mi día).
  const [openRequest, setOpenRequest] = useState(false);
  const [citaRow, setCitaRow] = useState(null); // la cita guardada (para su enlace)
  // ¿La cita ya tenía lugar guardado? Solo entonces se manda vacío para borrarlo;
  // si nunca tuvo y sigue sin nada, el campo ni se envía (ver supabaseBackend).
  const hadLugar = useRef(false);
  // Igual con la propiedad: solo se manda vacía para quitarla si ya tenía una.
  const hadProperty = useRef(false);
  const hadDuration = useRef(false);
  // 433: el tipo con el que se abrió la cita; al editar solo se manda si cambió.
  const loadedKind = useRef(null);
  const backTo = location.state?.from || "/admin/agenda";

  useEffect(() => {
    if (!isEdit) return undefined;
    let cancelled = false;
    db.getAgendaCitaById(id).then((cita) => {
      if (cancelled) return;
      if (cita) {
        setOpenRequest(isOpenRequest(cita));
        setCitaRow(cita);
        hadLugar.current = Boolean(cita.lugar);
        hadProperty.current = Boolean(cita.property_id);
        hadDuration.current = Boolean(cita.duracion_min && cita.duracion_min !== 60);
        loadedKind.current = citaKind(cita);
        setForm({
          kind: citaKind(cita),
          advisor_id: cita.advisor_id,
          client_id: cita.client_id || "",
          property_id: cita.property_id || "",
          prospecto_id: cita.prospecto_id || "",
          titulo: cita.titulo,
          fecha: cita.fecha,
          hora: cita.hora ? cita.hora.slice(0, 5) : "",
          duracion_min: cita.duracion_min && cita.duracion_min !== 60 ? String(cita.duracion_min) : "",
          actividades: cita.actividades || "",
          lugar: cita.lugar || "",
          contact_name: cita.contact_name || "",
          contact_phone: cita.contact_phone || "",
          contact_email: cita.contact_email || "",
        });
      } else {
        // 1026: una cita que ya no existe no se muestra como un formulario vacío (al guardar podía crear otra).
        notify(t("agenda.missing"));
        navigate("/admin/agenda", { replace: true });
      }
      setLoading(false);
    }).catch((err) => { notifyLoadError(err); setLoading(false); });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, isEdit]);

  const handleChange = (field) => (e) => {
    setForm((prev) => ({ ...prev, [field]: e.target.value }));
  };

  // Atajos de fecha y hora: un toque en vez de abrir el calendario del teléfono.
  const pick = (field, value) => setForm((prev) => ({ ...prev, [field]: value }));
  const shortcuts = useMemo(() => quickDates(), []);
  const dateLabel = (key, iso) =>
    key === "saturday"
      ? new Date(`${iso}T00:00:00`).toLocaleDateString(dateLocale(), { weekday: "short", day: "numeric", month: "short" })
      : t(`agenda.quick.${key}`);

  const suggestedTitle = autoCitaTitle(
    {
      kind: form.kind,
      propertyTitle: form.property_id ? properties.find((p) => p.id === form.property_id)?.title : "",
      name: form.client_id ? clients.find((c) => c.id === form.client_id)?.name : form.contact_name,
    },
    t
  );
  const titulo = titleAuto ? suggestedTitle : form.titulo;

  const following = isEdit && citaRow?.serie_id ? cancellableFromHere(citaRow, allCitas).filter((c) => c.id !== citaRow.id) : [];

  const validate = () => {
    const next = {};
    if (!form.advisor_id) next.advisor_id = t("contact.required");
    if (!titulo.trim()) next.titulo = t("contact.required");
    if (!form.fecha) next.fecha = t("contact.required");
    if (!form.client_id) {
      if (form.contact_email.trim() && !EMAIL_RE.test(form.contact_email.trim())) next.contact_email = t("agenda.contactEmailInvalid");
      const digits = form.contact_phone.replace(/\D/g, "");
      if (form.contact_phone.trim() && (digits.length < 10 || digits.length > 15)) next.contact_phone = t("agenda.contactPhoneInvalid");
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;
    const dates = !isEdit && repeat.freq ? recurrenceDates(form.fecha, repeat.freq, repeat.count) : [form.fecha];
    if (dates.length > 1 && !isOnline()) {
      notify(t("agenda.repeat.needsConnection"));
      return;
    }
    // 1025: el asesor marcado como ausente ese día.
    const away = dates.map((date) => absenceFor(timeOff, form.advisor_id, date)).find(Boolean);
    if (away && !(await confirmDialog(t("agenda.absentWarning", { name: advisors.find((a) => a.id === form.advisor_id)?.name || "", from: away.fecha_inicio, to: away.fecha_fin })))) return;
    // 1023: una fecha que ya pasó se pregunta: «Sí» la guarda como realizada, «No» la deja pendiente, Escape no guarda.
    let alreadyDone = false;
    if (!isEdit && form.fecha < todayISO()) {
      const answer = await confirmDialog(t("agenda.pastDate"), { confirmLabel: t("agenda.pastDateDone"), cancelLabel: t("agenda.pastDatePending"), dismissible: true });
      if (answer === null) return;
      alreadyDone = answer;
    }
    // Aviso de empalmes: otra cita del mismo asesor a esa hora (la reserva en línea ya los evita; a mano no).
    if (isOnline()) {
      try {
        const existing = await db.getAgendaCitas();
        // Con «Repetir» se revisan los empalmes de todas las fechas de la serie, no solo de la primera.
        const checkDates = !isEdit && dates.length > 1 ? dates : [form.fecha];
        const overlaps = checkDates.flatMap((fecha) => findOverlappingCitas({ ...form, fecha, id: isEdit ? id : undefined }, existing));
        if (overlaps.length > 0 && !(await confirmDialog(t("agenda.overlapWarning", { title: overlaps[0].titulo || "—", count: overlaps.length })))) return;
        // 432: aviso (no bloqueo) si la cita de antes o de después queda en otra zona sin tiempo para llegar.
        const zoneOf = (cita) => properties.find((p) => p.id === cita.property_id)?.zone || null;
        const tight = travelConflicts({ ...form, id: isEdit ? id : undefined }, await db.getAgendaCitas(), zoneOf);
        if (tight.length > 0) {
          const first = tight[0];
          if (!(await confirmDialog(t(`agenda.travelWarning.${first.position}`, { title: first.other.titulo || "—", gap: Math.max(first.gapMin, 0), need: first.needMin })))) return;
        }
      } catch {
        /* sin poder revisar: se deja guardar */
      }
    }
    setSaving(true);
    try {
      const { lugar, property_id, prospecto_id, duracion_min, ...rest } = form;
      const minutes = duracion_min || (hadDuration.current ? "60" : "");
      // Con un cliente registrado los datos de contacto salen de él: no se guardan aparte.
      const contact = form.client_id ? { contact_name: "", contact_phone: "", contact_email: "" } : {};
      const optional = {
        ...(lugar.trim() || hadLugar.current ? { lugar } : {}),
        ...(property_id || hadProperty.current ? { property_id } : {}),
      };
      const payload = { ...rest, titulo, ...contact, ...optional, ...(minutes ? { duracion_min: Number(minutes) } : {}), kind: isEdit ? (form.kind !== loadedKind.current ? form.kind : undefined) : form.kind };
      if (isEdit) {
        // El prospecto ligado no se edita aquí: no se manda y se conserva.
        await db.updateAgendaCita(id, payload);
        if (applyToNext && following.length) {
          // 1027: las siguientes de la serie toman los mismos datos; cada una conserva su fecha.
          let changed = 0;
          try {
            for (const next of following) {
              await db.updateAgendaCita(next.id, { ...payload, fecha: next.fecha });
              changed += 1;
            }
          } catch (err) {
            notify(t("agenda.repeat.partial", { made: changed + 1, total: following.length + 1, message: err.message || "" }));
          }
        }
        markSaved();
      draft.clear();
        navigate(backTo);
      } else {
        // Cada cita lleva su id desde el primer intento: un reenvío de la cola sin señal no la duplica.
        const record = { ...payload, ...(prospecto_id ? { prospecto_id } : {}), id: newId() };
        const queueIt = () => {
          if (enqueueCita(email, { fields: record, label: record.titulo })) {
            markSaved();
      draft.clear();
            setSavedOffline({ label: record.titulo });
          }
          else notify(t("offline.saveFailed"));
        };
        if (!isOnline()) {
          queueIt();
          return;
        }
        try {
          // Al crear se abre la cita ya guardada, con su enlace arriba para mandárselo al cliente.
          // Con «Repetir» se crean todas, una por una, ligadas por el mismo serie_id (cada una con su propio enlace).
          const serie_id = dates.length > 1 ? newId() : undefined;
          const created = await withTimeout(db.addAgendaCita(serie_id ? { ...record, serie_id } : record));
          let made = 1;
          const past = alreadyDone ? [created.id] : [];
          if (serie_id) {
            try {
              for (const fecha of dates.slice(1)) {
                const next = await withTimeout(db.addAgendaCita({ ...record, id: newId(), fecha, serie_id }));
                if (alreadyDone && fecha < todayISO()) past.push(next.id);
                made += 1;
              }
            } catch (err) {
              notify(t("agenda.repeat.partial", { made, total: dates.length, message: err.message || "" }));
            }
            if (made === dates.length) notify(t("agenda.repeat.created", { count: made }));
          }
          for (const citaId of past) {
            await tryAction(() => db.setAgendaCitaStatus(citaId, "realizada"), t("myDay.close.error"));
          }
          markSaved();
      draft.clear();
          navigate(`/admin/agenda/${created.id}`, { state: { saved: true, from: location.state?.from } });
        } catch (err) {
          if (!isOfflineError(err)) throw err;
          queueIt();
        }
      }
    } catch (err) {
      notify(err.message || t("common.saveError"));
    } finally {
      setSaving(false);
    }
  };

  // Enlace de una cita ya guardada y el mensaje de WhatsApp para mandárselo (con el cliente ligado o los datos de contacto).
  const linkInfo = (cita) => {
    const link = cita.status === undefined || citaStatus(cita) === "confirmada" ? visitLink(cita, siteOrigin()) : "";
    if (!link) return null;
    const contact = citaContact(cita, clients.find((c) => c.id === cita.client_id) || null);
    const date = new Date(`${cita.fecha}T00:00:00`).toLocaleDateString("es-MX", { weekday: "long", day: "numeric", month: "long" });
    const text = t(visitLinkTextKey(cita), {
      name: contact.name.split(/\s+/)[0],
      advisor: advisors.find((a) => a.id === cita.advisor_id)?.name || "",
      title: cita.titulo,
      when: `${date} a las ${String(cita.hora).slice(0, 5)}`,
      link,
    });
    return { link, phone: contact.phone, text };
  };

  const justSaved = Boolean(isEdit && location.state?.saved && citaRow);
  const linkPanel = (fallback) => {
    const info = citaRow ? linkInfo(citaRow) : null;
    return info ? <VisitLinkPanel link={info.link} phone={info.phone} text={info.text} /> : fallback;
  };

  if (loading) return <LoadingState />;

  // Sin señal la visita/cita quedó en la cola de este dispositivo (lib/offlineQueue.js): se avisa en vez de navegar a algo que todavía no existe.
  if (savedOffline) {
    return (
      <div>
        <div className="card offline-saved" role="status">
          <h2>{t("offline.saved.title")}</h2>
          <p>{t("offline.saved.cita", { name: savedOffline.label })}</p>
          <button type="button" className="btn btn-primary" onClick={() => navigate(backTo, { replace: true })}>
            {t("offline.saved.back")}
          </button>
        </div>
      </div>
    );
  }

  if (openRequest) {
    return (
      <div>
        <div className="admin-header">
          <h1>{t("agenda.editAppointment")}</h1>
        </div>
        <div className="card">
          <p>{t("agenda.requestFormNote")}</p>
          <Link to="/admin/agenda" className="btn btn-outline">
            {t("myDay.fullAgenda")}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div>
      {draft.banner}
      <div className="admin-header">
        <h1>{isEdit ? t("agenda.editAppointment") : t("agenda.newAppointment")}</h1>
      </div>

      {justSaved && (
        <div className="card" role="status">
          <strong>{t("agenda.saved")}</strong> <span className="form-hint">{t("agenda.savedBody")}</span>
          {linkPanel(<p className="form-hint">{t("visitLink.needsTime")}</p>)}
        </div>
      )}

      <form className="card admin-form" onSubmit={handleSubmit} noValidate>
        {!advisorId && (
          <div className="form-field">
            <label htmlFor="cita-advisor">{t("agenda.advisor")}</label>
            <select id="cita-advisor" value={form.advisor_id} onChange={handleChange("advisor_id")}>
              <option value="">—</option>
              {selectableAdvisors(advisors, form.advisor_id).map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
            {errors.advisor_id && <span className="form-error">{errors.advisor_id}</span>}
          </div>
        )}

        <div className="form-field">
          <label htmlFor="cita-kind">{t("agenda.kind.label")}</label>
          <select id="cita-kind" value={form.kind} onChange={handleChange("kind")}>
            {CITA_KINDS.map((kind) => (
              <option key={kind} value={kind}>{t(`agenda.kind.${kind}`)}</option>
            ))}
          </select>
        </div>

        <div className="form-row">
          <div className="form-field">
            <label htmlFor="cita-fecha">{t("agenda.date")}</label>
            <input id="cita-fecha" type="date" value={form.fecha} onChange={handleChange("fecha")} />
            {errors.fecha && <span className="form-error">{errors.fecha}</span>}
          </div>
          <div className="form-field">
            <label htmlFor="cita-hora">{t("agenda.time")}</label>
            <input id="cita-hora" type="time" value={form.hora} onChange={handleChange("hora")} />
          </div>
          <div className="form-field">
            <label htmlFor="cita-duracion">{t("agenda.duration")}</label>
            <select id="cita-duracion" value={form.duracion_min} onChange={handleChange("duracion_min")}>
              {["", "30", "90", "120", "180", "240"].map((v) => (
                <option key={v} value={v}>{t("agenda.minutes", { count: Number(v || 60) })}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Los atajos van pegados a la fecha y la hora: antes quedaban debajo de «Repetir», lejos de lo que llenan. */}
        <div className="quick-chips agenda-quick" role="group" aria-label={t("agenda.quick.label")}>
          <div className="quick-chips__row">
            {shortcuts.map(({ key, iso }) => (
              <button
                key={key}
                type="button"
                className={`quick-chip${form.fecha === iso ? " is-active" : ""}`}
                aria-pressed={form.fecha === iso}
                onClick={() => pick("fecha", iso)}
              >
                {dateLabel(key, iso)}
              </button>
            ))}
          </div>
          <div className="quick-chips__row">
            {QUICK_TIMES.map((hora) => (
              <button
                key={hora}
                type="button"
                className={`quick-chip${form.hora === hora ? " is-active" : ""}`}
                aria-pressed={form.hora === hora}
                onClick={() => pick("hora", hora)}
              >
                {hora}
              </button>
            ))}
          </div>
        </div>

        <div className="form-field">
          <label htmlFor="cita-propiedad">{t("agenda.property")}</label>
          <PropertyCombobox
            id="cita-propiedad"
            value={form.property_id}
            onChange={(next) => pick("property_id", next)}
            properties={properties}
            advisorId={form.advisor_id || null}
            placeholder={t("visits.form.propertyPlaceholder")}
          />
        </div>

        {form.prospecto_id && (
          <p className="form-hint" data-testid="cita-prospecto">
            {t("agenda.linkedProspect")}{" "}
            {hasSection("prospectos") && <Link to={`/admin/prospectos/${form.prospecto_id}`}>{t("agenda.viewProspect")}</Link>}
          </p>
        )}

        <div className="form-field">
          <label htmlFor="cita-cliente">{t("agenda.clientOptional")}</label>
          <ClientCombobox
            id="cita-cliente"
            value={form.client_id}
            onChange={(next) => pick("client_id", next)}
            clients={clients}
            placeholder={t("agenda.clientPlaceholder")}
          />
        </div>

        {!form.client_id && (
          <fieldset className="form-field agenda-contact">
            <legend>{t("agenda.contactTitle")}</legend>
            <span className="form-hint">{t("agenda.contactHint")}</span>
            <div className="form-field">
              <label htmlFor="cita-contact-name">{t("agenda.contactName")}</label>
              <input id="cita-contact-name" value={form.contact_name} onChange={handleChange("contact_name")} autoComplete="off" />
            </div>
            <div className="form-row">
              <div className="form-field">
                <label htmlFor="cita-contact-phone">{t("agenda.contactPhone")}</label>
                <input id="cita-contact-phone" type="tel" value={form.contact_phone} onChange={handleChange("contact_phone")} autoComplete="off" aria-invalid={Boolean(errors.contact_phone)} />
                {errors.contact_phone && <span className="form-error">{errors.contact_phone}</span>}
              </div>
              <div className="form-field">
                <label htmlFor="cita-contact-email">{t("agenda.contactEmail")}</label>
                <input id="cita-contact-email" type="email" value={form.contact_email} onChange={handleChange("contact_email")} autoComplete="off" aria-invalid={Boolean(errors.contact_email)} />
                {errors.contact_email && <span className="form-error">{errors.contact_email}</span>}
              </div>
            </div>
          </fieldset>
        )}

        {/* El título va después de lo que lo llena: se propone solo y aquí se puede cambiar. */}
        <div className="form-field">
          <label htmlFor="cita-titulo">{t("agenda.titleField")}</label>
          <input
            id="cita-titulo"
            value={titulo}
            onChange={(e) => {
              setTitleAuto(false);
              pick("titulo", e.target.value);
            }}
            // Si se borra y se deja vacío, vuelve a llenarse solo.
            onBlur={(e) => {
              if (!e.target.value.trim()) setTitleAuto(true);
            }}
            aria-describedby={titleAuto ? "cita-titulo-hint" : undefined}
          />
          {titleAuto && (
            <span className="form-hint" id="cita-titulo-hint">
              {t("agenda.autoTitleHint")}
            </span>
          )}
          {errors.titulo && <span className="form-error">{errors.titulo}</span>}
        </div>

        {!isEdit && (
          <fieldset className="form-field agenda-repeat">
            <legend>{t("agenda.repeat.label")}</legend>
            <div className="form-row">
              <div className="form-field">
                <label htmlFor="cita-repeat">{t("agenda.repeat.frequency")}</label>
                <select id="cita-repeat" value={repeat.freq} onChange={(e) => setRepeat((prev) => ({ ...prev, freq: e.target.value }))}>
                  <option value="">{t("agenda.repeat.none")}</option>
                  {RECURRENCE_FREQS.map((freq) => (
                    <option key={freq} value={freq}>{t(`agenda.repeat.${freq}`)}</option>
                  ))}
                </select>
              </div>
              {repeat.freq && (
                <div className="form-field">
                  <label htmlFor="cita-repeat-count">{t("agenda.repeat.count")}</label>
                  <input
                    id="cita-repeat-count"
                    type="number"
                    min="2"
                    max={MAX_OCCURRENCES}
                    value={repeat.count}
                    onChange={(e) => setRepeat((prev) => ({ ...prev, count: e.target.value }))}
                  />
                </div>
              )}
            </div>
            {repeat.freq && form.fecha && (
              <span className="form-hint" data-testid="repeat-preview">
                {t("agenda.repeat.preview", { count: recurrenceDates(form.fecha, repeat.freq, repeat.count).length, last: recurrenceDates(form.fecha, repeat.freq, repeat.count).at(-1) })}
              </span>
            )}
          </fieldset>
        )}

        <div className="form-field">
          <label htmlFor="cita-lugar">{t("agenda.place")}</label>
          <input id="cita-lugar" value={form.lugar} onChange={handleChange("lugar")} placeholder={t("agenda.placePlaceholder")} />
          <span className="form-hint">{t("agenda.placeHint")}</span>
        </div>

        <div className="form-field">
          <label htmlFor="cita-actividades">{t("agenda.activities")}</label>
          <textarea
            id="cita-actividades"
            rows={4}
            placeholder={t("agenda.activitiesPlaceholder")}
            value={form.actividades}
            onChange={handleChange("actividades")}
          />
        </div>

        {following.length > 0 && (
          <label className="form-check">
            <input type="checkbox" checked={applyToNext} onChange={(e) => setApplyToNext(e.target.checked)} />
            {t("agenda.repeat.applyNext", { count: following.length })}
          </label>
        )}

        <div className="admin-form__actions">
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? <span className="spinner" /> : null}
            {t("common.save")}
          </button>
          <button type="button" className="btn btn-outline" onClick={() => navigate(backTo)}>
            {t("common.cancel")}
          </button>
        </div>
      </form>

      {isEdit && !justSaved && linkPanel(null)}
    </div>
  );
}
