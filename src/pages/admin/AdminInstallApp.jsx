import { useMemo } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import Seo from "../../components/Seo";
import Logo from "../../components/Logo";
import { useAuth } from "../../context/useAuth.js";
import { GUIDES, guideFor, isPhone } from "../../lib/installGuide";
import { qrCanvas, qrMatrix } from "../../lib/propertyQr";
import { useInstallPrompt } from "../../lib/useInstallPrompt";
import "./AdminInstallApp.css";

// /admin/descargar: instalar el CRM («ACL CRM») en la computadora o en el teléfono. Se abre sin iniciar sesión, para poder mandarle
// el enlace a un asesor nuevo; no muestra ningún dato. Donde el navegador lo permite hay un botón que instala; donde no (iPhone,
// Safari, Firefox), los pasos. Va bajo /admin para que el manifiesto enlazado sea el del CRM y no el de la app pública.
export default function AdminInstallApp() {
  const { t } = useTranslation();
  const { isAuthenticated } = useAuth();
  const { canPrompt, installed, install } = useInstallPrompt();
  const here = guideFor();
  const phone = isPhone(here);
  const url = `${window.location.origin}/admin/descargar`;
  const qr = useMemo(() => (phone ? "" : qrCanvas(qrMatrix(url), { scale: 6 }).toDataURL("image/png")), [phone, url]);

  const steps = (guide) => (
    <ol className="install-app__steps">
      {t(`crmApp.guides.${guide}.steps`, { returnObjects: true }).map((step) => (
        <li key={step}>{step}</li>
      ))}
    </ol>
  );

  return (
    <main className="install-app">
      <Seo title={t("crmApp.title")} noindex />
      <div className="install-app__card card">
        <Logo size="lg" />
        <h1>{t("crmApp.title")}</h1>
        <p className="install-app__lead">{t("crmApp.lead")}</p>

        <div className={`install-app__grid${phone ? " install-app__grid--phone" : ""}`}>
          <section aria-labelledby="install-here">
            <h2 id="install-here">{t(phone ? "crmApp.thisPhone" : "crmApp.thisComputer")}</h2>
            {installed ? (
              <p role="status">{t("crmApp.installed")}</p>
            ) : canPrompt ? (
              <>
                <button type="button" className="btn btn-primary" onClick={install}>
                  {t("crmApp.installNow")}
                </button>
                <p className="form-hint">{t("crmApp.installNowHint")}</p>
              </>
            ) : (
              steps(here)
            )}
          </section>
          {!phone && (
            <section aria-labelledby="install-phone">
              <h2 id="install-phone">{t("crmApp.onPhone")}</h2>
              <img className="install-app__qr" src={qr} alt={t("crmApp.qrAlt")} width="180" height="180" />
              <p className="form-hint">{t("crmApp.qrHint")}</p>
            </section>
          )}
        </div>

        <section aria-labelledby="install-others">
          <h2 id="install-others">{t("crmApp.allDevices")}</h2>
          {GUIDES.map((guide) => (
            <details key={guide} className="install-app__guide">
              <summary>{t(`crmApp.guides.${guide}.title`)}</summary>
              {steps(guide)}
            </details>
          ))}
        </section>

        <p className="form-hint">{t("crmApp.note")}</p>
        <Link to={isAuthenticated ? "/admin" : "/admin/login"} className="btn btn-outline">
          {t(isAuthenticated ? "crmApp.openCrm" : "crmApp.signIn")}
        </Link>
      </div>
    </main>
  );
}
