import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";

// 905: la misma pieza para subir archivos en todos lados: botón en el idioma del sitio y arrastrar y soltar. El <input> original
// (con su onChange) va como hijo; aquí solo se esconde a la vista y se le entregan los archivos que se sueltan.
export default function FileDrop({ children }) {
  const { t } = useTranslation();
  const box = useRef(null);
  const [names, setNames] = useState("");
  const [over, setOver] = useState(false);
  const input = () => box.current?.querySelector('input[type="file"]');

  const onDrop = (event) => {
    event.preventDefault();
    setOver(false);
    const field = input();
    if (!field || field.disabled || !event.dataTransfer.files.length) return;
    const transfer = new DataTransfer();
    [...event.dataTransfer.files].slice(0, field.multiple ? undefined : 1).forEach((file) => transfer.items.add(file));
    field.files = transfer.files;
    field.dispatchEvent(new Event("change", { bubbles: true }));
  };

  return (
    <div
      ref={box}
      className={`file-drop${over ? " is-over" : ""}`}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={onDrop}
      onChange={(e) => setNames([...(e.target.files || [])].map((file) => file.name).join(", "))}
    >
      <button type="button" className="btn btn-outline btn-sm" onClick={() => input()?.click()}>
        {t("fileDrop.choose")}
      </button>
      <span className="file-drop__names">{names || t("fileDrop.hint")}</span>
      {children}
    </div>
  );
}
