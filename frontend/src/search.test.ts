import { describe, expect, it } from "vitest";
import { filterByCategories } from "./analytics";
import type { Transaction } from "./api";
import { NO_FILTERS, isFiltering, limitProblem, parseLimit, searchTransactions, type TableFilters } from "./search";

const tx = (id: number, merchant: string, amount: string, category: string | null = null): Transaction => ({
  id,
  date: "2026-11-08",
  merchant,
  amount,
  category,
  is_transfer: false,
  account: "Card",
  account_type: "credit_card",
  merchant_key: merchant,
});

const rows = [
  tx(1, "WHOLE FOODS MARKET #12", "-50.00", "Groceries"),
  tx(2, "Whole Foods Market #12", "50.00", "Groceries"),
  tx(3, "BLUE BOTTLE COFFEE", "-6.75", "Dining"),
  tx(4, "CITY FOODS (CAFE)", "-120.10", "Dining"),
  tx(5, "PAYROLL", "2400.00"),
];
const found = (filters: Partial<TableFilters>, from = rows) => searchTransactions(from, { ...NO_FILTERS, ...filters }).map((t) => t.id);

describe("text search", () => {
  it("keeps everything when blank", () => {
    expect(found({})).toEqual([1, 2, 3, 4, 5]);
    expect(found({ text: "   " })).toEqual([1, 2, 3, 4, 5]);
  });
  it("ignores case and extra spaces", () => {
    expect(found({ text: "  whole   FOODS " })).toEqual([1, 2]);
  });
  it("matches part of a word, and needs every word in any order", () => {
    expect(found({ text: "food" })).toEqual([1, 2, 4]);
    expect(found({ text: "market whole" })).toEqual([1, 2]);
    expect(found({ text: "whole coffee" })).toEqual([]);
  });
  it("treats symbols as plain text", () => {
    expect(found({ text: "(cafe)" })).toEqual([4]);
    expect(found({ text: ".*" })).toEqual([]);
  });
});

describe("amount limits", () => {
  it("matches the size of the amount, money in or out", () => {
    expect(found({ min: "50", max: "50" })).toEqual([1, 2]);
  });
  it("works with only one limit, and includes the limit itself", () => {
    expect(found({ min: "120.10" })).toEqual([4, 5]);
    expect(found({ min: "120.11" })).toEqual([5]);
    expect(found({ max: "6.75" })).toEqual([3]);
    expect(found({ max: "6.74" })).toEqual([]);
  });
  it("treats zero as a limit, not as blank", () => {
    expect(found({ max: "0" })).toEqual([]);
    expect(found({ min: "0" })).toEqual([1, 2, 3, 4, 5]);
  });
  it("leaves out limits it can't use, but still searches the text", () => {
    expect(found({ min: "abc", max: "10" })).toEqual([1, 2, 3, 4, 5]);
    expect(found({ min: "100", max: "50" })).toEqual([1, 2, 3, 4, 5]);
    expect(found({ min: "100", max: "50", text: "coffee" })).toEqual([3]);
  });
});

it("combines text, amounts and the category filter", () => {
  expect(found({ text: "foods", min: "100" })).toEqual([4]);
  expect(found({ text: "foods", max: "60" }, filterByCategories(rows, ["Groceries"]))).toEqual([1, 2]);
  expect(found({ text: "foods", max: "60" }, filterByCategories(rows, ["Dining"]))).toEqual([]);
});

describe("parseLimit", () => {
  it.each([
    ["50", 5000],
    ["$1,234.50", 123450],
    ["1234.5", 123450],
    [".99", 99],
    ["50.", 5000],
    ["0", 0],
    [" 19.99 ", 1999],
    ["", null],
    ["  ", null],
    ["abc", undefined],
    ["-50", undefined],
    ["12.345", undefined],
    ["1,23", undefined],
    ["1e3", undefined],
    ["$", undefined],
    [".", undefined],
  ])("reads %j as %j", (typed, expected) => {
    expect(parseLimit(typed)).toBe(expected);
  });
});

describe("limitProblem", () => {
  it("accepts blank, single and equal limits", () => {
    for (const [min, max] of [["", ""], ["5", ""], ["", "5"], ["5", "5.00"]]) expect(limitProblem({ min, max })).toBeNull();
  });
  it("explains an amount it can't read and a minimum above the maximum", () => {
    expect(limitProblem({ min: "", max: "abc" })).toMatch(/Enter amounts like/);
    expect(limitProblem({ min: "100", max: "50" })).toMatch(/minimum is more than the maximum/);
  });
});

it("knows when anything is being filtered", () => {
  expect(isFiltering(NO_FILTERS)).toBe(false);
  expect(isFiltering({ ...NO_FILTERS, text: " " })).toBe(false);
  expect(isFiltering({ ...NO_FILTERS, category: "Dining" })).toBe(true);
  expect(isFiltering({ ...NO_FILTERS, max: "0" })).toBe(true);
});
