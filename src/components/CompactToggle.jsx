import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

const KEY = "acl:vista-compacta";
const read = () => {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
};

// 912: «Vista compacta» del panel: listas más apretadas para ver más de un vistazo. Se recuerda en este dispositivo.
export default function CompactToggle() {
  const { t } = useTranslation();
  const [on, setOn] = useState(read);
  useEffect(() => {
    document.documentElement.classList.toggle("admin-compact", on);
    try {
      localStorage.setItem(KEY, on ? "1" : "0");
    } catch {
      // Sin almacenamiento: dura mientras la pantalla siga abierta.
    }
    return () => document.documentElement.classList.remove("admin-compact");
  }, [on]);
  return (
    <button type="button" className="btn btn-outline btn-sm compact-toggle" aria-pressed={on} onClick={() => setOn((v) => !v)}>
      {t("admin.compactView")}
    </button>
  );
}
