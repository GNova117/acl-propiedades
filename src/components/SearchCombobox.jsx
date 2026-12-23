import { useEffect, useId, useMemo, useRef, useState } from "react";
import "./ZoneCombobox.css";
import "./SearchCombobox.css";

// Campo para elegir un elemento de una lista larga escribiendo (una propiedad, un cliente) en vez de recorrer un <select>
// con todo. Se ve como el selector de zona (ZoneCombobox): la lista sale debajo del campo y se maneja con teclado
// (↑ ↓ Enter Esc). Lo propio de cada lista llega por props: `filter(items, texto)` da las opciones en orden,
// `getLabel(item)` el nombre que se ve en el campo y `renderMeta(item)` el segundo renglón de cada opción.
// `value` es el id elegido ("" si ninguno); al escribir encima de uno elegido se suelta, para que el formulario no guarde
// algo distinto de lo que dice el campo.
export default function SearchCombobox({ id, value, onChange, items, filter, getLabel, renderMeta, listLabel, emptyText, placeholder, className = "" }) {
  const listId = useId();
  const boxRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  // Lo que se está escribiendo, junto con el elemento que había entonces (siempre ninguno: escribir lo suelta). Si después
  // el valor cambia desde fuera (p. ej. al tocar una cita de hoy), lo escrito ya no aplica y el campo muestra el nuevo.
  const [draft, setDraft] = useState(null); // { text, value }
  const typed = draft && draft.value === (value || "") ? draft.text : null;
  const selected = useMemo(() => (value ? (items || []).find((item) => item.id === value) || null : null), [items, value]);
  const text = typed ?? (selected ? getLabel(selected) : "");
  const options = useMemo(() => filter(items || [], typed ?? ""), [filter, items, typed]);

  const choose = (item) => {
    onChange(item.id);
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

  return (
    <div
      className={`zone-combobox search-combobox ${className}`.trim()}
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
        <ul className="zone-combobox__list search-combobox__list" id={listId} role="listbox" tabIndex={-1} aria-label={listLabel}>
          {options.length === 0 && <li className="search-combobox__empty">{emptyText}</li>}
          {options.map((item, i) => {
            const meta = renderMeta ? renderMeta(item) : null;
            return (
              <li
                key={item.id}
                id={optionId(i)}
                role="option"
                aria-selected={i === active || item.id === value}
                className={i === active ? "is-active" : undefined}
                // pointerdown con preventDefault deja el foco en el campo (si no, la lista se cerraría antes de elegir); se
                // elige con el clic, que no llega cuando el dedo solo desliza la lista para ver más.
                onPointerDown={(e) => e.preventDefault()}
                onClick={() => choose(item)}
              >
                <span className="search-combobox__label">{getLabel(item)}</span>
                {meta && <span className="search-combobox__meta">{meta}</span>}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
