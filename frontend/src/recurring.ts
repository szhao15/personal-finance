// Recurring charge detection (FIN-4). Pure functions; all money math is in integer cents.
//
// How a merchant counts as recurring:
//  - Only spending: transfers and credits/refunds (positive amounts) are ignored.
//  - Charges are grouped by merchant_key. Starting from the latest charge and walking back,
//    a charge joins the series if its amount is within AMOUNT_TOLERANCE_PCT (10%) or
//    AMOUNT_TOLERANCE_CENTS ($2), whichever is larger, of the next-later charge in the series.
//    Charges that don't match (one-off purchases at the same merchant) are skipped, and
//    comparing neighbours lets a price drift slowly without breaking the series.
//  - Every gap between consecutive charges in the series must fall in one interval's band
//    (the bands allow for months of different length and a few days of posting delay):
//      weekly 5-9 days, monthly 25-35, quarterly 84-98, yearly 350-380.
//  - Minimum charges: 3 for weekly, monthly and quarterly; 2 for yearly (13 months of
//    history can hold only two yearly charges).
//  - Still active: the latest charge is no more than 1.5 intervals before the latest
//    transaction of its account. Using the account's newest transaction instead of today
//    means a subscription doesn't disappear just because the next statement isn't imported yet.
import type { Transaction } from "./api";
import { categoryOf, cents, isoDate } from "./analytics";

export type Interval = "weekly" | "monthly" | "quarterly" | "yearly";

export type Recurring = {
  merchant: string;
  merchantKey: string;
  category: string;
  interval: Interval;
  /** Median of the last three charges, positive cents. */
  typicalCents: number;
  count: number;
  lastDate: string;
  nextDate: string;
  /** What it costs per month on average, positive cents. */
  monthlyCents: number;
};

export const AMOUNT_TOLERANCE_PCT = 0.1;
export const AMOUNT_TOLERANCE_CENTS = 200;

type Rule = { minGap: number; maxGap: number; minCount: number; days: number; months: number; perMonth: (c: number) => number };
const RULES: Record<Interval, Rule> = {
  weekly: { minGap: 5, maxGap: 9, minCount: 3, days: 7, months: 0, perMonth: (c) => (c * 52) / 12 },
  monthly: { minGap: 25, maxGap: 35, minCount: 3, days: 30, months: 1, perMonth: (c) => c },
  quarterly: { minGap: 84, maxGap: 98, minCount: 3, days: 91, months: 3, perMonth: (c) => c / 3 },
  yearly: { minGap: 350, maxGap: 380, minCount: 2, days: 365, months: 12, perMonth: (c) => c / 12 },
};
const INTERVALS = Object.keys(RULES) as Interval[];

export const INTERVAL_LABELS: Record<Interval, string> = {
  weekly: "Weekly",
  monthly: "Monthly",
  quarterly: "Quarterly",
  yearly: "Yearly",
};

// Dates are handled as UTC midnights so time zones and daylight saving can't shift a day.
const toUtc = (iso: string) => {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return Date.UTC(y, m - 1, d);
};
const DAY_MS = 24 * 60 * 60 * 1000;
export const daysBetween = (from: string, to: string) => Math.round((toUtc(to) - toUtc(from)) / DAY_MS);

/** Same day `months` later, clamped to the month's last day (Jan 31 + 1 month = Feb 28). */
export function addMonths(iso: string, months: number) {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  const lastDay = new Date(Date.UTC(y, m - 1 + months + 1, 0)).getUTCDate();
  return utcIso(Date.UTC(y, m - 1 + months, Math.min(d, lastDay)));
}
const addDays = (iso: string, days: number) => utcIso(toUtc(iso) + days * DAY_MS);
const utcIso = (ms: number) => new Date(ms).toISOString().slice(0, 10);

const similar = (a: number, b: number) =>
  Math.abs(a - b) <= Math.max(AMOUNT_TOLERANCE_CENTS, Math.round(Math.max(a, b) * AMOUNT_TOLERANCE_PCT));

const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
};

/** Charges (newest first) whose amounts chain together, starting from the newest charge. */
function amountSeries(charges: Transaction[]) {
  const series = [charges[0]];
  for (const t of charges.slice(1)) {
    if (similar(-cents(t.amount), -cents(series[series.length - 1].amount))) series.push(t);
  }
  return series;
}

function intervalOf(series: Transaction[]): Interval | null {
  const chronological = [...series].reverse();
  const gaps = chronological.slice(1).map((t, i) => daysBetween(chronological[i].date, t.date));
  return (
    INTERVALS.find((name) => {
      const r = RULES[name];
      return series.length >= r.minCount && gaps.every((g) => g >= r.minGap && g <= r.maxGap);
    }) ?? null
  );
}

/** Recurring charges, largest monthly cost first. `txns` should cover about 13 months. */
export function detectRecurring(txns: Transaction[]): Recurring[] {
  const latestByAccount = new Map<string, string>();
  for (const t of txns) {
    if (t.date > (latestByAccount.get(t.account) ?? "")) latestByAccount.set(t.account, t.date);
  }

  const byMerchant = new Map<string, Transaction[]>();
  for (const t of txns) {
    if (t.is_transfer || cents(t.amount) >= 0) continue;
    byMerchant.set(t.merchant_key, [...(byMerchant.get(t.merchant_key) ?? []), t]);
  }

  const found: Recurring[] = [];
  for (const [merchantKey, charges] of byMerchant) {
    charges.sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
    const series = amountSeries(charges);
    const interval = intervalOf(series);
    if (!interval) continue;

    const rule = RULES[interval];
    const last = series[0];
    const asOf = latestByAccount.get(last.account) ?? last.date;
    if (daysBetween(last.date, asOf) > rule.days * 1.5) continue; // stopped: probably cancelled

    const typicalCents = median(series.slice(0, 3).map((t) => -cents(t.amount)));
    found.push({
      merchant: last.merchant,
      merchantKey,
      category: categoryOf(last),
      interval,
      typicalCents,
      count: series.length,
      lastDate: last.date,
      nextDate: rule.months ? addMonths(last.date, rule.months) : addDays(last.date, rule.days),
      monthlyCents: Math.round(rule.perMonth(typicalCents)),
    });
  }
  return found.sort((a, b) => b.monthlyCents - a.monthlyCents || a.merchant.localeCompare(b.merchant));
}

export const totalMonthly = (items: Recurring[]) => items.reduce((sum, r) => sum + r.monthlyCents, 0);

/** Start of the history window: the first day of the month 13 months before `today`. */
export const historyStart = (today = new Date()) => isoDate(new Date(today.getFullYear(), today.getMonth() - 13, 1));
