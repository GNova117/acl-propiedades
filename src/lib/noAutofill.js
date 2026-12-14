// Atributos para que ni el navegador ni los administradores de contraseñas (1Password, LastPass, Bitwarden, Dashlane)
// rellenen u ofrezcan datos guardados en un campo: en el expediente de un cliente se capturan SUS datos, no los del asesor
// que tiene la sesión abierta (el navegador llegaba a ofrecer las contraseñas guardadas de ACL dentro del formulario).
export const NO_AUTOFILL_PROPS = {
  autoComplete: "off",
  "data-1p-ignore": "true",
  "data-lpignore": "true",
  "data-bwignore": "true",
  "data-form-type": "other",
};
