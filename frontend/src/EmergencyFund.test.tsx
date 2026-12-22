import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Category, EmergencyFundSettings, Transaction } from "./api";
import { EmergencyFundForm, EmergencyFundSentence } from "./EmergencyFund";

const text = (html: string) => html.replace(/<[^>]*>/g, "").replaceAll("&#x27;", "'");
const settings = (over: Partial<EmergencyFundSettings> = {}): EmergencyFundSettings => ({ months: 6, monthly_needs: null, saved: null, saved_at: null, ...over });
const categories: Category[] = [{ id: 1, name: "Rent", parent: null, is_need: true }];
const rent = (id: number, date: string): Transaction => ({
  id, date, merchant: "Landlord", merchant_key: "LANDLORD", amount: "-2000.00", category: "Rent", is_transfer: false, account: "Card", account_type: "credit_card",
});
const txns = [rent(1, "2026-08-01"), rent(2, "2026-09-01"), rent(3, "2026-10-01"), rent(4, "2026-11-01")];

const sentence = (over: Partial<EmergencyFundSettings>, rows = txns) =>
  text(renderToStaticMarkup(<EmergencyFundSentence txns={rows} categories={categories} settings={settings(over)} onSave={() => {}} />));
const form = (over: Partial<EmergencyFundSettings>, average: number | null = 200_000) =>
  renderToStaticMarkup(<EmergencyFundForm average={average} settings={settings(over)} onSave={() => {}} />);

describe("EmergencyFundSentence", () => {
  it("uses average needs, and never calls a missing amount zero saved", () => {
    expect(sentence({})).toContain("covering 6 months of needs would be $12,000. Open it to add what you’ve saved.");
  });
  it("shows progress, including nothing saved", () => {
    expect(sentence({ saved: "3000.00" })).toContain("You’ve saved $3,000 of the $12,000 emergency fund that covers 6 months of needs, or 25%.");
    expect(sentence({ saved: "0.00" })).toContain("You’ve saved $0 of the $12,000");
  });
  it("prefers the typed monthly amount and custom months", () => {
    expect(sentence({ months: 4, monthly_needs: "1500.00", saved: "0.00" })).toContain("of the $6,000 emergency fund that covers 4 months");
  });
  it("says when the target is passed", () => {
    expect(sentence({ months: 3, saved: "7000.00" })).toContain("Your emergency fund is full: $7,000 saved, and 3 months of needs is $6,000.");
  });
  it("asks for an amount without needs data, and works once there is one", () => {
    expect(sentence({ saved: "500.00" }, [])).toContain("enter a monthly amount");
    expect(sentence({ monthly_needs: "1000.00", saved: "1500.00" }, [])).toContain("$1,500 of the $6,000");
  });
});

describe("EmergencyFundForm", () => {
  it("marks the chosen preset, or none for a custom number", () => {
    expect(form({ months: 9 })).toMatch(/aria-pressed="true">9</);
    expect(form({ months: 4 })).not.toContain('aria-pressed="true"');
  });
  it("caps the bar past the target and shows the extra", () => {
    const html = form({ months: 3, saved: "7500.00" });
    expect(html).toContain('aria-valuenow="100"');
    expect(text(html)).toContain("$1,500 more than you need.");
  });
  it("explains when there is no average, and shows no progress", () => {
    const html = form({}, null);
    expect(text(html)).toContain("No average yet");
    expect(html).not.toContain("progressbar");
  });
});
