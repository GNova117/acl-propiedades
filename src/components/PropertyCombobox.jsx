import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { filterVisitProperties, propertyLabel } from "../lib/visitPropertyPicker";
import "./ZoneCombobox.css";
import "./PropertyCombobox.css";

// Elegir una propiedad escribiendo su código, título, colonia o dirección (ver lib/visitPropertyPicker.js). Antes era un
// <select> con todo el inventario: en el teléfono había que recorrer la lista entera para dar con la casa de la visita.
// Se ve como el selector de zona (ZoneCombobox): la lista sale debajo del campo, se maneja con teclado (↑ ↓ Enter Esc) y
// las propiedades del asesor salen primero, marcadas como «Tuya».
// `value` es el id de la propiedad elegida ("" si ninguna); al escribir encima de una elegida se suelta, para que el
// formulario no guarde una propiedad distinta de la que dice el campo.
export default function PropertyCombobox({ id, value, onChange, properties, advisorId = null, placeholder }) {
  const { t } = useTranslation();
  const listId = useId();
  const boxRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  // Lo que se está escribiendo, junto con la propiedad que había entonces (siempre ninguna: escribir la suelta). Si después
  // la propiedad cambia desde fuera (p. ej. al tocar una cita de hoy), lo escrito ya no aplica y el campo muestra la nueva.
  const [draft, setDraft] = useState(null); // { text, value }
  const typed = draft && draft.value === (value || "") ? draft.text : null;
  const selected = useMemo(() => (value ? (properties || []).find((p) => p.id === value) || null : null), [properties, value]);
  const text = typed ?? (selected ? propertyLabel(selected) : "");
  const options = useMemo(() => filterVisitProperties(properties, typed ?? "", { advisorId }), [properties, typed, advisorId]);

  const choose = (property) => {
    onChange(property.id);
    setDraft(null);
    setOpen(false);
    setActive(-1);
  };

  // Cierra al tocar fuera.
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (boxRef.current && !boxRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open]);

  const onKeyDown = (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActive((i) => (options.length === 0 ? -1 : (i + 1) % options.length));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setOpen(true);
      setActive((i) => (options.length === 0 ? -1 : i <= 0 ? options.length - 1 : i - 1));
    } else if (e.key === "Enter" && open) {
      // Elegir no debe enviar el formulario. Con una sola coincidencia, Enter la elige aunque no se haya marcado.
      const pick = active >= 0 ? options[active] : options.length === 1 ? options[0] : null;
      if (pick) {
        e.preventDefault();
        choose(pick);
      }
    } else if (e.key === "Escape" && open) {
      e.preventDefault();
      setOpen(false);
    }
  };

  const optionId = (i) => `${listId}-opt-${i}`;
  const showList = open && (options.length > 0 || Boolean(typed));
  const isOwn = (p) => Boolean(advisorId) && (p.advisor_ids || []).includes(advisorId);

  return (
    <div
      className="zone-combobox property-combobox"
      ref={boxRef}
      onBlur={(e) => {
        if (!boxRef.current?.contains(e.relatedTarget)) {
          setOpen(false);
          setActive(-1);
        }
      }}
    >
      <input
        id={id}
        type="text"
        role="combobox"
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={showList && active >= 0 ? optionId(active) : undefined}
        autoComplete="off"
        enterKeyHint="search"
        value={text}
        placeholder={placeholder}
        onChange={(e) => {
          setDraft({ text: e.target.value, value: "" });
          if (value) onChange("");
          setOpen(true);
          setActive(-1);
        }}
        // Al entrar al campo se selecciona lo escrito: así se teclea encima sin tener que borrar.
        onFocus={(e) => {
          e.target.select();
          setOpen(true);
        }}
        onKeyDown={onKeyDown}
      />
      {showList && (
        <ul className="zone-combobox__list property-combobox__list" id={listId} role="listbox" tabIndex={-1} aria-label={t("visits.form.propertyList")}>
          {options.length === 0 && <li className="property-combobox__empty">{t("visits.form.noPropertyMatch")}</li>}
          {options.map((p, i) => (
            <li
              key={p.id}
              id={optionId(i)}
              role="option"
              aria-selected={i === active || p.id === value}
              className={i === active ? "is-active" : undefined}
              // pointerdown con preventDefault deja el foco en el campo (si no, la lista se cerraría antes de elegir); se elige
              // con el clic, que no llega cuando el dedo solo desliza la lista para ver más.
              onPointerDown={(e) => e.preventDefault()}
              onClick={() => choose(p)}
            >
              <span className="property-combobox__label">{propertyLabel(p)}</span>
              {(p.zone || isOwn(p)) && (
                <span className="property-combobox__meta">
                  {p.zone}
                  {isOwn(p) && <span className="property-combobox__own">{t("visits.form.ownProperty")}</span>}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
