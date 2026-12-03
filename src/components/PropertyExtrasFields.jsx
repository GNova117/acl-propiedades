import { useTranslation } from "react-i18next";
import { CREDIT_TYPES } from "../lib/propertyExtras";

// Datos extra de la propiedad (migración 0133). Todo es opcional: lo que se deja vacío no se muestra en la ficha. Qué campos salen
// depende del tipo (terreno, departamento, nave) y de si es renta; el resto de la ficha técnica sigue en el formulario.
const number = (props) => ({ type: "number", min: "0", inputMode: "decimal", step: "any", ...props });

export default function PropertyExtrasFields({ form, setForm, handleChange, isNave = false }) {
  const { t } = useTranslation();
  const type = form.type;
  const isLand = type === "terreno";
  const isApartment = type === "departamento";
  const isHome = type === "casa" || isApartment;
  const isRent = form.operation_type === "renta";

  const numberField = (key, id, label, props = {}) => (
    <div className="form-field">
      <label htmlFor={id}>{label}</label>
      <input id={id} {...number(props)} value={form[key]} onChange={handleChange(key)} />
    </div>
  );
  const textField = (key, id, label) => (
    <div className="form-field">
      <label htmlFor={id}>{label}</label>
      <input id={id} value={form[key]} onChange={handleChange(key)} />
    </div>
  );
  const yesNo = (key, id, label) => (
    <div className="form-field">
      <label htmlFor={id}>{label}</label>
      <select id={id} value={form[key]} onChange={handleChange(key)}>
        <option value="">—</option>
        <option value="yes">{t("propertyExtras.yes")}</option>
        <option value="no">{t("propertyExtras.no")}</option>
      </select>
    </div>
  );
  const toggleCredit = (credit) =>
    setForm((prev) => ({
      ...prev,
      credit_types: prev.credit_types.includes(credit) ? prev.credit_types.filter((c) => c !== credit) : [...prev.credit_types, credit],
    }));

  return (
    <fieldset className="form-field property-extras" data-testid="property-extras">
      <legend>{t("propertyExtras.title")}</legend>
      <p className="form-hint">{t("propertyExtras.hint")}</p>

      {!isNave && (
        <div className="form-row">
          {(isLand || type === "casa") && numberField("land_m2", "p-land-m2", t("propertyExtras.landM2"))}
          {isHome && numberField("built_m2", "p-built-m2", t("propertyExtras.builtM2"))}
        </div>
      )}

      {isLand && (
        <>
          <div className="form-row">
            {numberField("lot_front_m", "p-lot-front", t("propertyExtras.lotFront"))}
            {numberField("lot_depth_m", "p-lot-depth", t("propertyExtras.lotDepth"))}
          </div>
          <div className="form-row">
            {textField("zoning", "p-zoning", t("propertyExtras.zoning"))}
            {textField("topography", "p-topography", t("propertyExtras.topography"))}
          </div>
        </>
      )}

      {isHome && (
        <>
          <div className="form-row">
            {numberField("maintenance_fee", "p-maintenance-fee", t("propertyExtras.maintenanceFee"))}
            <div className="form-field">
              <label htmlFor="p-gated">
                <input id="p-gated" type="checkbox" checked={form.gated_community} onChange={handleChange("gated_community")} /> {t("propertyExtras.gated")}
              </label>
            </div>
          </div>
        </>
      )}

      {isApartment && (
        <div className="form-row">
          {numberField("floor_number", "p-floor", t("propertyExtras.floor"), { step: "1" })}
          {yesNo("has_elevator", "p-elevator", t("propertyExtras.elevator"))}
          {textField("parking_assignment", "p-parking-assignment", t("propertyExtras.parkingAssignment"))}
        </div>
      )}

      {isNave && (
        <>
          <div className="form-row">
            {numberField("power_kva", "p-power-kva", t("propertyExtras.powerKva"))}
            {textField("industrial_park", "p-industrial-park", t("propertyExtras.industrialPark"))}
          </div>
          <div className="form-row">
            {numberField("highway_distance_km", "p-highway-km", t("propertyExtras.highwayKm"))}
            {numberField("customs_distance_km", "p-customs-km", t("propertyExtras.customsKm"))}
          </div>
        </>
      )}

      {isRent && (
        <>
          <p className="form-hint">{t("propertyExtras.rentHint")}</p>
          <div className="form-row">
            {numberField("rent_deposit", "p-rent-deposit", t("propertyExtras.rentDeposit"))}
            {numberField("min_lease_months", "p-min-lease", t("propertyExtras.minLease"), { step: "1" })}
            <div className="form-field">
              <label htmlFor="p-available-from">{t("propertyExtras.availableFrom")}</label>
              <input id="p-available-from" type="date" value={form.available_from} onChange={handleChange("available_from")} />
            </div>
          </div>
          <div className="form-row">
            {yesNo("pets_allowed", "p-pets", t("propertyExtras.pets"))}
            {yesNo("furnished", "p-furnished", t("propertyExtras.furnished"))}
          </div>
        </>
      )}

      {!isRent && !isNave && (
        <fieldset className="form-field">
          <legend>{t("propertyExtras.credits")}</legend>
          <div className="property-filters__amenities">
            {CREDIT_TYPES.map((credit) => (
              <label key={credit} className="property-filters__amenity">
                <input type="checkbox" checked={form.credit_types.includes(credit)} onChange={() => toggleCredit(credit)} />
                {t(`propertyExtras.credit.${credit}`)}
              </label>
            ))}
          </div>
        </fieldset>
      )}
    </fieldset>
  );
}
