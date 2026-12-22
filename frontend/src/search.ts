// Text search and amount limits for the transactions table. Limits are compared in integer cents.
import { cents } from "./analytics";
import type { Transaction } from "./api";

/** What's typed or chosen above the transactions table. Limits stay as typed until they're used. */
export type TableFilters = { text: string; category: string; min: string; max: string };
export const NO_FILTERS: TableFilters = { text: "", category: "", min: "", max: "" };

export const isFiltering = (f: TableFilters) => Object.values(f).some((v) => v.trim() !== "");

/** "$1,234.50" -> 123450. Null when blank, undefined when it isn't a dollar amount. */
export function parseLimit(typed: string): number | null | undefined {
  const text = typed.trim();
  if (!text) return null;
  const match = /^\$?\s*(\d+|\d{1,3}(?:,\d{3})+)?(?:\.(\d{0,2}))?$/.exec(text);
  if (!match || !(match[1] || match[2])) return undefined;
  return Number((match[1] ?? "0").replaceAll(",", "")) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
}

/** Why the amount limits can't be used, or null when they can. */
export function limitProblem({ min, max }: Pick<TableFilters, "min" | "max">): string | null {
  const low = parseLimit(min);
  const high = parseLimit(max);
  if (low === undefined || high === undefined) return "Enter amounts like 50 or 12.99, with no minus sign. Amounts aren’t being filtered.";
  if (low !== null && high !== null && low > high) return "The minimum is more than the maximum. Amounts aren’t being filtered.";
  return null;
}

/** Rows whose description has every word typed, in any order and case, and whose amount is within
 *  the limits (inclusive). Amounts match by size, so 50 finds a $50 purchase and a $50 refund.
 *  Limits with a problem are left out. */
export function searchTransactions<T extends Pick<Transaction, "merchant" | "amount">>(rows: T[], filters: Pick<TableFilters, "text" | "min" | "max">): T[] {
  const words = filters.text.toLowerCase().split(/\s+/).filter(Boolean);
  const usable = limitProblem(filters) === null;
  const low = (usable && parseLimit(filters.min)) || 0;
  const high = (usable ? parseLimit(filters.max) : null) ?? Infinity;
  return rows.filter((t) => {
    const merchant = t.merchant.toLowerCase();
    const size = Math.abs(cents(t.amount));
    return size >= low && size <= high && words.every((w) => merchant.includes(w));
  });
}
