// 900: un importe se ve con comas mientras se escribe, pero se guarda como número sin ellas.
export function rawMoney(text) {
  const clean = String(text ?? "").replace(/[^\d.]/g, "");
  const [whole, ...rest] = clean.split(".");
  return rest.length ? `${whole}.${rest.join("").slice(0, 2)}` : whole;
}

export function showMoney(value) {
  if (value === null || value === undefined || value === "") return "";
  const [whole, decimals] = rawMoney(value).split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return decimals === undefined ? grouped : `${grouped}.${decimals}`;
}
