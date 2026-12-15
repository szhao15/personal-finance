// Monthly needs (FIN-41): average monthly spending in categories marked as needs.
// Pure functions in integer cents, so the emergency fund calculator (FIN-15) can reuse them.
import type { Category, Transaction } from "./api";
import { cents, isoDate, type Total } from "./analytics";

/** Names of categories that count as needs: marked themselves, or inside a marked parent. */
export function needCategoryNames(categories: Category[]): Set<string> {
  const marked = new Set(categories.filter((c) => c.is_need).map((c) => c.name));
  return new Set(categories.filter((c) => marked.has(c.name) || (c.parent !== null && marked.has(c.parent))).map((c) => c.name));
}

/** The last `months` full calendar months before the month containing `today` ("YYYY-MM-DD", both inclusive). */
export function needsWindow(months = 3, today = new Date()): { start: string; end: string } {
  if (!Number.isInteger(months) || months < 1) throw new Error("months must be a whole number of at least 1");
  const y = today.getFullYear();
  const m = today.getMonth();
  return { start: isoDate(new Date(y, m - months, 1)), end: isoDate(new Date(y, m, 0)) };
}

export type MonthlyNeeds = {
  start: string;
  end: string;
  months: number;
  /** Average spending per month across all need categories, in cents. */
  monthlyCents: number;
  /** Average per month for each need category with spending, largest first. */
  byCategory: Total[];
};

/** Average monthly spending in need categories over the last `months` full calendar months.
 *  Transfers are excluded, refunds reduce spending, and months with no spending count as zero. */
export function monthlyNeeds(txns: Transaction[], categories: Category[], months = 3, today = new Date()): MonthlyNeeds {
  const { start, end } = needsWindow(months, today);
  const needs = needCategoryNames(categories);
  const totals = new Map<string, number>();
  for (const t of txns) {
    if (t.is_transfer || t.category === null || !needs.has(t.category)) continue;
    const day = t.date.slice(0, 10);
    if (day < start || day > end) continue;
    totals.set(t.category, (totals.get(t.category) ?? 0) - cents(t.amount));
  }
  const total = [...totals.values()].reduce((sum, c) => sum + c, 0);
  const byCategory = [...totals]
    .map(([name, c]) => ({ name, cents: Math.round(c / months) }))
    .filter((t) => t.cents !== 0)
    .sort((a, b) => b.cents - a.cents || a.name.localeCompare(b.name));
  return { start, end, months, monthlyCents: Math.round(total / months), byCategory };
}
