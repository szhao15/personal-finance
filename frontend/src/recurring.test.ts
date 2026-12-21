import { describe, expect, it } from "vitest";
import type { Transaction } from "./api";
import { addMonths, detectRecurring, historyStart, totalMonthly } from "./recurring";

let id = 0;
const tx = (date: string, amount: string, merchant: string, opts: Partial<Transaction> = {}): Transaction => ({
  id: id++,
  date,
  merchant,
  merchant_key: merchant,
  amount,
  category: "Entertainment",
  is_transfer: false,
  account: "Card",
  account_type: "credit_card",
  ...opts,
});
const monthly = (merchant: string, amount: string, months: string[], day = "03", opts: Partial<Transaction> = {}) =>
  months.map((m) => tx(`${m}-${day}`, amount, merchant, opts));
const MONTHS = ["2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11"];

describe("detectRecurring", () => {
  it("finds a monthly subscription with its next date and monthly cost", () => {
    const [r] = detectRecurring(monthly("STREAMFLIX", "-15.49", MONTHS));
    expect(r).toMatchObject({
      merchant: "STREAMFLIX",
      category: "Entertainment",
      interval: "monthly",
      typicalCents: 1549,
      count: 6,
      lastDate: "2026-11-03",
      nextDate: "2026-12-03",
      monthlyCents: 1549,
    });
  });

  it("tolerates posting delays and month lengths", () => {
    const dates = ["2026-07-31", "2026-09-01", "2026-09-30", "2026-11-02"];
    const result = detectRecurring(dates.map((d) => tx(d, "-45.00", "GYM")));
    expect(result.map((r) => r.interval)).toEqual(["monthly"]);
  });

  it("finds a yearly charge from two charges and divides it by 12", () => {
    const [r] = detectRecurring([tx("2025-11-20", "-119.00", "CLOUD BACKUP"), tx("2026-11-18", "-119.00", "CLOUD BACKUP")]);
    expect(r).toMatchObject({ interval: "yearly", typicalCents: 11900, monthlyCents: 992, nextDate: "2027-11-18" });
  });

  it("finds weekly and quarterly charges", () => {
    const weekly = ["2026-10-19", "2026-10-26", "2026-11-02", "2026-11-09"].map((d) => tx(d, "-60.00", "MEAL KIT"));
    const quarterly = ["2026-02-15", "2026-05-15", "2026-08-15", "2026-11-15"].map((d) => tx(d, "-30.00", "WATER FILTER"));
    const result = detectRecurring([...weekly, ...quarterly]);
    expect(result.map((r) => [r.merchant, r.interval, r.monthlyCents])).toEqual([
      ["MEAL KIT", "weekly", 26000], // $60 × 52 / 12
      ["WATER FILTER", "quarterly", 1000],
    ]);
  });

  it("ignores a merchant visited at irregular intervals", () => {
    const dates = ["2026-06-02", "2026-06-09", "2026-07-20", "2026-08-01", "2026-10-15"];
    expect(detectRecurring(dates.map((d) => tx(d, "-12.00", "BURRITO BAR")))).toEqual([]);
  });

  it("needs at least three monthly charges", () => {
    expect(detectRecurring(monthly("NEW SUB", "-9.99", ["2026-10", "2026-11"]))).toEqual([]);
  });

  it("follows a small amount drift and reports recent amounts", () => {
    const amounts = ["-50.00", "-52.10", "-49.80", "-53.40", "-55.00", "-56.20"];
    const [r] = detectRecurring(MONTHS.map((m, i) => tx(`${m}-18`, amounts[i], "ELECTRIC CO")));
    expect(r).toMatchObject({ interval: "monthly", count: 6, typicalCents: 5500 });
  });

  it("ignores a monthly bill whose amount swings widely", () => {
    const amounts = ["-61.00", "-128.00", "-75.00", "-110.00", "-64.00", "-97.00"];
    expect(detectRecurring(MONTHS.map((m, i) => tx(`${m}-18`, amounts[i], "ELECTRIC CO")))).toEqual([]);
  });

  it("skips one-off purchases at a subscription merchant", () => {
    const txns = [...monthly("APP STORE", "-2.99", MONTHS), tx("2026-08-20", "-49.99", "APP STORE")];
    const [r] = detectRecurring(txns);
    expect(r).toMatchObject({ interval: "monthly", typicalCents: 299, count: 6 });
  });

  it("finds two subscriptions at the same merchant", () => {
    const far = detectRecurring([...monthly("APP STORE", "-2.99", MONTHS, "05"), ...monthly("APP STORE", "-14.99", MONTHS, "20")]);
    expect(far.map((r) => [r.typicalCents, r.interval])).toEqual([[1499, "monthly"], [299, "monthly"]]);
    // Close enough in price to look like one series, on different days.
    const close = detectRecurring([...monthly("APP STORE", "-9.99", MONTHS, "05"), ...monthly("APP STORE", "-10.99", MONTHS, "20")]);
    expect(close.map((r) => r.typicalCents)).toEqual([1099, 999]);
  });

  it("finds a subscription when the newest charge is a one-off", () => {
    const result = detectRecurring([...monthly("APP STORE", "-2.99", MONTHS), tx("2026-11-06", "-49.99", "APP STORE")]);
    expect(result.map((r) => r.typicalCents)).toEqual([299]);
  });

  it("doesn't count an old price after a price change", () => {
    const old = monthly("STREAMFLIX", "-10.00", MONTHS.slice(0, 3));
    const now = monthly("STREAMFLIX", "-15.00", MONTHS.slice(3));
    expect(detectRecurring([...old, ...now]).map((r) => r.typicalCents)).toEqual([1500]);
  });

  it("finds a bill paid from checking and ignores deposits", () => {
    const rent = monthly("RENT", "-900.00", MONTHS, "01", { account_type: "checking" });
    const pay = monthly("EMPLOYER", "2000.00", MONTHS, "15", { account_type: "checking" });
    expect(detectRecurring([...rent, ...pay]).map((r) => r.merchant)).toEqual(["RENT"]);
  });

  it("excludes transfers and refunds", () => {
    const payments = monthly("PAYMENT THANK YOU", "1450.00", MONTHS, "02", { is_transfer: true });
    const outgoingTransfers = monthly("TRANSFER TO SAVINGS", "-500.00", MONTHS, "01", { is_transfer: true });
    const credits = monthly("CASHBACK", "5.00", MONTHS);
    expect(detectRecurring([...payments, ...outgoingTransfers, ...credits])).toEqual([]);
  });

  it("drops a subscription that stopped, judged by the account's newest transaction", () => {
    const old = monthly("OLD GYM", "-45.00", ["2026-03", "2026-04", "2026-05", "2026-06"]);
    const recent = tx("2026-11-07", "-5.00", "COFFEE");
    expect(detectRecurring([...old, recent])).toEqual([]);
    // Without newer transactions in the account, the data may just be old: still shown.
    expect(detectRecurring(old)).toHaveLength(1);
  });

  it("sums the monthly cost, largest first", () => {
    const result = detectRecurring([
      ...monthly("STREAMFLIX", "-15.49", MONTHS),
      ...monthly("GYM", "-45.00", MONTHS, "01"),
    ]);
    expect(result.map((r) => r.merchant)).toEqual(["GYM", "STREAMFLIX"]);
    expect(totalMonthly(result)).toBe(6049);
  });
});

describe("date helpers", () => {
  it("adds months and clamps to the month's end", () => {
    expect(addMonths("2026-01-31", 1)).toBe("2026-02-28");
    expect(addMonths("2026-11-15", 3)).toBe("2027-02-15");
  });

  it("starts the history 13 months back on the 1st", () => {
    expect(historyStart("2026-12-14")).toBe("2025-11-01");
    expect(historyStart("")).toBe("");
  });
});
