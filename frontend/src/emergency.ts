// Emergency fund (FIN-15): a number of months of needs, and how much of that is already saved.
// Pure functions in integer cents. Monthly needs come from monthlyNeeds in needs.ts.

export const PRESET_MONTHS = [3, 6, 9];
export const MAX_MONTHS = 120;

/** A typed number of months, or null unless it is a whole number from 1 to MAX_MONTHS. */
export function parseMonths(text: string): number | null {
  const trimmed = text.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const months = Number(trimmed);
  return months >= 1 && months <= MAX_MONTHS ? months : null;
}

/** A typed dollar amount such as "12,000" or "$950.50" in cents, or null if it isn't one. */
export function parseDollars(text: string): number | null {
  const match = /^\$?(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?$/.exec(text.trim());
  if (!match) return null;
  const cents = Number(match[1].replaceAll(",", "")) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  return cents < 1_000_000_000_000 ? cents : null; // the database holds up to 9,999,999,999.99
}

/** Cents as the exact decimal string the API takes. */
export const toAmount = (c: number) => `${Math.floor(c / 100)}.${String(c % 100).padStart(2, "0")}`;

export type EmergencyFund = {
  targetCents: number;
  /** Still to save; zero once the target is reached. */
  leftCents: number;
  /** Saved beyond the target; zero until it is reached. */
  extraCents: number;
  /** Share of the target saved, 0 to 100. Rounded down, so 100 always means reached. */
  percent: number;
};

/** Null when monthly needs are unknown or zero: there is no target to measure against. */
export function emergencyFund(monthlyNeedsCents: number | null, months: number, savedCents: number): EmergencyFund | null {
  if (monthlyNeedsCents === null || monthlyNeedsCents <= 0) return null;
  const targetCents = monthlyNeedsCents * months;
  return {
    targetCents,
    leftCents: Math.max(0, targetCents - savedCents),
    extraCents: Math.max(0, savedCents - targetCents),
    percent: Math.min(100, Math.max(0, Math.floor((savedCents * 100) / targetCents))),
  };
}
