import { useEffect } from "react";

// 899: en el teléfono, las tablas del panel que no tenían versión propia se ven como tarjetas. A cada celda se le anota el nombre de
// su columna y admin.css hace el resto.
export function labelTable(table) {
  const headers = [...table.querySelectorAll("thead th")].map((th) => th.textContent.replace(/[▲▼↕]/g, "").trim());
  if (headers.length === 0) return;
  table.classList.add("admin-table--stack");
  for (const row of table.querySelectorAll("tbody tr")) {
    [...row.children].forEach((cell, index) => {
      const label = cell.colSpan > 1 ? "" : headers[index] || "";
      if (cell.getAttribute("data-label") !== label) cell.setAttribute("data-label", label);
    });
  }
}

export function useStackedTables(ref) {
  useEffect(() => {
    const root = ref.current;
    if (!root) return undefined;
    const apply = () => root.querySelectorAll("table.admin-table:not(.admin-table--cards)").forEach(labelTable);
    apply();
    const observer = new MutationObserver(apply);
    observer.observe(root, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [ref]);
}
