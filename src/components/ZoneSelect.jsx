import { useId, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { groupZonesByCity, zoneDisplayName } from "../lib/zones";
import { matchesZoneQuery } from "../lib/zoneSearch";
import "./ZoneSelect.css";

// Lista de zonas con buscador encima. Con más de mil colonias, bajar por la lista era lento: lo escrito en el buscador deja en la
// lista solo las que coinciden (sin importar acentos ni el orden de las palabras: «rosita torreon»), y Enter elige la primera.
// La lista sigue siendo un <select> normal (el selector nativo del teléfono, con las colonias agrupadas por ciudad), así que
// quien prefiera bajar por ella lo hace igual. La zona elegida nunca desaparece de la lista aunque no coincida con lo escrito.
// `valueKey`: lo que guarda el formulario ("name" o "id"). `onChange` recibe el evento del <select> (o uno con la misma forma
// cuando se elige con Enter). `emptyLabel`: la primera opción vacía (p. ej. «—» o «Cualquiera»); `extraOptions`: opciones
// sueltas antes de las zonas ({ value, label }), como una zona guardada que ya no existe.
export default function ZoneSelect({
  id,
  name,
  value,
  onChange,
  zones,
  valueKey = "name",
  emptyLabel = null,
  extraOptions = [],
  grouped = true,
  disabled = false,
  clearOnPick = false,
}) {
  const { t } = useTranslation();
  const hintId = useId();
  const [query, setQuery] = useState("");
  const list = useMemo(() => (zones || []).filter((z) => z && z.name), [zones]);
  const keyOf = (zone) => String(zone[valueKey]);
  const selectedKey = String(value ?? "");

  const matches = useMemo(() => (query.trim() ? list.filter((z) => matchesZoneQuery(z.name, query)) : list), [list, query]);
  // La elegida se queda en la lista aunque no coincida: un <select> sin su opción elegida mostraría otra.
  const shown = useMemo(() => {
    const selected = list.find((z) => String(z[valueKey]) === selectedKey);
    return selected && !matches.includes(selected) ? [selected, ...matches] : matches;
  }, [list, matches, selectedKey, valueKey]);

  const pick = (zone) => {
    onChange({ target: { name, value: keyOf(zone), type: "select-one" } });
    if (clearOnPick) setQuery("");
  };

  const onKeyDown = (e) => {
    if (e.key === "Enter") {
      e.preventDefault(); // buscar no debe enviar el formulario
      if (matches[0]) pick(matches[0]);
    } else if (e.key === "Escape" && query) {
      e.preventDefault();
      setQuery("");
    }
  };

  const searching = query.trim() !== "";
  const option = (zone, label) => (
    <option key={zone.id ?? zone.name} value={keyOf(zone)}>
      {label}
    </option>
  );

  return (
    <div className="zone-select">
      <input
        type="search"
        className="zone-select__search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={onKeyDown}
        placeholder={t("zones.search")}
        aria-label={t("zones.searchLabel")}
        aria-controls={id}
        aria-describedby={searching ? hintId : undefined}
        autoComplete="off"
        disabled={disabled}
      />
      <select id={id} name={name} value={value ?? ""} onChange={onChange} disabled={disabled}>
        {emptyLabel !== null && <option value="">{emptyLabel}</option>}
        {extraOptions.map((o) => (
          <option key={`extra-${o.value}`} value={o.value}>
            {o.label}
          </option>
        ))}
        {grouped
          ? groupZonesByCity(shown).map(({ city, zones: groupZones }) => (
              <optgroup key={city ?? "other"} label={city ?? t("zones.otherZones")}>
                {groupZones.map((zone) => option(zone, zoneDisplayName(zone)))}
              </optgroup>
            ))
          : shown.map((zone) => option(zone, zoneDisplayName(zone)))}
        {searching && matches.length === 0 && (
          <option value="__none__" disabled>
            {t("zones.noMatches", { query: query.trim() })}
          </option>
        )}
      </select>
      {searching && (
        <span id={hintId} className="zone-select__hint" aria-live="polite">
          {matches.length === 0 ? t("zones.noMatches", { query: query.trim() }) : t("zones.matchCount", { count: matches.length })}
        </span>
      )}
    </div>
  );
}
