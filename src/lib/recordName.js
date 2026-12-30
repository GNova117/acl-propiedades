import { useEffect, useSyncExternalStore } from "react";

// 890 y 891: el nombre del registro que se está viendo, para la pestaña del navegador y la línea «Volver a…».
let current = "";
const listeners = new Set();
const set = (next) => {
  current = next;
  listeners.forEach((listener) => listener());
};
const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export function useRecordName(name) {
  const text = String(name || "").trim();
  useEffect(() => {
    if (!text) return undefined;
    set(text);
    return () => set("");
  }, [text]);
}

export const useCurrentRecordName = () => useSyncExternalStore(subscribe, () => current, () => current);
