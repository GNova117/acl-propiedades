import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import Seo from "../components/Seo";
import { freeToolJsonLd } from "../lib/structuredData";
import { siteOrigin } from "../lib/site";
import { db } from "../lib/dataStore";
import { formatMXN, propertyTypeLabel } from "../lib/format";
import { zoneDisplayName } from "../lib/zones";
import ZoneSelect from "../components/ZoneSelect";
import { OFFICE_WHATSAPP } from "../lib/office";
import { sellEstimate } from "../lib/sellEstimate";
import { sellPrefillQuery } from "../lib/sellPrefill";
import "./Calculator.css";
import NextStep from "../components/NextStep";

export default function Calculator() {
  const { t } = useTranslation();
  const [zones, setZones] = useState([]);
  const [propertyTypes, setPropertyTypes] = useState([]);
  // 364: la misma fórmula que «Vende tu casa» (terreno y construcción, cada uno con el precio por m² de la zona).
  // 747: los datos quedan en la dirección, para no perderlos al recargar.
  const [searchParams, setSearchParams] = useSearchParams();
  const [landArea, setLandArea] = useState(() => searchParams.get("terreno") ?? "");
  const [builtArea, setBuiltArea] = useState(() => searchParams.get("construccion") ?? "");
  const [zoneId, setZoneId] = useState(() => searchParams.get("zona") ?? "");
  const [type, setType] = useState(() => searchParams.get("tipo") ?? "casa");

  useEffect(() => {
    db.getZones()
      .then((data) => {
        setZones(data);
        
      })
      .catch(() => {});
    db.getPropertyTypes().then(setPropertyTypes).catch(() => {});
  }, []);

  useEffect(() => {
    if (!zoneId) return;
    setSearchParams({ tipo: type, zona: zoneId, terreno: String(landArea), construccion: String(builtArea) }, { replace: true });
  }, [type, zoneId, landArea, builtArea, setSearchParams]);

  const selectedZone = zones.find((z) => z.id === zoneId);

  const isLand = type === "terreno";
  const estimate = useMemo(
    () => sellEstimate({ zone: selectedZone, type, landArea, builtArea }),
    [selectedZone, type, landArea, builtArea]
  );
  // «Pedir estimación formal» lleva lo capturado a «Vende tu casa» para no volver a teclearlo.
  const formalQuery = sellPrefillQuery({ type, zoneId, landArea, builtArea: isLand ? "" : builtArea });

  return (
    <>
      {/* 518: «Calculadora» a secas no dice de qué; el título dice qué calcula y dónde. */}
      <Seo
        title={t("calculator.seoTitle")}
        description={t("calculator.seoDescription")}
        jsonLd={freeToolJsonLd({ name: t("calculator.seoTitle"), description: t("calculator.seoDescription"), url: `${siteOrigin()}/calculadora` })}
      />

      <div className="container calculator-page">
        <div className="section-heading m-section">
          <h1>{t("calculator.title")}</h1>
          <p>{t("calculator.subtitle")}</p>
        </div>

        <div className="calculator-card card">
          <div className="calculator-card__form">
            <div className="form-field">
              <label htmlFor="calc-land">{t("calculator.landArea")}</label>
              <input id="calc-land" type="number" min="1" step="any" inputMode="decimal" value={landArea} onChange={(e) => setLandArea(e.target.value)} />
            </div>

            {!isLand && (
              <div className="form-field">
                <label htmlFor="calc-built">{t("calculator.builtArea")}</label>
                <input id="calc-built" type="number" min="1" step="any" inputMode="decimal" value={builtArea} onChange={(e) => setBuiltArea(e.target.value)} />
              </div>
            )}

            <div className="form-field">
              <label htmlFor="calc-zone">{t("calculator.zone")}</label>
              <ZoneSelect id="calc-zone" value={zoneId} onChange={(e) => setZoneId(e.target.value)} zones={zones} valueKey="id" emptyLabel={t("calculator.chooseZone")} />
              {selectedZone && (
                <span className="form-hint">
                  {t("calculator.pricePerM2")}: {formatMXN(selectedZone.price_per_m2)}
                  {Number(selectedZone.land_price_per_m2) > 0 && ` · ${t("calculator.landPricePerM2")}: ${formatMXN(selectedZone.land_price_per_m2)}`}
                </span>
              )}
            </div>

            <div className="form-field">
              <label htmlFor="calc-type">{t("calculator.type")}</label>
              <select id="calc-type" value={type} onChange={(e) => setType(e.target.value)}>
                {propertyTypes.map((pt) => (
                  <option key={pt.id} value={pt.key}>
                    {propertyTypeLabel(t, pt.key)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="calculator-card__result">
            {estimate ? (
              <>
                <span className="calculator-card__label">{t("calculator.result")}</span>
                <span className="calculator-card__value">{formatMXN(estimate.center)}</span>
                <span className="calculator-card__range">
                  {t("calculator.range")}: {formatMXN(estimate.low)} – {formatMXN(estimate.high)}
                </span>
              </>
            ) : (
              <p className="form-hint" role="status">{t("calculator.incomplete")}</p>
            )}
            <p className="calculator-card__disclaimer">{t("calculator.disclaimer")}</p>
            {/* La cifra no termina en la cifra: se puede pedir la estimación formal o hablar con un asesor. */}
            <div className="calculator-card__actions">
              <Link to={`/vende-tu-casa${formalQuery ? `?${formalQuery}` : ""}`} className="btn btn-primary btn-sm">{t("calculator.askFormal")}</Link>
              <a
                className="btn btn-outline btn-sm"
                href={`https://wa.me/${OFFICE_WHATSAPP}?text=${encodeURIComponent(
                  estimate
                    ? t("calculator.whatsappText", { zone: zoneDisplayName(selectedZone), area: isLand ? landArea : builtArea, type: propertyTypeLabel(t, type), value: formatMXN(estimate.center) })
                    : t("calculator.whatsappTextNoEstimate"),
                )}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                {t("calculator.talkToAdvisor")}
              </a>
            </div>
          </div>
        </div>
      </div>
      <NextStep from="calculadora" />
    </>
  );
}
