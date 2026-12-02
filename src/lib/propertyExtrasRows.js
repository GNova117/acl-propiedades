import { formatMXN, formatArea } from "./format";

// «Más datos» de la ficha pública (migración 0131): solo se muestra lo que tiene la propiedad. Los sí/no solo salen si se contestaron
// (un «No tiene elevador» es un dato; un vacío no).
const yesNo = (t, value) => (value === true ? t("propertyExtras.yes") : value === false ? t("propertyExtras.no") : null);
const has = (value) => value !== null && value !== undefined && value !== "";

export function extraDetailRows(property, t, language = "es") {
  const date = property.available_from
    ? new Date(`${property.available_from}T12:00:00`).toLocaleDateString(language === "en" ? "en-US" : "es-MX", { day: "numeric", month: "long", year: "numeric" })
    : null;
  const rows = [
    [t("propertyExtras.landM2"), has(property.land_m2) ? formatArea(property.land_m2) : null],
    [t("propertyExtras.builtM2"), has(property.built_m2) ? formatArea(property.built_m2) : null],
    [t("propertyExtras.lotFront"), has(property.lot_front_m) ? `${property.lot_front_m} m` : null],
    [t("propertyExtras.lotDepth"), has(property.lot_depth_m) ? `${property.lot_depth_m} m` : null],
    [t("propertyExtras.zoning"), property.zoning],
    [t("propertyExtras.topography"), property.topography],
    [t("propertyExtras.maintenanceFee"), has(property.maintenance_fee) ? formatMXN(property.maintenance_fee) : null],
    [t("propertyExtras.gatedShort"), property.gated_community ? t("propertyExtras.yes") : null],
    [t("propertyExtras.floor"), has(property.floor_number) ? property.floor_number : null],
    [t("propertyExtras.elevator"), yesNo(t, property.has_elevator)],
    [t("propertyExtras.parkingAssignmentShort"), property.parking_assignment],
    [t("propertyExtras.powerKva"), has(property.power_kva) ? `${property.power_kva} kVA` : null],
    [t("propertyExtras.industrialPark"), property.industrial_park],
    [t("propertyExtras.highwayKm"), has(property.highway_distance_km) ? `${property.highway_distance_km} km` : null],
    [t("propertyExtras.customsKm"), has(property.customs_distance_km) ? `${property.customs_distance_km} km` : null],
    [t("propertyExtras.rentDeposit"), has(property.rent_deposit) ? formatMXN(property.rent_deposit) : null],
    [t("propertyExtras.minLease"), has(property.min_lease_months) ? property.min_lease_months : null],
    [t("propertyExtras.availableFrom"), date],
    [t("propertyExtras.pets"), yesNo(t, property.pets_allowed)],
    [t("propertyExtras.furnished"), yesNo(t, property.furnished)],
  ];
  return rows.filter(([, value]) => has(value));
}
