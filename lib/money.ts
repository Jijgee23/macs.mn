/** Amount fields of the contract: typed freely ("150000", "1,500,000₮"), written as "1 500 000". */
export const MONEY_KEYS = ["Нэг хэрэглэгчийн төлбөр", "Улирлын дүн", "Жилийн дүн"];

/** "150000" → "150 000"; text that is not a plain amount (e.g. several systems' prices) is left alone. */
export function formatMoney(value: string): string {
  const v = value.trim();
  if (!/^[\d\s,'’.₮]+$/.test(v) || !/\d/.test(v)) return value;
  // A trailing ".00"/",00" is not part of the whole-₮ amount.
  const digits = v.replace(/[.,]\d{1,2}$/, "").replace(/\D/g, "");
  return digits ? Number(digits).toLocaleString("en-US").replace(/,/g, " ") : value;
}
