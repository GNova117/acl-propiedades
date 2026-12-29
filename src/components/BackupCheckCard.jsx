import { useState } from "react";
import { useTranslation } from "react-i18next";
import { inspectBackup } from "../lib/backupCrypto";

// 1191: «Revisar un respaldo»: abre el archivo en este aparato (no se sube a ningún lado) y cuenta lo que trae.
export default function BackupCheckCard() {
  const { t } = useTranslation();
  const [file, setFile] = useState(null);
  const [password, setPassword] = useState("");
  const [report, setReport] = useState(null);
  const [error, setError] = useState("");

  const check = async (e) => {
    e.preventDefault();
    setReport(null);
    setError("");
    try {
      setReport(await inspectBackup(await file.text(), password));
    } catch (err) {
      setError(t(`backup.check.errors.${err.code || "not_backup"}`));
    }
  };

  return (
    <form className="card" style={{ padding: "1.25rem", marginBottom: "1.5rem" }} onSubmit={check}>
      <h2 className="mt-0">{t("backup.check.title")}</h2>
      <p className="form-hint">{t("backup.check.hint")}</p>
      <div className="form-field">
        <label htmlFor="backup-check-file">{t("backup.check.file")}</label>
        <input id="backup-check-file" type="file" accept=".json,application/json" onChange={(e) => setFile(e.target.files?.[0] || null)} />
      </div>
      <div className="form-field">
        <label htmlFor="backup-check-password">{t("backup.password")}</label>
        <input id="backup-check-password" type="password" autoComplete="off" value={password} onChange={(e) => setPassword(e.target.value)} />
      </div>
      <button type="submit" className="btn btn-outline btn-sm" disabled={!file}>
        {t("backup.check.button")}
      </button>
      {error && <p className="form-error" role="alert">{error}</p>}
      {report && (
        <div role="status" data-testid="backup-report">
          <p className="mt-3">
            {t("backup.check.ok", { date: new Date(report.created_at).toLocaleString("es-MX"), rows: report.rows, tables: Object.keys(report.counts).length })}
          </p>
          {report.errors.length > 0 && <p className="form-error">{t("backup.partial", { tables: report.errors.join(", ") })}</p>}
          <ul className="form-hint">
            {Object.entries(report.counts)
              .filter(([, n]) => n > 0)
              .map(([name, n]) => (
                <li key={name}>
                  {name}: {n}
                </li>
              ))}
          </ul>
        </div>
      )}
    </form>
  );
}
