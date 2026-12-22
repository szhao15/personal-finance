import { describe, expect, it } from "vitest";
import type { AccountType, Category, Transaction } from "./api";
import { monthlyNeeds, needCategoryNames } from "./needs";

let id = 0;
const tx = (date: string, amount: string, category: string | null, is_transfer = false, account_type: AccountType = "credit_card"): Transaction => ({
  id: id++,
  date,
  merchant: "SHOP",
  merchant_key: "SHOP",
  amount,
  category,
  is_transfer,
  account: "Card",
  account_type,
});
const cat = (name: string, is_need = false, parent: string | null = null): Category => ({ id: id++, name, parent, is_need });

const categories = [
  cat("Home", true),
  cat("Rent", false, "Home"), // counts through its parent
  cat("Groceries", true),
  cat("Food & Drink"),
  cat("Coffee", false, "Food & Drink"),
];
// Data from August 1 to November 8: the full months are August, September and October.
const covers = [tx("2026-08-01", "-1.00", "Coffee"), tx("2026-11-08", "-1.00", "Coffee")];

describe("need categories", () => {
  it("includes marked categories and subcategories of marked parents", () => {
    expect(needCategoryNames(categories)).toEqual(new Set(["Home", "Rent", "Groceries"]));
  });
  it("includes a marked subcategory of an unmarked parent", () => {
    expect(needCategoryNames([cat("Health"), cat("Insurance", true, "Health")])).toEqual(new Set(["Insurance"]));
  });
});

describe("monthly needs", () => {
  it("averages need spending, counting a subcategory of a need parent", () => {
    const txns = [
      ...covers,
      tx("2026-08-02", "-1500.00", "Rent"),
      tx("2026-09-01", "-1500.00", "Rent"),
      tx("2026-10-01", "-1500.00", "Rent"),
      tx("2026-10-12", "-90.30", "Groceries"),
      tx("2026-10-04", "-12.00", null), // uncategorized: not a need
    ];
    expect(monthlyNeeds(txns, categories)).toEqual({
      cents: 153010, // (450000 + 9030) / 3
      byCategory: [
        { name: "Rent", cents: 150000 },
        { name: "Groceries", cents: 3010 },
      ],
      months: [
        { month: "2026-08", cents: 150000 },
        { month: "2026-09", cents: 150000 },
        { month: "2026-10", cents: 159030 },
      ],
    });
  });

  it("leaves out transfers and bank deposits, and nets refunds", () => {
    const txns = [
      ...covers,
      tx("2026-10-05", "-100.00", "Groceries"),
      tx("2026-10-06", "40.00", "Groceries"), // card refund
      tx("2026-10-07", "-999.00", "Home", true), // transfer
      tx("2026-10-08", "500.00", "Home", false, "checking"), // deposit
    ];
    expect(monthlyNeeds(txns, categories)!.cents).toBe(2000); // 60.00 / 3
  });

  it("leaves out months the data only partly covers", () => {
    const txns = [
      tx("2026-08-20", "-300.00", "Groceries"), // first import starts mid-month
      tx("2026-09-01", "-30.00", "Groceries"),
      tx("2026-10-31", "-50.00", "Groceries"),
      tx("2026-11-08", "-300.00", "Groceries"), // latest month so far
    ];
    const result = monthlyNeeds(txns, categories)!;
    expect(result.months.map((m) => m.month)).toEqual(["2026-09", "2026-10"]);
    expect(result.cents).toBe(4000);
  });

  it("includes the latest month when it is complete, and respects the limit", () => {
    const txns = [tx("2026-09-01", "-10.00", "Groceries"), tx("2026-10-31", "-50.00", "Groceries")];
    expect(monthlyNeeds(txns, categories)!.cents).toBe(3000);
    expect(monthlyNeeds(txns, categories, 1)).toMatchObject({ cents: 5000, months: [{ month: "2026-10" }] });
  });

  it("counts a covered month with no need spending as zero", () => {
    expect(monthlyNeeds([...covers, tx("2026-10-10", "-600.00", "Groceries")], categories)!.cents).toBe(20000);
  });

  it("has no answer without a full month, and is zero with nothing marked", () => {
    expect(monthlyNeeds([], categories)).toBeNull();
    expect(monthlyNeeds([tx("2026-11-02", "-50.00", "Groceries"), tx("2026-11-08", "-5.00", "Groceries")], categories)).toBeNull();
    const unmarked = categories.map((c) => ({ ...c, is_need: false }));
    expect(monthlyNeeds([...covers, tx("2026-10-01", "-50.00", "Groceries")], unmarked)).toMatchObject({ cents: 0, byCategory: [] });
  });
});
