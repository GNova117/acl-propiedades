import { useEffect } from "react";

// 897: al llegar desde la búsqueda a una lista, baja hasta el renglón que dice lo buscado y lo marca un momento.
const WAIT_MS = 5000;

export function findRow(root, text) {
  const wanted = String(text || "").trim().toLowerCase();
  if (!wanted || wanted === "—") return null;
  return [...root.querySelectorAll("tbody tr, li, article")].find((node) => node.textContent.toLowerCase().includes(wanted)) || null;
}

export function useFocusText(ref, text, key) {
  useEffect(() => {
    const root = ref.current;
    if (!root || !text) return undefined;
    let observer;
    let timer;
    const tryFocus = () => {
      const row = findRow(root, text);
      if (!row) return false;
      row.scrollIntoView({ block: "center" });
      row.classList.add("admin-found");
      return true;
    };
    if (!tryFocus()) {
      observer = new MutationObserver(() => tryFocus() && observer.disconnect());
      observer.observe(root, { childList: true, subtree: true });
      timer = setTimeout(() => observer.disconnect(), WAIT_MS);
    }
    return () => {
      observer?.disconnect();
      clearTimeout(timer);
    };
  }, [ref, text, key]);
}
