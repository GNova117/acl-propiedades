import { useMemo, useSyncExternalStore } from "react";
import { getOfficeVersion, subscribeOffice } from "./office";
import { localBusinessJsonLd } from "./structuredData";
import { siteOrigin } from "./site";

// Negocio local para las páginas donde Google busca los datos de contacto (inicio, nosotros, contacto).
export default function useBusinessJsonLd() {
  const officeVersion = useSyncExternalStore(subscribeOffice, getOfficeVersion, getOfficeVersion); // 456: cambia con los datos de la oficina
  return useMemo(
    () => localBusinessJsonLd({ siteUrl: siteOrigin(), socials: [import.meta.env.VITE_LINKEDIN_URL, import.meta.env.VITE_INSTAGRAM_URL] }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [officeVersion],
  );
}
