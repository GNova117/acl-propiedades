import { useState } from "react";
import { useTranslation } from "react-i18next";
import { sendLead } from "../lib/lead";

const today = () => new Date().toLocaleDateString("en-CA");

// 735: al terminar «Vende tu casa» se puede proponer día y hora para la visita de valuación; el asesor la confirma.
export default function ValuationVisit({ contact }) {
  const { t } = useTranslation();
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [status, setStatus] = useState("idle");

  if (status === "success") return <p className="form-hint text-success">{t("sellHome.visit.success")}</p>;

  const submit = async (e) => {
    e.preventDefault();
    setStatus("sending");
    setStatus(
      await sendLead({
        rateKey: "acl_valuacion_visita_last_submit",
        name: contact.name,
        phone: contact.phone,
        message: `Quiere visita de valuación el ${date} a las ${time}.\nDirección / colonia: ${contact.address}`,
        channel: "estimacion",
        details: { visita_fecha: date, visita_hora: time },
      }),
    );
  };

  return (
    <form className="sell-visit" onSubmit={submit}>
      <h3>{t("sellHome.visit.title")}</h3>
      <div className="form-row">
        <div className="form-field">
          <label htmlFor="sv-date">{t("scheduleVisit.date")}</label>
          <input id="sv-date" type="date" required min={today()} value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        <div className="form-field">
          <label htmlFor="sv-time">{t("scheduleVisit.time")}</label>
          <input id="sv-time" type="time" required value={time} onChange={(e) => setTime(e.target.value)} />
        </div>
      </div>
      {status === "error" && <p className="form-error" role="alert">{t("contact.error")}</p>}
      {status === "rateLimited" && <p className="form-error" role="alert">{t("contact.rateLimited")}</p>}
      <button type="submit" className="btn btn-primary" disabled={status === "sending"}>
        {t("sellHome.visit.submit")}
      </button>
    </form>
  );
}
