import { useSyncExternalStore } from "react";
import { useLocation } from "react-router-dom";
import { installStatus, installStore, isStandalone } from "./installPrompt";

// { canPrompt, installed, install }: si el navegador puede instalar YA la app de esta zona, si ya se está usando (o se acaba de
// instalar) y la función que abre su ventana de instalar.
export function useInstallPrompt() {
  const { pathname } = useLocation();
  const state = useSyncExternalStore(installStore.subscribe, installStore.getState);
  const { canPrompt, justInstalled } = installStatus(state, pathname);
  return { canPrompt, installed: justInstalled || isStandalone(), install: installStore.install };
}
