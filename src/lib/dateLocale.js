import i18n from "../i18n";

// 908: las fechas del panel salen en el idioma que se esté usando.
export const dateLocale = () => (i18n.language?.startsWith("en") ? "en-US" : "es-MX");
