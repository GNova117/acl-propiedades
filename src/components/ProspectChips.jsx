import { dateLocale } from "../lib/dateLocale";
import { useTranslation } from "react-i18next";
import { followUpState, unattendedAge, unattendedState } from "../lib/prospects";
import { agoText, openedSelection } from "../lib/selections";
import { sequenceMessage } from "../lib/prospectSequence";
import { buysSoon } from "../lib/prospectProfile";
import { numberFormat } from "../lib/numberFormat";

// Prospecto que llegó solo y nadie ha contactado: amarillo desde la primera
// hora, rojo desde las 4.
export function UnattendedChip({ prospect }) {
  const { t } = useTranslation();
  const state = unattendedState(prospect);
  if (!state) return null;
  const age = unattendedAge(state.hours);
  return <span className={`prospect-chip prospect-chip--${state.level === "late" ? "overdue" : "today"}`}>{t(`prospects.unattended.${age.unit}`, { count: age.count })}</span>;
}

// Seguimiento vencido, de hoy o programado (solo en etapas abiertas).
// `showDate={false}`: sin la etiqueta «Seguimiento: 28 dic» de un seguimiento futuro (la ficha ya muestra la fecha en sus datos).
export function FollowChip({ prospect, showDate = true }) {
  const { t } = useTranslation();
  const state = followUpState(prospect);
  if (state === "overdue") return <span className="prospect-chip prospect-chip--overdue">{t("prospects.followOverdue")}</span>;
  if (state === "today") return <span className="prospect-chip prospect-chip--today">{t("prospects.followToday")}</span>;
  if (showDate && prospect.next_followup_at && prospect.stage !== "cerrado" && prospect.stage !== "perdido") {
    return (
      <span className="prospect-chip">
        {t("prospects.followOn", { date: new Date(`${prospect.next_followup_at}T00:00:00`).toLocaleDateString(dateLocale(), { day: "numeric", month: "short" }) })}
      </span>
    );
  }
  return null;
}

// El prospecto abrió la selección de propiedades que se le mandó y nadie le ha escrito desde entonces: es el momento de
// darle seguimiento (ver lib/selections.js → openedSelection). `selections`: la lista de selecciones (queries.selections).
export function SelectionChip({ prospect, selections }) {
  const { t, i18n } = useTranslation();
  const selection = openedSelection(prospect, selections || []);
  if (!selection) return null;
  return <span className="prospect-chip prospect-chip--today">{t("selection.chip.opened", { ago: agoText(selection.last_opened_at, i18n.language) })}</span>;
}

// Perfil de compra (413): cómo piensa pagar, cuánto le autorizaron y qué tan pronto quiere comprar. Lo que no se capturó no se muestra.
export function ProfileChips({ prospect }) {
  const { t } = useTranslation();
  const amount = prospect.preapproved_amount;
  return (
    <>
      {prospect.credit_type && <span className="prospect-chip">{t(`prospects.profile.credits.${prospect.credit_type}`)}</span>}
      {amount != null && amount !== "" && (
        <span className="prospect-chip" title={t("prospects.profile.preapproved")}>
          {t("prospects.profile.upTo", { amount: numberFormat("es-MX", { style: "currency", currency: "MXN", maximumFractionDigits: 0 }).format(Number(amount)) })}
        </span>
      )}
      {prospect.purchase_urgency && (
        <span className={`prospect-chip${buysSoon(prospect) ? " prospect-chip--today" : ""}`}>{t(`prospects.profile.urgencies.${prospect.purchase_urgency}`)}</span>
      )}
    </>
  );
}

// Calificación automática (lib/prospectScore.js): caliente, tibio o frío; al pasar el cursor (o con el dedo mantenido) explica por qué.
const SCORE_ICON = { hot: "🔥", warm: "🌤️", cold: "❄️" };
export function ScoreChip({ score }) {
  const { t } = useTranslation();
  if (!score) return null;
  const why = score.reasons
    .slice()
    .sort((a, b) => Math.abs(b.points) - Math.abs(a.points))
    .map((r) => `${r.points > 0 ? "+" : ""}${r.points} ${t(`prospectScore.reasons.${r.key}`, { defaultValue: r.key })}`)
    .join("\n");
  return (
    <span className={`prospect-chip prospect-score prospect-score--${score.level}`} title={`${t("prospectScore.title", { score: score.score })}\n${why}`}>
      <span aria-hidden="true">{SCORE_ICON[score.level]}</span> {t(`prospectScore.levels.${score.level}`)}
    </span>
  );
}

// Secuencia de seguimiento sugerida (lib/prospectSequence.js): qué paso toca y, si ya toca, el mensaje listo en WhatsApp.
// No manda nada solo; al abrir WhatsApp se ofrece registrar el contacto (eso es lo que avanza la secuencia).
export function SequenceBlock({ prospect, sequence, whatsappUrl, propertyTitle, advisorName, onWrite }) {
  const { t, i18n } = useTranslation();
  if (!sequence) return null;
  if (sequence.state === "finished") {
    return (
      <div className="prospect-sequence">
        <span className="prospect-chip">{t("sequence.finished")}</span>
      </div>
    );
  }
  const when =
    sequence.state === "due"
      ? sequence.daysLate > 0
        ? t("sequence.late", { count: sequence.daysLate })
        : t("sequence.today")
      : t("sequence.on", { date: new Date(`${sequence.dueOn}T00:00:00`).toLocaleDateString(i18n.language === "en" ? "en-US" : "es-MX", { day: "numeric", month: "short" }) });
  const text = sequenceMessage(t, sequence.step, { name: prospect.name, propertyTitle, advisorName });
  return (
    <div className="prospect-sequence">
      <span className={`prospect-chip${sequence.state === "due" ? " prospect-chip--today" : ""}`}>
        {t("sequence.step", { n: sequence.index + 1, total: sequence.total })} · {when}
      </span>
      {sequence.state === "due" && whatsappUrl && (
        <a className="btn btn-outline btn-sm" target="_blank" rel="noopener noreferrer" href={`${whatsappUrl}?text=${encodeURIComponent(text)}`} onClick={() => onWrite?.("whatsapp")}>
          {t("sequence.write", { step: t(`sequence.stepName.${sequence.step.key}`) })}
        </a>
      )}
    </div>
  );
}
