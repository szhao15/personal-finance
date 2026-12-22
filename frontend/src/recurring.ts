// Recurring charge detection (FIN-4). Pure functions; all money math is in integer cents.
//
// How a merchant counts as recurring:
//  - Only spending: transfers, deposits and refunds are ignored.
//  - Charges are grouped by merchant_key. Starting from the latest charge and walking back,
//    a charge joins the series if its amount is within AMOUNT_TOLERANCE_PCT (10%) or
//    AMOUNT_TOLERANCE_CENTS ($2), whichever is larger, of the next-later charge in the series.
//    Charges that don't match (one-off purchases at the same merchant) are skipped, and
//    comparing neighbours lets a price drift slowly without breaking the series.
//  - Charges left over are then grouped by exact amount (at least 3 each). This finds a second
//    subscription at the same merchant, or one followed by a one-off purchase.
//  - Every gap between consecutive charges in the series must fall in one interval's band
//    (the bands allow for months of different length and a few days of posting delay):
//      weekly 5-9 days, monthly 25-35, quarterly 84-98, yearly 350-380.
//  - Minimum charges: 3 for weekly, monthly and quarterly; 2 for yearly (13 months of
//    history can hold only two yearly charges).
//  - Still active: the latest charge is no more than 1.5 intervals before the latest
//    transaction of its account. Using the account's newest transaction instead of today
//    means a subscription doesn't disappear just because the next statement isn't imported yet.
//  - The user's own choices (RecurringSetting) win over all of this except "still active".
import type { Interval, RecurringSetting, Transaction } from "./api";
import { categoryOf, cents, isSpending } from "./analytics";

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
  /** The transactions in the series. */
  ids: number[];
  /** Set when the user marked this charge as recurring, or changed how often. */
  setting: RecurringSetting | null;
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

/** The recurring series among one merchant's charges (newest first). */
function seriesOf(charges: Transaction[]): Transaction[][] {
  const main = amountSeries(charges);
  const found = intervalOf(main) ? [main] : [];
  const rest = found.length ? charges.filter((t) => !main.includes(t)) : charges;
  const byAmount = new Map<number, Transaction[]>();
  for (const t of rest) byAmount.set(cents(t.amount), [...(byAmount.get(cents(t.amount)) ?? []), t]);
  return [...found, ...[...byAmount.values()].filter((group) => group.length >= 3 && intervalOf(group))];
}

const inBand = (gap: number, interval: Interval) => gap >= RULES[interval].minGap && gap <= RULES[interval].maxGap;

/** Median days between charges, or null for fewer than two. */
const typicalGap = (charges: Transaction[]) =>
  charges.length < 2 ? null : median(charges.slice(1).map((t, i) => daysBetween(t.date, charges[i].date)));

/** Charges covered by the user marking `amount` as recurring: every charge when the merchant bills on
 *  that schedule (an electricity bill, whatever its amount), otherwise only those of a similar amount
 *  (a subscription at a store that also sells other things). */
function markedSeries(charges: Transaction[], amount: number, interval: Interval): Transaction[] {
  const gap = typicalGap(charges);
  if (charges.length >= 3 && gap !== null && inBand(gap, interval)) return charges;
  const start = charges.findIndex((t) => similar(-cents(t.amount), amount));
  if (start === -1) return [];
  // Follow the amount both ways, since the price may have crept up after it was marked.
  const newer = amountSeries(charges.slice(0, start + 1).reverse()).reverse();
  return [...newer, ...amountSeries(charges.slice(start)).slice(1)];
}

type Series = { charges: Transaction[]; interval: Interval; setting: RecurringSetting | null };

