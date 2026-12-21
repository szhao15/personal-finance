// Pure helpers for filtering and charting. All money math is done in integer cents,
// so totals are exact; values are converted to dollars only for chart axes.
import type { Category, Transaction } from "./api";

export type Preset = "this-month" | "last-month" | "3-months" | "ytd" | "12-months" | "all" | "custom";
export type Range = { start: string | null; end: string | null };
export type Total = { name: string; cents: number };

export const UNCATEGORIZED = "Uncategorized";

const pad = (n: number) => String(n).padStart(2, "0");
export const isoDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** "2026-11-08" -> "11/08/2026". Works on the text, so time zones can't shift the day. */
export const formatDate = (iso: string) => {
  const [y, m, d] = iso.slice(0, 10).split("-");
  return `${m}/${d}/${y}`;
};

export function presetRange(preset: Exclude<Preset, "custom">, today = new Date()): Range {
  const y = today.getFullYear();
  const m = today.getMonth();
  const end = isoDate(today);
  switch (preset) {
    case "this-month":
      return { start: isoDate(new Date(y, m, 1)), end };
    case "last-month":
      return { start: isoDate(new Date(y, m - 1, 1)), end: isoDate(new Date(y, m, 0)) };
    case "3-months":
      return { start: isoDate(new Date(y, m - 2, 1)), end };
    case "ytd":
      return { start: isoDate(new Date(y, 0, 1)), end };
    case "12-months":
      return { start: isoDate(new Date(y, m - 11, 1)), end };
    case "all":
      return { start: null, end: null };
  }
}

/** "2026-11" -> "2026-10" */
export function prevMonth(month: string) {
  const [y, m] = month.split("-").map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${pad(m - 1)}`;
}

export const cents = (amount: string) => Math.round(Number(amount) * 100);
export const formatCents = (c: number) => (c / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
export const categoryOf = (t: Transaction) => t.category ?? UNCATEGORIZED;

/** Money coming into a checking or savings account (paycheck, interest), not moved from another account. */
export const isIncome = (t: Pick<Transaction, "amount" | "is_transfer" | "account_type">) =>
  !t.is_transfer && cents(t.amount) > 0 && (t.account_type === "checking" || t.account_type === "savings");

/** Counts toward spending: purchases, and card refunds (which offset them). Not transfers or income. */
export const isSpending = (t: Pick<Transaction, "amount" | "is_transfer" | "account_type">) =>
  !t.is_transfer && !isIncome(t);

export type SortKey = "date" | "merchant" | "account" | "category" | "amount";
export type SortDir = "asc" | "desc";
type SortableRow = Pick<Transaction, "id" | "date" | "merchant" | "account" | "category" | "is_transfer" | "amount">;

const sortValue = (t: SortableRow, key: SortKey): string | number => {
  if (key === "amount") return cents(t.amount);
  if (key === "category") return t.is_transfer ? "Transfer" : (t.category ?? UNCATEGORIZED);
  return t[key];
};

/** Sorted copy of the rows. Amounts sort by signed value (ascending = largest spending first);
 *  text ignores case. Ties fall back to newest first. */
export function sortRows<T extends SortableRow>(rows: T[], key: SortKey, dir: SortDir): T[] {
  const sign = dir === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => {
    const x = sortValue(a, key);
    const y = sortValue(b, key);
    const order =
      typeof x === "number" && typeof y === "number"
        ? x - y
        : String(x).localeCompare(String(y), "en-US", { sensitivity: "base", numeric: true });
    return order * sign || b.date.localeCompare(a.date) || b.id - a.id;
  });
}

/** Subcategory name -> parent name (e.g. "Movies" -> "Entertainment"). */
export type Parents = Map<string, string>;
export const parentMap = (categories: Category[]): Parents =>
  new Map(categories.flatMap((c) => (c.parent ? [[c.name, c.parent] as const] : [])));

/** Key that rolls a subcategory up into its parent: Movies -> Entertainment. */
export const topCategoryOf = (parents: Parents) => (t: Transaction) => {
  const name = categoryOf(t);
  return parents.get(name) ?? name;
};

/** Category filter: nothing selected keeps everything; otherwise only spending in those categories.
 *  Selecting a parent also includes its subcategories. */
export function filterByCategories(txns: Transaction[], selected: string[], parents: Parents = new Map()) {
  if (selected.length === 0) return txns;
  return txns.filter((t) => {
    if (t.is_transfer) return false;
    const name = categoryOf(t);
    return selected.includes(name) || selected.includes(parents.get(name) ?? "");
  });
}

/** Spending (positive cents) grouped by key, largest first. Transfers and income excluded; refunds reduce spending. */
export function spendBy(txns: Transaction[], key: (t: Transaction) => string): Total[] {
  const totals = new Map<string, number>();
  for (const t of txns) {
    if (!isSpending(t)) continue;
    totals.set(key(t), (totals.get(key(t)) ?? 0) - cents(t.amount));
  }
  return [...totals]
    .map(([name, c]) => ({ name, cents: c }))
    .filter((t) => t.cents > 0)
    .sort((a, b) => b.cents - a.cents);
}

export const totalSpent = (txns: Transaction[]) =>
  txns.reduce((sum, t) => (isSpending(t) ? sum - cents(t.amount) : sum), 0);

/** Money in (positive cents) to checking and savings accounts. */
export const totalIncome = (txns: Transaction[]) =>
  txns.reduce((sum, t) => (isIncome(t) ? sum + cents(t.amount) : sum), 0);
