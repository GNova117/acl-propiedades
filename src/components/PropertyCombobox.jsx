import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { filterVisitProperties, propertyLabel } from "../lib/visitPropertyPicker";
import SearchCombobox from "./SearchCombobox";

// Elegir una propiedad escribiendo su código, título, colonia o dirección (ver lib/visitPropertyPicker.js), en «Registrar
// visita» y en la cita de la Agenda. Antes era un <select> con todo el inventario: en el teléfono había que recorrer la
// lista entera para dar con la casa. Las propiedades del asesor salen primero, marcadas como «Tuya».
export default function PropertyCombobox({ id, value, onChange, properties, advisorId = null, placeholder }) {
  const { t } = useTranslation();
  const filter = useCallback((list, query) => filterVisitProperties(list, query, { advisorId }), [advisorId]);
  const isOwn = (p) => Boolean(advisorId) && (p.advisor_ids || []).includes(advisorId);
  return (
    <SearchCombobox
      id={id}
      value={value}
      onChange={onChange}
      items={properties}
      filter={filter}
      getLabel={propertyLabel}
      renderMeta={(p) =>
        p.zone || isOwn(p) ? (
          <>
            {p.zone}
            {isOwn(p) && <span className="search-combobox__own">{t("visits.form.ownProperty")}</span>}
          </>
        ) : null
      }
      listLabel={t("visits.form.propertyList")}
      emptyText={t("visits.form.noPropertyMatch")}
      placeholder={placeholder}
      className="property-combobox"
    />
  );
}
