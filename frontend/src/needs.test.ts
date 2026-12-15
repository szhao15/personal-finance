import { describe, expect, it } from "vitest";
import type { Category, Transaction } from "./api";
import { monthlyNeeds, needCategoryNames, needsWindow } from "./needs";

let id = 0;
const tx = (date: string, amount: string, category: string | null, is_transfer = false): Transaction => ({
  id: id++,
  date,
  merchant: "SHOP",
  merchant_key: "SHOP",
  amount,
  category,
  is_transfer,
  account: "Card",
});
const cat = (name: string, is_need = false, parent: string | null = null): Category => ({ id: id++, name, parent, is_need });

const categories = [
  cat("Home", true),
  cat("Rent", false, "Home"), // counts through its parent
  cat("Groceries", true),
  cat("Food & Drink"),
  cat("Coffee", false, "Food & Drink"),
];
const today = new Date(2026, 11, 14); // Dec 14 2026 -> Sep, Oct, Nov 2026

describe("need categories", () => {
  it("includes marked categories and subcategories of marked parents", () => {
    expect(needCategoryNames(categories)).toEqual(new Set(["Home", "Rent", "Groceries"]));
  });
  it("includes a marked subcategory of an unmarked parent", () => {
    expect(needCategoryNames([cat("Health"), cat("Insurance", true, "Health")])).toEqual(new Set(["Insurance"]));
  });
});

describe("needs window", () => {
  it("covers full calendar months before the current one", () => {
    expect(needsWindow(3, today)).toEqual({ start: "2026-09-01", end: "2026-11-30" });
    expect(needsWindow(1, today)).toEqual({ start: "2026-11-01", end: "2026-11-30" });
  });
  it("crosses a year", () => {
    expect(needsWindow(3, new Date(2026, 0, 31))).toEqual({ start: "2025-10-01", end: "2025-12-31" });
  });
  it("rejects a bad month count", () => {
    expect(() => needsWindow(0, today)).toThrow();
    expect(() => needsWindow(1.5, today)).toThrow();
  });
});

describe("monthly needs", () => {
  it("averages need spending, counting a subcategory of a need parent", () => {
    const txns = [
      tx("2026-09-01", "-1500.00", "Rent"),
      tx("2026-10-01", "-1500.00", "Rent"),
      tx("2026-11-01", "-1500.00", "Rent"),
      tx("2026-10-12", "-90.30", "Groceries"),
      tx("2026-11-03", "-5.00", "Coffee"), // not a need
      tx("2026-11-04", "-12.00", null), // uncategorized: not a need
    ];
    const result = monthlyNeeds(txns, categories, 3, today);
    expect(result.monthlyCents).toBe(153010); // (450000 + 9030) / 3
    expect(result.byCategory).toEqual([
      { name: "Rent", cents: 150000 },
      { name: "Groceries", cents: 3010 },
    ]);
    expect(result).toMatchObject({ start: "2026-09-01", end: "2026-11-30", months: 3 });
  });

  it("excludes transfers and nets refunds", () => {
    const txns = [
      tx("2026-10-05", "-100.00", "Groceries"),
      tx("2026-10-06", "40.00", "Groceries"), // refund
      tx("2026-10-07", "-999.00", "Home", true), // transfer
    ];
    expect(monthlyNeeds(txns, categories, 3, today).monthlyCents).toBe(2000); // 60.00 / 3
  });

  it("excludes the partial current month and months before the window", () => {
    const txns = [
      tx("2026-12-01", "-300.00", "Groceries"),
      tx("2026-08-31", "-300.00", "Groceries"),
      tx("2026-11-30", "-30.00", "Groceries"),
      tx("2026-09-01", "-30.00", "Groceries"),
    ];
    expect(monthlyNeeds(txns, categories, 3, today).monthlyCents).toBe(2000);
  });

  it("counts months with no spending as zero", () => {
    const txns = [tx("2026-11-10", "-600.00", "Groceries")];
    expect(monthlyNeeds(txns, categories, 3, today).monthlyCents).toBe(20000);
    expect(monthlyNeeds(txns, categories, 6, today).monthlyCents).toBe(10000);
  });

  it("is zero with no needs or no data", () => {
    expect(monthlyNeeds([], categories, 3, today)).toMatchObject({ monthlyCents: 0, byCategory: [] });
    const unmarked = categories.map((c) => ({ ...c, is_need: false }));
    expect(monthlyNeeds([tx("2026-11-01", "-50.00", "Groceries")], unmarked, 3, today).monthlyCents).toBe(0);
  });
});
