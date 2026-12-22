// Pure calculations behind the Overview and Spending pages. Amounts are integer cents.
import { cents, isIncome, isSpending, isoDate, prevMonth, totalIncome, totalSpent, type Preset, presetRange } from "./analytics";
import type { Transaction } from "./api";

/** Dates being looked at (inclusive). `month` is set when they are one calendar month; that month is
 *  `partial` when the imported data stops before it ends. */
export type Period = { start: string; end: string; month: string | null; partial: boolean };
/** What the imported data covers. `last` is the last purchase and stands in for "today", since statements
 *  arrive monthly. `end` is the last transaction of any kind: a savings statement can run past the cards',
 *  and counting those extra days would make spending look low. */
export type Span = { first: string; last: string; end: string };
export type Key = (t: Transaction) => string;

const USUAL_MONTHS = 3;
const pad = (n: number) => String(n).padStart(2, "0");
const dayOf = (iso: string) => Number(iso.slice(8, 10));

export const daysIn = (month: string) => {
  const [y, m] = month.split("-").map(Number);
  return new Date(y, m, 0).getDate();
};
export const nextMonth = (month: string) => {
  const [y, m] = month.split("-").map(Number);
  return m === 12 ? `${y + 1}-01` : `${y}-${pad(m + 1)}`;
};

export function monthsBetween(start: string, end: string) {
  const months: string[] = [];
  for (let m = start.slice(0, 7); m <= end.slice(0, 7); m = nextMonth(m)) months.push(m);
  return months;
}

export function spanOf(txns: Transaction[]): Span | null {
  if (txns.length === 0) return null;
  const dates = txns.map((t) => t.date).sort();
  const purchases = txns.filter(isSpending).map((t) => t.date).sort();
  const end = dates[dates.length - 1];
  return { first: dates[0], last: purchases[purchases.length - 1] ?? end, end };
}

export function monthPeriod(month: string, span: Span): Period {
  const monthEnd = `${month}-${daysIn(month)}`;
  const partial = month === span.last.slice(0, 7) && span.last < monthEnd;
  return { start: `${month}-01`, end: partial ? span.last : monthEnd, month, partial };
}

/** A chosen range. One that covers a whole month (or the latest month so far) is that month. */
export function rangePeriod(start: string, end: string, span: Span): Period {
  const month = monthPeriod(start.slice(0, 7), span);
  return month.start === start && month.end === end ? month : { start, end, month: null, partial: false };
}

/** Why a typed range can't be used, or null when it can. */
export function rangeProblem(start: string, end: string, span: Span): string | null {
  if (!start || !end) return "Enter both dates.";
  if (start > end) return "The start date must be on or before the end date.";
  if (end < span.first || start > span.end) return "There are no transactions in those dates.";
  return null;
}

/** Preset dates counted back from the last purchase and never earlier than the first. */
export function presetDates(preset: Exclude<Preset, "custom">, span: Span) {
  const [y, m, d] = span.last.split("-").map(Number);
  const range = presetRange(preset, new Date(y, m - 1, d));
  const start = range.start && range.start > span.first ? range.start : span.first;
  // "This month" always starts on the 1st, even if the first purchase came later.
  return { start: preset === "this-month" ? isoDate(new Date(y, m - 1, 1)) : start, end: range.end ?? span.end };
}

export const within = (txns: Transaction[], p: { start: string; end: string }) =>
  txns.filter((t) => t.date >= p.start && t.date <= p.end);

/** Earlier months to compare with, newest first: up to three unless told otherwise. The first imported month only counts if it was
 *  imported from its first week, so a half-imported month doesn't make "usual" look low. */
export function usualMonths(month: string, first: string, limit = USUAL_MONTHS): string[] {
  const earliest = dayOf(first) <= 7 ? first.slice(0, 7) : nextMonth(first.slice(0, 7));
  const months: string[] = [];
  for (let m = prevMonth(month); m >= earliest && months.length < limit; m = prevMonth(m)) months.push(m);
  return months;
}

/** Average spending over the earlier months, up to the same day when this month is partial.
 *  Null when there is nothing to compare with. */
export function usualSpent(txns: Transaction[], period: Period, first: string): number | null {
  if (!period.month) return null;
  const months = usualMonths(period.month, first);
  if (months.length === 0) return null;
  const upTo = period.partial ? dayOf(period.end) : 31;
  const total = totalSpent(txns.filter((t) => months.includes(t.date.slice(0, 7)) && dayOf(t.date) <= upTo));
  return Math.round(total / months.length);
}

export type CategoryRow = { name: string; cents: number; usual: number | null };

