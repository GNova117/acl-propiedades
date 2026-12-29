import { rawMoney, showMoney } from "../lib/moneyText";

// 900: campo de dinero único. `onChange` recibe el mismo evento de siempre, con el número sin comas en `target.value`.
export default function MoneyInput({ value, onChange, name, ...props }) {
  return (
    <span className="money-input">
      <span aria-hidden="true">$</span>
      <input {...props} name={name} type="text" inputMode="decimal" value={showMoney(value)} onChange={(e) => onChange({ target: { name, value: rawMoney(e.target.value), type: "text" } })} />
    </span>
  );
}
