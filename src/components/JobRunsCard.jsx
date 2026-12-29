import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { db } from "../lib/dataStore";
import { JOBS } from "../lib/jobRuns";

// 1217: cuándo funcionó por última vez cada envío automático. Sin correr el SQL (o en el modo demo) no sale nada.
export default function JobRunsCard() {
  const { t, i18n } = useTranslation();
  const [runs, setRuns] = useState(null);

  useEffect(() => {
    let active = true;
    Promise.resolve(db.getJobRuns())
      .then((data) => active && setRuns(data))
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  if (!runs) return null;
  const byJob = new Map(runs.map((r) => [r.job, r.last_ok_at]));
  const when = (iso) => new Date(iso).toLocaleString(i18n.language?.startsWith("en") ? "en-US" : "es-MX", { dateStyle: "medium", timeStyle: "short" });

  return (
    <div className="card" style={{ padding: "1.25rem", marginBottom: "1.5rem" }} data-testid="job-runs">
      <h2 className="profiling-section-title">{t("jobRuns.title")}</h2>
      <p className="form-hint">{t("jobRuns.hint")}</p>
      <ul>
        {JOBS.map((job) => (
          <li key={job}>
            <strong>{t(`jobRuns.jobs.${job}`)}</strong>: {byJob.has(job) ? when(byJob.get(job)) : t("jobRuns.never")}
          </li>
        ))}
      </ul>
    </div>
  );
}
