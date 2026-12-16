/** Billing periods of a contract request and the price maths shared by the form and the server. */

export const billingPeriods = ["MONTH", "QUARTER", "YEAR"] as const;
export type BillingPeriod = (typeof billingPeriods)[number];

export const MONTHS: Record<BillingPeriod, number> = { MONTH: 1, QUARTER: 3, YEAR: 12 };

export type Priced = {
  /** Monthly price per user, ₮. */
  price: number;
  quarterDiscount: number;
  yearDiscount: number;
};

/** Discount (%) given for paying per `period`. */
export const discountOf = (p: Priced, period: BillingPeriod) =>
  period === "QUARTER" ? p.quarterDiscount : period === "YEAR" ? p.yearDiscount : 0;

/** Total for `users` users over one billing period, after the period's discount (whole ₮). */
export function periodTotal(p: Priced, users: number, period: BillingPeriod): number {
  const gross = p.price * users * MONTHS[period];
  return Math.round(gross * (1 - discountOf(p, period) / 100));
}

/** Sum over several products. */
export const periodTotalOf = (items: Priced[], users: number, period: BillingPeriod) =>
  items.reduce((sum, p) => sum + periodTotal(p, users, period), 0);

/** "1 234 567₮" */
export const formatMnt = (n: number) => `${n.toLocaleString("en-US").replace(/,/g, " ")}₮`;
