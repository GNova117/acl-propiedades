import { useTranslation } from "react-i18next";
import { filterClients } from "../lib/clientPicker";
import SearchCombobox from "./SearchCombobox";

// Elegir el cliente de una cita escribiendo su nombre, teléfono o correo (ver lib/clientPicker.js).
export default function ClientCombobox({ id, value, onChange, clients, placeholder }) {
  const { t } = useTranslation();
  return (
    <SearchCombobox
      id={id}
      value={value}
      onChange={onChange}
      items={clients}
      filter={filterClients}
      getLabel={(c) => c.name || ""}
      renderMeta={(c) => [c.phone, c.email].filter(Boolean).join(" · ") || null}
      listLabel={t("agenda.clientList")}
      emptyText={t("agenda.noClientMatch")}
      placeholder={placeholder}
      className="client-combobox"
    />
  );
}
