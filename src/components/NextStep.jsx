import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

// El orden en que sirve usar las herramientas: cuánto me prestan, cuánto pago, qué casa me alcanza y la guía.
const STEPS = {
  simulador: { to: "/calculadora", key: "payment" },
  calculadora: { to: "/comparar-creditos", key: "compare" },
  comparador: { to: "/propiedades", key: "homes" },
  guia: { to: "/simulador-credito", key: "amount" },
};

export default function NextStep({ from }) {
  const { t } = useTranslation();
  const step = STEPS[from];
  if (!step) return null;
  return (
    <p className="container next-step">
      <span>{t("nextStep.label")}</span>{" "}
      <Link className="btn btn-outline" to={step.to}>{t(`nextStep.${step.key}`)}</Link>
    </p>
  );
}
