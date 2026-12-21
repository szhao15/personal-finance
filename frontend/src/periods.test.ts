import { describe, expect, it } from "vitest";
import { categoryOf } from "./analytics";
import type { AccountType, Transaction } from "./api";
import {
  biggestChange,
  categoryRows,
  coloredCategories,
  incomeAndSpending,
  monthPeriod,
  monthlySpent,
  monthsBetween,
  pace,
  periodLabel,
  presetDates,
  rangePeriod,
  rangeProblem,
  spanOf,
  usualMonths,
  usualSpent,
  versusUsual,
  wholeDollars,
} from "./periods";

let id = 0;
const tx = (date: string, amount: string, category: string | null = "Food", account_type: AccountType = "credit_card", is_transfer = false): Transaction => ({
  id: id++,
  date,
  merchant: "SHOP",
  amount,
  category,
  is_transfer,
  account: "Card",
  account_type,
  merchant_key: "SHOP",
});

// Three full months, then November up to the 8th.
const sample = [
  tx("2026-08-01", "-100.00"),
  tx("2026-08-20", "-50.00"),
  tx("2026-09-05", "-130.00"),
  tx("2026-09-25", "-20.00", "Fun"),
  tx("2026-10-08", "-70.00"),
  tx("2026-10-31", "-80.00", "Fun"),
  tx("2026-11-03", "-160.00"),
  tx("2026-11-08", "-5.00", "Fun"),
];
const span = spanOf(sample)!;
const nov = monthPeriod("2026-11", span);
const oct = monthPeriod("2026-10", span);

describe("periods", () => {
  it("treats the latest month as partial and earlier months as whole", () => {
    expect(nov).toEqual({ start: "2026-11-01", end: "2026-11-08", month: "2026-11", partial: true });
    expect(oct).toEqual({ start: "2026-10-01", end: "2026-10-31", month: "2026-10", partial: false });
  });
  it("turns a range that is exactly one month into that month", () => {
    expect(rangePeriod("2026-10-01", "2026-10-31", span)).toEqual(oct);
    expect(rangePeriod("2026-11-01", "2026-11-08", span)).toEqual(nov);
    expect(rangePeriod("2026-10-01", "2026-10-30", span).month).toBeNull();
  });
  it("counts presets back from the last imported day, not from today", () => {
    expect(presetDates("this-month", span)).toEqual({ start: "2026-11-01", end: "2026-11-08" });
    expect(presetDates("3-months", span)).toEqual({ start: "2026-09-01", end: "2026-11-08" });
    expect(presetDates("ytd", span)).toEqual({ start: "2026-08-01", end: "2026-11-08" }); // nothing before August
    expect(presetDates("all", span)).toEqual({ start: "2026-08-01", end: "2026-11-08" });
  });
  it("follows the last purchase when a savings statement runs later than the cards", () => {
    const later = spanOf([...sample, tx("2026-11-28", "31.22", null, "savings")])!;
    expect(later).toEqual({ first: "2026-08-01", last: "2026-11-08", end: "2026-11-28" });
    expect(monthPeriod("2026-11", later)).toEqual(nov);
    expect(presetDates("all", later).end).toBe("2026-11-28"); // still reachable
    expect(rangeProblem("2026-11-20", "2026-11-28", later)).toBeNull();
  });
  it("explains ranges it can't use", () => {
    expect(rangeProblem("", "2026-10-01", span)).toMatch(/both/);
    expect(rangeProblem("2026-10-02", "2026-10-01", span)).toMatch(/before/);
    expect(rangeProblem("2025-01-01", "2025-02-01", span)).toMatch(/no transactions/);
    expect(rangeProblem("2026-10-01", "2026-10-01", span)).toBeNull();
  });
  it("lists months across a year boundary", () => {
    expect(monthsBetween("2025-11-15", "2026-02-01")).toEqual(["2025-11", "2025-12", "2026-01", "2026-02"]);
  });
  it("labels periods", () => {
    expect([nov, oct].map(periodLabel)).toEqual(["November 1 to 8", "October 2026"]);
    expect(periodLabel(rangePeriod("2026-09-02", "2026-10-05", span))).toBe("Sep 2 to Oct 5");
    expect(periodLabel(rangePeriod("2025-12-02", "2026-01-05", span))).toBe("Dec 2, 2025 to Jan 5, 2026");
  });
});