/** What the app detects for one merchant, corrected by the user's choices. */
function applySettings(charges: Transaction[], settings: RecurringSetting[]): Series[] {
  let detected: Series[] = seriesOf(charges).map((s) => ({ charges: s, interval: intervalOf(s)!, setting: null }));
  const marked: Series[] = [];
  for (const setting of settings) {
    if (!setting.interval) continue;
    const series = markedSeries(charges, cents(setting.amount), setting.interval);
    if (series.length === 0) continue;
    marked.push({ charges: series, interval: setting.interval, setting });
    detected = detected.filter((d) => !d.charges.some((t) => series.includes(t)));
  }
  for (const setting of settings) {
    if (setting.interval) continue;
    const distance = (d: Series) => Math.abs(typicalOf(d.charges) - cents(setting.amount));
    const closest = detected.filter((d) => d.charges.some((t) => similar(-cents(t.amount), cents(setting.amount)))).sort((a, b) => distance(a) - distance(b))[0];
    detected = detected.filter((d) => d !== closest);
  }
  return [...marked, ...detected];
}

const typicalOf = (series: Transaction[]) => median(series.slice(0, 3).map((t) => -cents(t.amount)));

/** Charges per merchant from the last 13 months, newest first. */
function chargesByMerchant(txns: Transaction[]) {
  const start = historyStart(txns.reduce((latest, t) => (t.date > latest ? t.date : latest), ""));
  const byMerchant = new Map<string, Transaction[]>();
  for (const t of txns) {
    if (!isSpending(t) || cents(t.amount) >= 0 || t.date < start) continue;
    byMerchant.set(t.merchant_key, [...(byMerchant.get(t.merchant_key) ?? []), t]);
  }
  for (const charges of byMerchant.values()) charges.sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
  return byMerchant;
}

/** Recurring charges, largest monthly cost first, from the last 13 months of `txns`. */
export function detectRecurring(txns: Transaction[], settings: RecurringSetting[] = []): Recurring[] {
  const latestByAccount = new Map<string, string>();
  for (const t of txns) {
    if (t.date > (latestByAccount.get(t.account) ?? "")) latestByAccount.set(t.account, t.date);
  }

  const found: Recurring[] = [];
  for (const [merchantKey, charges] of chargesByMerchant(txns)) {
    const own = settings.filter((s) => s.merchant_key === merchantKey);
    for (const { charges: series, interval, setting } of applySettings(charges, own)) {
      const rule = RULES[interval];
      const last = series[0];
      const asOf = latestByAccount.get(last.account) ?? last.date;
      if (daysBetween(last.date, asOf) > rule.days * 1.5) continue; // stopped: probably cancelled

      const typicalCents = typicalOf(series);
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
        ids: series.map((t) => t.id),
        setting,
      });
    }
  }
  return found.sort((a, b) => b.monthlyCents - a.monthlyCents || a.merchant.localeCompare(b.merchant));
}

/** How often a charge the user is marking seems to repeat: the merchant's own rhythm, else the rhythm
 *  of its charges of a similar amount, else monthly. */
export function guessInterval(txns: Transaction[], charge: Pick<Transaction, "merchant_key" | "amount">): Interval {
  const charges = chargesByMerchant(txns).get(charge.merchant_key) ?? [];
  const alike = charges.filter((t) => similar(-cents(t.amount), -cents(charge.amount)));
  for (const gap of [charges.length >= 3 ? typicalGap(charges) : null, typicalGap(alike)]) {
    const interval = gap === null ? undefined : INTERVALS.find((name) => inBand(gap, name));
    if (interval) return interval;
  }
  return "monthly";
}

/** Charges marked as not recurring, with the merchant's name as it appears in `txns`. */
export function notRecurring(txns: Transaction[], settings: RecurringSetting[]) {
  const byMerchant = chargesByMerchant(txns);
  return settings.flatMap((s) => {
    const latest = byMerchant.get(s.merchant_key)?.[0];
    return s.interval === null && latest ? [{ setting: s, merchant: latest.merchant }] : [];
  });
}

export const totalMonthly = (items: Recurring[]) => items.reduce((sum, r) => sum + r.monthlyCents, 0);

/** Start of the history window: the first day of the month 13 months before the latest transaction. */
export const historyStart = (latest: string) => (latest ? addMonths(`${latest.slice(0, 7)}-01`, -13) : "");
