import { useTranslation } from "react-i18next";
import { formatArea, formatMXN } from "../../lib/format";

// 714: los modelos lado a lado. Solo salen los renglones que algún modelo tiene.
export default function ModelCompare({ models, privada }) {
  const { t } = useTranslation();
  if (models.length < 2) return null;
  const rows = [
    ["from", t("developments.compare.from"), ({ fromPrice }) => (fromPrice != null ? formatMXN(fromPrice) : null)],
    ["area", t("developments.compare.area"), ({ model }) => (model.area_m2 != null ? formatArea(model.area_m2) : null)],
    ["bedrooms", t("developments.compare.bedrooms"), ({ model }) => model.bedrooms],
    ["bathrooms", t("developments.compare.bathrooms"), ({ model }) => model.bathrooms],
    ["parking", t("developments.compare.parking"), ({ model }) => model.parking],
    ...(privada ? [["levels", t("developments.compare.levels"), ({ model }) => model.levels]] : []),
    ["available", t("developments.compare.available"), ({ available }) => available],
  ].filter(([, , value]) => models.some((entry) => value(entry) != null));

  return (
    <div className="dev-compare">
      <h3 id="dev-compare-title">{t("developments.compare.title")}</h3>
      <div className="dev-compare__scroll" tabIndex={0} role="region" aria-labelledby="dev-compare-title">
        <table>
          <thead>
            <tr>
              <td />
              {models.map(({ model }) => (
                <th key={model.key} scope="col">
                  {model.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(([key, label, value]) => (
              <tr key={key}>
                <th scope="row">{label}</th>
                {models.map((entry) => (
                  <td key={entry.model.key}>{value(entry) ?? "—"}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
