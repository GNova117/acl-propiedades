import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import DevelopmentProvenance from "./DevelopmentProvenance";
import SitePlanMap from "./SitePlanMap";
import LotSketch from "./LotSketch";
import { Lightbox } from "../Gallery";
import WhatsAppIcon from "../icons/WhatsAppIcon";
import { PlanBar, PlanParts } from "./PaymentPlans";
import { filterUnits, unitWhatsappText, EMPTY_UNIT_FILTERS, isPrivada, LAND_ONLY, hasSitePlan, planPosition, acceptedCredits } from "../../lib/developments";
import { estimateMonthlyPayment } from "../../lib/monthlyEstimate";
import { developmentPlans, formatPct, planBreakdown, planLabel } from "../../lib/paymentPlans";
import { formatMXN, formatArea } from "../../lib/format";
import { OFFICE, OFFICE_WHATSAPP } from "../../lib/office";
import "./development.css";
import { copyFallback } from "../../lib/toast";
import { siteOrigin } from "../../lib/site";

// Ficha de una unidad dentro de la página del desarrollo. Las fotos y el plano
// son los del modelo (no de la unidad).
// - Torre: lo propio del depto es piso, vista, precio y estatus. Abre con ?depto=801.
// - Privada: lo propio del lote es manzana, terreno, frente × fondo, orientación,
//   esquina/área verde, precio y estatus. Abre con ?lote=3-12. Un lote sin casa
//   («solo terreno») muestra la foto de la privada y no trae mensualidad. Si la
//   privada tiene plano de lotificación y el lote está ubicado en él, una pestaña
//   «Ubicación» lo muestra resaltado sobre el plano.
// Así el enlace se puede compartir.
// 551: además de WhatsApp, «Quiero que me llamen» (cierra la ficha y lleva al formulario de la página con el lote y la forma de
// pago ya escritos; `onCallback` recibe ese mensaje) y «Llamar» (tel:), para quien no usa WhatsApp o prefiere que le marquen.
export default function UnitDialog({ development, unit, onSelect, onClose, onCallback }) {
  const { t, i18n } = useTranslation();
  const privada = isPrivada(development);
  const context = privada ? "privada" : undefined;
  const [tab, setTab] = useState("photos");
  const [copied, setCopied] = useState(false);
  const [photo, setPhoto] = useState(0);
  // 723: el plano se abre en el visor de fotos para acercarlo.
  const [zoomPlan, setZoomPlan] = useState(false);
  // La forma de pago elegida en la ficha (null: se muestra la primera, pero la persona no eligió ninguna).
  const [planIndex, setPlanIndex] = useState(null);

  useEffect(() => {
    // Con el visor abierto, Escape cierra el visor y no la ficha.
    const onKey = (e) => e.key === "Escape" && !zoomPlan && onClose();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [onClose, zoomPlan]);

  useEffect(() => {
    setTab("photos");
    setPhoto(0);
    setCopied(false);
    setPlanIndex(null);
    setZoomPlan(false);
  }, [unit.number]);

  const monthly = estimateMonthlyPayment(unit);
  const maintenanceFee = Number(development.maintenance_fee) > 0 ? Number(development.maintenance_fee) : null;
  const credits = acceptedCredits(development).map((credit) => t(`developments.credits.${credit}`));
  const creditList = credits.length ? new Intl.ListFormat(i18n.language, { type: "conjunction" }).format(credits) : "";
  const siblings = useMemo(
    () =>
      filterUnits(development, { ...EMPTY_UNIT_FILTERS, model: unit.land_only ? LAND_ONLY : unit.model, status: "disponible", sortBy: "price_asc" })
        .filter((u) => u.number !== unit.number)
        .slice(0, 6),
    [development, unit.model, unit.land_only, unit.number]
  );

  const plans = unit.status === "vendida" ? [] : developmentPlans(development);
  const plan = plans[planIndex ?? 0] || null;
  const breakdown = plan ? planBreakdown(unit.price, plan, development.reservation_amount) : null;
  const chosenPlan = planIndex != null ? plans[planIndex]?.name : undefined;

  const title = privada ? t("developments.unit.lotTitle", { lot: unit.lot ?? unit.number }) : t("developments.unit.title", { number: unit.number });
  const subtitle = privada
    ? [
        unit.land_only ? t("developments.unit.landOnly") : unit.model_name,
        unit.block ? t("developments.unit.block", { block: unit.block }) : null,
        unit.section || null,
        unit.view ? t("developments.unit.orientation", { view: unit.view }) : null,
      ]
        .filter(Boolean)
        .join(" · ")
    : `${unit.model_name} · ${t("developments.unit.floor", { floor: unit.floor })}${unit.view ? ` · ${t("developments.unit.view", { view: unit.view })}` : ""}`;
  const callbackMessage = [
    t("developments.dialog.callbackMessage", { unit: title, detail: subtitle, name: development.name }),
    chosenPlan ? t("developments.dialog.callbackPlan", { plan: chosenPlan }) : null,
  ]
    .filter(Boolean)
    .join(" ");
  const url = `${siteOrigin()}/desarrollos/${development.slug}?${privada ? "lote" : "depto"}=${encodeURIComponent(unit.number)}`;
  const whatsappUrl = `https://wa.me/${OFFICE_WHATSAPP}?text=${encodeURIComponent(unitWhatsappText(development, unit, url, chosenPlan))}`;
  const gallery = unit.images;
  const canLocate = privada && hasSitePlan(development) && Boolean(planPosition(unit));
  const showWhere = tab === "where" && canLocate;
  const showPlan = tab === "plan" && unit.plan_image;
  const showPhotos = !showPlan && !showWhere;
  const image = showPlan ? unit.plan_image : gallery[photo] || development.hero_image;

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      copyFallback(t("developments.dialog.copyLink"), url);
    }
  };

  return createPortal(
    <div className="dev-dialog" role="dialog" aria-modal="true" aria-label={title}>
      <div className="dev-dialog__backdrop" onClick={onClose} aria-hidden="true" />
      <div className="dev-dialog__panel">
        <button type="button" className="dev-dialog__close" onClick={onClose} aria-label={t("developments.dialog.close")}>
          ×
        </button>

        <div className="dev-dialog__media">
          {showWhere ? (
            <SitePlanMap development={development} highlight={unit.number} />
          ) : showPlan ? (
            <button type="button" className="dev-dialog__plan" onClick={() => setZoomPlan(true)} aria-label={t("developments.dialog.zoomPlan")}>
              <img src={image} alt={`${t("developments.dialog.plan")} — ${unit.model_name}`} />
              <span>⤢ {t("developments.dialog.zoomPlan")}</span>
            </button>
          ) : (
            image && <img src={image} alt={unit.land_only ? `${t("developments.dialog.landPhoto")} — ${development.name}` : `${unit.model_name} — ${development.name}`} />
          )}
          {zoomPlan && <Lightbox images={[unit.plan_image]} index={0} onIndexChange={() => {}} onClose={() => setZoomPlan(false)} alt={`${t("developments.dialog.plan")} — ${unit.model_name}`} />}
          <div className="dev-dialog__tabs" role="tablist">
            <button type="button" role="tab" aria-selected={showPhotos} className={showPhotos ? "active" : ""} onClick={() => setTab("photos")}>
              {unit.land_only ? t("developments.dialog.landPhoto") : t("developments.dialog.photos")}
            </button>
            {unit.plan_image && (
              <button type="button" role="tab" aria-selected={Boolean(showPlan)} className={showPlan ? "active" : ""} onClick={() => setTab("plan")}>
                {t("developments.dialog.plan")}
              </button>
            )}
            {canLocate && (
              <button type="button" role="tab" aria-selected={showWhere} className={showWhere ? "active" : ""} onClick={() => setTab("where")}>
                {t("developments.plan.whereTab")}
              </button>
            )}
          </div>
          {showPhotos && gallery.length > 1 && (
            <div className="dev-dialog__thumbs">
              {gallery.map((src, index) => (
                <button
                  key={src + index}
                  type="button"
                  className={index === photo ? "active" : ""}
                  onClick={() => setPhoto(index)}
                  aria-label={t("developments.dialog.photoN", { n: index + 1, total: gallery.length })}
                  aria-current={index === photo ? "true" : undefined}
                >
                  <img src={src} alt="" />
                </button>
              ))}
            </div>
          )}
          <p className="dev-dialog__note">
            {showWhere ? t("developments.plan.whereNote") : unit.land_only ? t("developments.dialog.landOnlyNote") : t("developments.dialog.illustrative", { context })}
          </p>
        </div>

        <div className="dev-dialog__body">
          <div className="dev-dialog__head">
            <div>
              <p className="dev-dialog__eyebrow">{development.name}</p>
              <h2>{title}</h2>
              <p className="dev-dialog__sub">{subtitle}</p>
            </div>
            <span className={`dev-status dev-status--${unit.status}`}>{t(`developments.legend.${unit.status}`)}</span>
          </div>

          <p className="dev-dialog__price">{formatMXN(unit.price)}</p>
          {monthly && <p className="dev-dialog__monthly">{t("developments.unit.perMonth", { amount: formatMXN(monthly.payment) })}</p>}
          {maintenanceFee != null && <p className="dev-dialog__terms">{t("developments.terms.maintenanceLine", { amount: formatMXN(maintenanceFee) })}</p>}
          {creditList && <p className="dev-dialog__terms">{t("developments.terms.creditsLine", { list: creditList })}</p>}

          <h3 className="dev-dialog__h3">{t("developments.dialog.specs")}</h3>
          <ul className="dev-specs">
            {privada && unit.land_m2 != null && <li>{t("developments.unit.land", { area: formatArea(unit.land_m2) })}</li>}
            {privada && unit.front_m != null && unit.depth_m != null && <li>{t("developments.unit.frontDepth", { front: unit.front_m, depth: unit.depth_m })}</li>}
            {unit.area_m2 != null && <li>{privada ? t("developments.unit.built", { area: formatArea(unit.area_m2) }) : formatArea(unit.area_m2)}</li>}
            {unit.levels != null && <li>{t("developments.model.levels", { count: unit.levels })}</li>}
            {unit.bedrooms != null && <li>{t("developments.model.bedrooms", { count: unit.bedrooms })}</li>}
            {unit.bathrooms != null && <li>{t("developments.model.bathrooms", { count: unit.bathrooms })}</li>}
            {unit.parking != null && <li>{t("developments.model.parking", { count: unit.parking })}</li>}
            {unit.corner && <li>{t("developments.unit.corner")}</li>}
            {unit.green_area && <li>{t("developments.unit.greenArea")}</li>}
          </ul>
          {privada && <LotSketch front={unit.front_m} depth={unit.depth_m} />}

          {plan && (
            <>
              <h3 className="dev-dialog__h3">{t("developments.plans.title")}</h3>
              <div className="dev-dialog__payment">
                {plans.length > 1 && (
                  <div className="dev-dialog__payment-tabs" role="group" aria-label={t("developments.plans.title")}>
                    {plans.map((p, index) => (
                      <button key={p.name} type="button" aria-pressed={(planIndex ?? 0) === index} onClick={() => setPlanIndex(index)}>
                        {planLabel(p, i18n.language)}
                      </button>
                    ))}
                  </div>
                )}
                <div className="dev-pay">
                  <div className="dev-pay__head">
                    <strong>{planLabel(plan, i18n.language)}</strong>
                    {breakdown.discount > 0 && (
                      <span className="dev-pay__discount">{t("developments.plans.discount", { pct: formatPct(plan.discount_pct, i18n.language) })}</span>
                    )}
                  </div>
                  {breakdown.discount > 0 && <p className="dev-pay__note">{t("developments.plans.totalWithDiscount", { total: formatMXN(breakdown.total) })}</p>}
                  <PlanBar breakdown={breakdown} />
                  <PlanParts breakdown={breakdown} showAmounts />
                  {breakdown.reservation > 0 && (
                    <p className="dev-pay__note">
                      {t(breakdown.downPct >= 100 ? "developments.plans.reservationAppliedSingle" : "developments.plans.reservationApplied", {
                        amount: formatMXN(breakdown.reservation),
                        rest: formatMXN(breakdown.downAfterReservation),
                      })}
                    </p>
                  )}
                </div>
              </div>
            </>
          )}

          {unit.status !== "disponible" && <p className="dev-dialog__unavailable">{t("developments.dialog.unavailable", { context })}</p>}
          {/* 724: una apartada puede liberarse. El asesor recibe el pedido y avisa. */}
          {unit.status === "apartada" && onCallback && (
            <button type="button" className="btn btn-outline btn-sm" onClick={() => onCallback(t("developments.dialog.waitMessage", { unit: title, name: development.name }))}>
              {t("developments.dialog.waitButton")}
            </button>
          )}

          <div className="dev-dialog__actions">
            <a className="btn btn-primary" href={whatsappUrl} target="_blank" rel="noopener noreferrer">
              <WhatsAppIcon size={16} />
              {t("developments.dialog.whatsapp")}
            </a>
            {onCallback && (
              <button type="button" className="btn btn-outline" onClick={() => onCallback(callbackMessage)}>
                {t("developments.dialog.callback")}
              </button>
            )}
            <a className="btn btn-outline" href={`tel:${OFFICE.phoneTel}`} aria-label={t("developments.dialog.callLabel", { phone: OFFICE.phoneDisplay })}>
              {t("developments.dialog.call")}
            </a>
            <button type="button" className="dev-dialog__copy" onClick={copyLink}>
              {copied ? t("developments.dialog.copied") : t("developments.dialog.copyLink")}
            </button>
          </div>

          {/* 528: quién desarrolla y quién comercializa va después del precio y los botones; arriba ocupaba unos 130 px del
              celular antes de decir qué lote es y cuánto cuesta. */}
          <DevelopmentProvenance development={development} compact />

          {siblings.length > 0 && (
            <>
              <h3 className="dev-dialog__h3">{unit.land_only ? t("developments.dialog.otherLand") : t("developments.dialog.otherInModel", { context })}</h3>
              <ul className="dev-siblings">
                {siblings.map((s) => (
                  <li key={s.number}>
                    <button type="button" onClick={() => onSelect(s.number)}>
                      <strong>{privada ? t("developments.unit.lotTitle", { lot: s.lot ?? s.number }) : s.number}</strong>
                      <span>
                        {privada
                          ? [s.block ? t("developments.unit.block", { block: s.block }) : null, s.land_m2 != null ? formatArea(s.land_m2) : null].filter(Boolean).join(" · ")
                          : t("developments.unit.floor", { floor: s.floor })}
                      </span>
                      <span>{formatMXN(s.price)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
