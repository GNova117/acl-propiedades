import { digitsOnly, formatThousands } from "../lib/priceRanges";

// 745: un solo campo de dinero: se ve con comas («1,500,000») y `onChange` recibe solo los dígitos.
export default function MoneyInput({ value, onChange, ...rest }) {
  return <input type="text" inputMode="numeric" autoComplete="off" value={formatThousands(value)} onChange={(e) => onChange(digitsOnly(e.target.value))} {...rest} />;
}
