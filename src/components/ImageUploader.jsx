import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import "./ImageUploader.css";
import { MAX_ALT, PHOTO_SPACES, imageKey } from "../lib/photoMeta";
import FileDrop from "./FileDrop";

// `showMain={false}`: galerías donde no hay una foto "principal" (p. ej. las fotos
// de un modelo de departamento), así que no se ofrece el botón de elegirla.
// `meta` + `onMetaChange(url, patch)` (opcionales, 256/468): descripción y espacio de cada foto YA guardada (las nuevas se describen después de
// guardar la propiedad: su dirección todavía no existe).
export default function ImageUploader({ existingImages, files, mainIndex, onRemoveExisting, onAddFiles, onRemoveNew, onSetMain, onMoveExisting, onMoveNew, showMain = true, meta = null, onMetaChange = null, newMeta = null, onNewMetaChange = null }) {
  const { t } = useTranslation();
  const [previews, setPreviews] = useState([]);

  useEffect(() => {
    const urls = files.map((file) => URL.createObjectURL(file));
    setPreviews(urls);
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, [files]);

  const combined = useMemo(
    () => [
      ...existingImages.map((src, index) => ({ src, kind: "existing", index })),
      ...previews.map((src, index) => ({ src, kind: "new", index })),
    ],
    [existingImages, previews]
  );

  // Las nuevas todavía no tienen dirección: su descripción va ligada al archivo.
  const metaFor = (item) => (item.kind === "new" ? newMeta?.get(files[item.index]) : meta?.[imageKey(item.src)]) || {};
  const changeMeta = (item, patch) => (item.kind === "new" ? onNewMetaChange(files[item.index], patch) : onMetaChange(item.src, patch));

  const moveToStart = (item) => {
    const move = item.kind === "existing" ? onMoveExisting : onMoveNew;
    for (let i = item.index; i > 0; i -= 1) move(i, -1);
  };

  // Arrastrar una foto sobre otra del mismo grupo (ya guardadas o nuevas) la deja en ese lugar.
  const [dragged, setDragged] = useState(null);
  const dropOn = (target) => {
    if (!dragged || dragged.kind !== target.kind) return;
    const move = target.kind === "existing" ? onMoveExisting : onMoveNew;
    const step = Math.sign(target.index - dragged.index);
    for (let i = dragged.index; step && i !== target.index; i += step) move?.(i, step);
    setDragged(null);
  };

  const handleFileInput = (e) => {
    if (e.target.files?.length) {
      onAddFiles(Array.from(e.target.files));
      e.target.value = "";
    }
  };

  return (
    <div className="image-uploader">
      <label className="image-uploader__dropzone">
        <FileDrop><input type="file" accept="image/*" multiple onChange={handleFileInput} /></FileDrop>
        <span>{t("admin.uploadImages")}</span>
      </label>

      {combined.length > 0 && (
        <div className="image-uploader__grid">
          {combined.map((item, flatIndex) => (
            <div key={`${item.kind}-${item.index}`} draggable onDragStart={() => setDragged(item)} onDragOver={(e) => dragged && e.preventDefault()} onDrop={(e) => { if (dragged) { e.preventDefault(); dropOn(item); } }} onDragEnd={() => setDragged(null)} className={`image-uploader__item ${flatIndex === mainIndex ? "image-uploader__item--main" : ""}`}>
              <img src={item.src} alt="" />
              <button
                type="button"
                className="image-uploader__remove"
                onClick={() => (item.kind === "existing" ? onRemoveExisting(item.index) : onRemoveNew(item.index))}
                aria-label={t("a11y.removeImage")}
              >
                ×
              </button>
              {(item.kind === "existing" ? onMoveExisting : onMoveNew) && (
                <div className="image-uploader__order">
                  {/* 960: al principio de un toque, sin ir de una posición en una. */}
                  <button type="button" onClick={() => moveToStart(item)} aria-label={t("admin.moveImageFirst")} disabled={item.index === 0}>
                    ⏮
                  </button>
                  <button type="button" onClick={() => (item.kind === "existing" ? onMoveExisting : onMoveNew)(item.index, -1)} aria-label={t("admin.moveImageLeft")} disabled={item.index === 0}>
                    ◀
                  </button>
                  <button type="button" onClick={() => (item.kind === "existing" ? onMoveExisting : onMoveNew)(item.index, 1)} aria-label={t("admin.moveImageRight")} disabled={item.index === (item.kind === "existing" ? existingImages.length : files.length) - 1}>
                    ▶
                  </button>
                </div>
              )}
              {meta && onMetaChange && (item.kind === "existing" || onNewMetaChange) && (
                <div className="image-uploader__meta">
                  <select
                    aria-label={t("photoMeta.spaceOf", { n: flatIndex + 1 })}
                    value={metaFor(item).space || ""}
                    onChange={(e) => changeMeta(item, { space: e.target.value })}
                  >
                    <option value="">{t("photoMeta.noSpace")}</option>
                    {PHOTO_SPACES.map((space) => (
                      <option key={space} value={space}>{t(`photoMeta.spaces.${space}`)}</option>
                    ))}
                  </select>
                  <input
                    aria-label={t("photoMeta.altOf", { n: flatIndex + 1 })}
                    placeholder={t("photoMeta.altPlaceholder")}
                    maxLength={MAX_ALT}
                    value={metaFor(item).alt || ""}
                    onChange={(e) => changeMeta(item, { alt: e.target.value })}
                  />
                </div>
              )}
              {meta && !onNewMetaChange && item.kind === "new" && <span className="form-hint image-uploader__meta-hint">{t("photoMeta.saveFirst")}</span>}
              {showMain &&
                (flatIndex === mainIndex ? (
                  <span className="image-uploader__main-badge">★ {t("admin.mainImage")}</span>
                ) : (
                  <button type="button" className="image-uploader__main-btn" onClick={() => onSetMain(flatIndex)}>
                    {t("admin.setMain")}
                  </button>
                ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
