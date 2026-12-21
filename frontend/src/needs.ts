// Monthly needs (FIN-41): average monthly spending in categories marked as needs.
// Pure functions in integer cents, so the emergency fund calculator (FIN-15) can reuse them.
import { isSpending, spendBy, totalSpent, type Total } from "./analytics";
import type { Category, Transaction } from "./api";
import { monthPeriod, monthlySpent, nextMonth, spanOf, usualMonths } from "./periods";

/** Names of categories that count as needs: marked themselves, or inside a marked parent. */
export function needCategoryNames(categories: Category[]): Set<string> {
  const marked = new Set(categories.filter((c) => c.is_need).map((c) => c.name));
  return new Set(categories.filter((c) => marked.has(c.name) || (c.parent !== null && marked.has(c.parent))).map((c) => c.name));
}

export type MonthlyNeeds = {
  /** Average spending per month across all need categories. */
  cents: number;
  /** Average per month for each need category with spending, largest first. */
  byCategory: Total[];
  /** Total for each month averaged, oldest first. */
  months: { month: string; cents: number }[];
};

/** Average monthly spending in need categories over the latest full months imported, up to `limit`.
 *  A month the data only partly covers is left out, so it can't pull the average down; a covered
 *  month with no need spending counts as zero. Null when no full month has been imported. */
export function monthlyNeeds(txns: Transaction[], categories: Category[], limit = 3): MonthlyNeeds | null {
  const span = spanOf(txns);
  if (!span) return null;
  const latest = span.last.slice(0, 7);
  const months = usualMonths(monthPeriod(latest, span).partial ? latest : nextMonth(latest), span.first, limit).reverse();
  if (months.length === 0) return null;

  const names = needCategoryNames(categories);
  const needs = txns.filter((t) => isSpending(t) && t.category !== null && names.has(t.category) && months.includes(t.date.slice(0, 7)));
  const range = { start: `${months[0]}-01`, end: `${months[months.length - 1]}-31`, month: null, partial: false };
  return {
    cents: Math.round(totalSpent(needs) / months.length),
    byCategory: spendBy(needs, (t) => t.category!).map((c) => ({ ...c, cents: Math.round(c.cents / months.length) })),
    months: monthlySpent(needs, range, span.first),
  };
}