/** Every category with spending in the period or usually, largest first. */
export function categoryRows(txns: Transaction[], period: Period, first: string, key: Key): CategoryRow[] {
  const groups = new Map<string, Transaction[]>();
  for (const t of txns.filter(isSpending)) groups.set(key(t), [...(groups.get(key(t)) ?? []), t]);
  return [...groups]
    .map(([name, list]) => ({
      name,
      cents: totalSpent(within(list, period)),
      usual: usualSpent(list, period, first),
    }))
    .filter((r) => r.cents !== 0 || (r.usual ?? 0) !== 0)
    .sort((a, b) => b.cents - a.cents || a.name.localeCompare(b.name));
}

/** The category furthest from its usual amount, and whether it explains most of the overall difference. */
export function biggestChange(rows: CategoryRow[], totalDiff: number) {
  const changes = rows.flatMap((r) => (r.usual === null ? [] : [{ ...r, diff: r.cents - r.usual }]));
  if (changes.length === 0) return null;
  const top = changes.reduce((a, b) => (Math.abs(b.diff) > Math.abs(a.diff) ? b : a));
  const share = totalDiff === 0 ? 0 : top.diff / totalDiff;
  return { ...top, isMost: share > 0.5 && share <= 1 };
}

/** Spending per month: the whole range, or the six months ending with the chosen month. */
export function monthlySpent(txns: Transaction[], period: Period, first: string) {
  let start = period.start;
  if (period.month) {
    for (let i = 0; i < 5; i++) start = `${prevMonth(start.slice(0, 7))}-01`;
    if (start < first) start = `${first.slice(0, 7)}-01`;
  }
  const rows = within(txns, { start, end: period.end });
  return monthsBetween(start, period.end).map((month) => ({
    month,
    cents: totalSpent(rows.filter((t) => t.date.startsWith(month))),
  }));
}

/** Running total by day of the month, beside the average of the earlier months. In dollars, for the chart. */
export function pace(txns: Transaction[], period: Period, first: string) {
  const month = period.month!;
  const running = (m: string, days: number) => {
    const daily = new Array<number>(days).fill(0);
    for (const t of txns) if (isSpending(t) && t.date.startsWith(m)) daily[Math.min(dayOf(t.date), days) - 1] -= cents(t.amount);
    let sum = 0;
    return daily.map((c) => (sum += c));
  };
  const days = daysIn(month);
  const current = running(month, days);
  const earlier = usualMonths(month, first).map((m) => running(m, days));
  return Array.from({ length: days }, (_, i) => ({
    day: i + 1,
    current: i < dayOf(period.end) ? current[i] / 100 : null,
    usual: earlier.length ? Math.round(earlier.reduce((s, e) => s + e[i], 0) / earlier.length) / 100 : null,
  }));
}

export const incomeAndSpending = (txns: Transaction[], period: Period) => {
  const rows = within(txns, period);
  return { income: totalIncome(rows), hasIncome: rows.some(isIncome), spent: totalSpent(rows) };
};

/** Colors go to the eight largest categories over all time, so a color never moves to another
 *  category when the dates change. Anything smaller shares a neutral. */
export function coloredCategories(txns: Transaction[], key: Key, except: string): string[] {
  const totals = new Map<string, number>();
  for (const t of txns) if (isSpending(t) && key(t) !== except) totals.set(key(t), (totals.get(key(t)) ?? 0) - cents(t.amount));
  return [...totals].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 8).map(([name]) => name);
}

/* ---------- Wording ---------- */

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const monthName = (month: string) => MONTHS[Number(month.slice(5, 7)) - 1];
export const shortMonth = (month: string) => monthName(month).slice(0, 3);
/** "2026-11-08" -> "Nov 8", with the year when asked. */
export const shortDate = (iso: string, year = false) => `${shortMonth(iso)} ${dayOf(iso)}${year ? `, ${iso.slice(0, 4)}` : ""}`;

export const wholeDollars = (c: number) => {
  const d = Math.round(Math.abs(c) / 100);
  return `${c < 0 && d > 0 ? "−" : ""}$${d.toLocaleString("en-US")}`;
};
/** Differences under $5 aren't worth a number. */
export const versusUsual = (diff: number) =>
  Math.abs(diff) < 500 ? "about usual" : `${wholeDollars(Math.abs(diff))} ${diff > 0 ? "over" : "under"} usual`;

export function periodLabel(p: Period) {
  if (p.month) return p.partial ? `${monthName(p.month)} 1 to ${dayOf(p.end)}` : `${monthName(p.month)} ${p.month.slice(0, 4)}`;
  const years = p.start.slice(0, 4) !== p.end.slice(0, 4);
  return `${shortDate(p.start, years)} to ${shortDate(p.end, years)}`;
}
