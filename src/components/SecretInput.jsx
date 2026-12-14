import { useTranslation } from "react-i18next";
import { NO_AUTOFILL_PROPS } from "../lib/noAutofill";
import "./SecretInput.css";

// Campo para la contraseña del portal de crédito de un CLIENTE (INFONAVIT/FOVISSSTE/banco). No es un <input type="password">
// a propósito: con ese tipo el navegador cree que es un inicio de sesión y ofrece (y hasta rellena) las contraseñas guardadas
// de ACL —las del propio asesor— dentro del expediente del cliente. Aquí es un campo de texto que se tapa con puntos
// (-webkit-text-security, que tienen Chrome, Edge, Safari y Firefox reciente) y que los administradores de contraseñas ignoran.
// En un navegador sin esa propiedad se usa type="password" con autoComplete="new-password", que al menos no rellena nada.
//
// `revealed` lo controla quien lo usa (el botón 👁 puede necesitar pedir la contraseña guardada antes de mostrarla).
const MASK_SUPPORTED = typeof CSS !== "undefined" && typeof CSS.supports === "function" && CSS.supports("-webkit-text-security", "disc");

export default function SecretInput({ id, value, onChange, revealed, onToggle, busy = false, toggleDisabled = false, placeholder, ...rest }) {
  const { t } = useTranslation();
  const label = t(revealed ? "clients.hidePassword" : "clients.showPassword");
  const inputProps = revealed
    ? { type: "text", ...NO_AUTOFILL_PROPS }
    : MASK_SUPPORTED
      ? { type: "text", className: "secret-input__masked", ...NO_AUTOFILL_PROPS }
      : { type: "password", ...NO_AUTOFILL_PROPS, autoComplete: "new-password" };
  return (
    <div className="secret-input">
      <input
        id={id}
        value={value ?? ""}
        onChange={onChange}
        placeholder={placeholder}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        {...inputProps}
        {...rest}
      />
      <button type="button" className="btn btn-outline btn-sm" onClick={onToggle} aria-pressed={revealed} aria-label={label} title={label} disabled={busy || toggleDisabled}>
        {busy ? <span className="spinner" /> : <span aria-hidden="true">{revealed ? "🙈" : "👁"}</span>}
      </button>
    </div>
  );
}
