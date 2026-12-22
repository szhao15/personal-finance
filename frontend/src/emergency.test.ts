import { describe, expect, it } from "vitest";
import { emergencyFund, MAX_MONTHS, parseDollars, parseMonths, PRESET_MONTHS, toAmount } from "./emergency";

describe("parseMonths", () => {
  it("accepts whole months in range", () => {
    expect(["1", " 4 ", "06", String(MAX_MONTHS)].map(parseMonths)).toEqual([1, 4, 6, MAX_MONTHS]);
  });
  it("rejects anything else", () => {
    for (const bad of ["", " ", "0", "-3", "4.5", "1e1", "six", "Infinity", String(MAX_MONTHS + 1)]) expect(parseMonths(bad)).toBeNull();
  });
});

describe("parseDollars", () => {
  it("reads amounts exactly", () => {
    expect(["0", "2500", "$12,000", "950.5", " 0.29 ", "9999999999.99"].map(parseDollars)).toEqual([0, 250_000, 1_200_000, 95_050, 29, 999_999_999_999]);
  });
  it("rejects anything else", () => {
    for (const bad of ["", "-5", "1.234", "1,2", "abc", "1e3", "10000000000"]) expect(parseDollars(bad)).toBeNull();
  });
  it("round-trips to the API's decimal string", () => {
    expect([0, 5, 95_050].map(toAmount)).toEqual(["0.00", "0.05", "950.50"]);
  });
});

describe("emergencyFund", () => {
  it("multiplies monthly needs by the preset and custom months", () => {
    expect([...PRESET_MONTHS, 4].map((m) => emergencyFund(200_050, m, 0)?.targetCents)).toEqual([600_150, 1_200_300, 1_800_450, 800_200]);
  });
  it("shows progress and what is left", () => {
    expect(emergencyFund(200_000, 6, 300_000)).toEqual({ targetCents: 1_200_000, leftCents: 900_000, extraCents: 0, percent: 25 });
  });
  it("handles nothing saved", () => {
    expect(emergencyFund(200_000, 3, 0)).toEqual({ targetCents: 600_000, leftCents: 600_000, extraCents: 0, percent: 0 });
  });
  it("does not round up to 100% one cent short", () => {
    expect(emergencyFund(200_000, 3, 599_999)).toMatchObject({ leftCents: 1, percent: 99 });
    expect(emergencyFund(200_000, 3, 600_000)).toMatchObject({ leftCents: 0, extraCents: 0, percent: 100 });
  });
  it("caps progress past the target and reports the extra", () => {
    expect(emergencyFund(200_000, 3, 750_000)).toEqual({ targetCents: 600_000, leftCents: 0, extraCents: 150_000, percent: 100 });
  });
  it("has no target without needs data, or when needs are zero or net refunds", () => {
    for (const none of [null, 0, -500]) expect(emergencyFund(none, 3, 100_000)).toBeNull();
  });
});