describe("usual", () => {
  it("averages up to three earlier months, to the same day when the month is partial", () => {
    expect(usualMonths("2026-11", span.first)).toEqual(["2026-10", "2026-09", "2026-08"]);
    expect(usualSpent(sample, nov, span.first)).toBe(10000); // by the 8th: 70 + 130 + 100
    expect(usualSpent(sample, oct, span.first)).toBe(15000); // whole months: 150 + 150
  });
  it("has nothing to compare the first month or a custom range with", () => {
    expect(usualSpent(sample, monthPeriod("2026-08", span), span.first)).toBeNull();
    expect(usualSpent(sample, rangePeriod("2026-09-02", "2026-10-05", span), span.first)).toBeNull();
  });
  it("skips a first month that was only partly imported", () => {
    expect(usualMonths("2026-11", "2026-08-15")).toEqual(["2026-10", "2026-09"]);
  });
});

describe("categories", () => {
  it("lists spending beside the usual amount, including usual ones with nothing yet", () => {
    const rows = categoryRows([...sample, tx("2026-10-02", "-30.00", "Gas")], nov, span.first, categoryOf);
    expect(rows).toEqual([
      { name: "Food", cents: 16000, usual: 10000 },
      { name: "Fun", cents: 500, usual: 0 },
      { name: "Gas", cents: 0, usual: 1000 },
    ]);
  });
  it("only says 'most of the difference' when the category explains it", () => {
    const row = (name: string, cents: number, usual: number) => ({ name, cents, usual });
    expect(biggestChange([row("A", 300, 100), row("B", 50, 0)], 250)).toMatchObject({ name: "A", isMost: true });
    expect(biggestChange([row("A", 300, 100), row("B", 0, 260)], -60)).toMatchObject({ name: "B", isMost: false });
    expect(biggestChange([row("A", 300, 100), row("B", 0, 150)], 50)).toMatchObject({ name: "A", isMost: false });
    expect(biggestChange([{ name: "A", cents: 300, usual: null }], 0)).toBeNull();
  });
  it("gives colors to at most eight categories, by all-time spending", () => {
    const many = Array.from({ length: 10 }, (_, i) => tx("2026-10-01", `-${10 + i}.00`, `C${i}`));
    const colored = coloredCategories([...many, tx("2026-10-01", "-999.00", null)], categoryOf, "Uncategorized");
    expect(colored).toHaveLength(8);
    expect(colored[0]).toBe("C9");
    expect(colored).not.toContain("Uncategorized");
  });
});

describe("over time", () => {
  it("shows up to six months ending with the chosen one, or every month in a range", () => {
    expect(monthlySpent(sample, nov, span.first).map((m) => [m.month, m.cents])).toEqual([
      ["2026-08", 15000],
      ["2026-09", 15000],
      ["2026-10", 15000],
      ["2026-11", 16500],
    ]);
    // Part months count only the days in the range.
    expect(monthlySpent(sample, rangePeriod("2026-09-10", "2026-10-10", span), span.first).map((m) => m.cents)).toEqual([2000, 7000]);
  });
  it("runs the total by day and stops at the last imported day", () => {
    const days = pace(sample, nov, span.first);
    expect(days).toHaveLength(30);
    expect(days[7]).toEqual({ day: 8, current: 165, usual: 100 });
    expect(days[8].current).toBeNull();
    expect(days[29].usual).toBe(150); // Oct 31 still counts in a 30-day month
  });
  it("leaves usual out when there is no history", () => {
    expect(pace(sample, monthPeriod("2026-08", span), span.first)[0].usual).toBeNull();
  });
  it("keeps income and transfers apart from spending", () => {
    const rows = [...sample, tx("2026-11-02", "900.00", "Income", "checking"), tx("2026-11-02", "300.00", null, "savings", true)];
    expect(incomeAndSpending(rows, nov)).toEqual({ income: 90000, hasIncome: true, spent: 16500 });
  });
});

describe("wording", () => {
  it("rounds to whole dollars and calls small differences usual", () => {
    expect(wholeDollars(261650)).toBe("$2,617");
    expect(wholeDollars(-1234)).toBe("−$12");
    expect(wholeDollars(-20)).toBe("$0");
    expect([versusUsual(499), versusUsual(-16000), versusUsual(3800)]).toEqual(["about usual", "$160 under usual", "$38 over usual"]);
  });
});
