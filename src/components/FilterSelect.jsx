import { Children, isValidElement, useState } from "react";
import { useTranslation } from "react-i18next";
import { stripAccents } from "../lib/propertySearch";

const SEARCH_FROM = 9;
const textOf = (node) => (isValidElement(node) ? textOf(node.props.children) : Array.isArray(node) ? node.map(textOf).join("") : node == null || node === false ? "" : String(node));

// 913: una lista larga de casas o clientes con un campo para buscar arriba. Sigue siendo un <select> normal (mismo id y mismas
// opciones como hijos); al escribir solo quedan las que coinciden, más la elegida y la opción vacía.
export default function FilterSelect({ children, value, ...props }) {
  const { t } = useTranslation();
  const [query, setQuery] = useState("");
  const options = Children.toArray(children).filter(isValidElement);
  const needle = stripAccents(query.trim()).toLowerCase();
  const shown = needle
    ? options.filter((o) => !o.props.value || o.props.value === value || stripAccents(textOf(o.props.children)).toLowerCase().includes(needle))
    : options;
  return (
    <>
      {options.length >= SEARCH_FROM && (
        <input type="search" className="filter-select__search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("common.typeToFilter")} aria-label={t("common.typeToFilter")} />
      )}
      <select value={value} {...props}>
        {shown}
      </select>
    </>
  );
}
