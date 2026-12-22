import { useMemo, useState, type FormEvent } from "react";
import { cents } from "./analytics";
import type { Category, EmergencyFundInput, EmergencyFundSettings, Transaction } from "./api";
import { emergencyFund, MAX_MONTHS, parseDollars, parseMonths, PRESET_MONTHS, toAmount } from "./emergency";
import { monthlyNeeds } from "./needs";
import { wholeDollars } from "./periods";
import { Sentence } from "./ui";

const monthsOf = (n: number) => `${n} ${n === 1 ? "month" : "months"}`;

/** How much an emergency fund needs to hold, and how much of it is saved. */
export function EmergencyFundSentence({ txns, categories, settings, onSave }: {
  txns: Transaction[];
  categories: Category[];
  settings: EmergencyFundSettings;
  onSave: (settings: EmergencyFundInput) => void;
}) {
  const average = useMemo(() => monthlyNeeds(txns, categories)?.cents ?? null, [txns, categories]);
  const saved = settings.saved === null ? null : cents(settings.saved);
  const fund = emergencyFund(settings.monthly_needs === null ? average : cents(settings.monthly_needs), settings.months, saved ?? 0);
  const months = monthsOf(settings.months);

  return (
    <Sentence panels={{ fund: () => <EmergencyFundForm average={average} settings={settings} onSave={onSave} /> }}>
      {(figure) => {
        if (!fund) return <>There isn’t enough spending on needs to plan an emergency fund yet. You can {figure("fund", "enter a monthly amount")}.</>;
        const target = figure("fund", wholeDollars(fund.targetCents));
        if (saved === null) return <>An emergency fund covering {months} of needs would be {target}. Open it to add what you’ve saved.</>;
        if (fund.leftCents > 0) return <>You’ve saved {wholeDollars(saved)} of the {target} emergency fund that covers {months} of needs, or {fund.percent}%.</>;
        return <>Your emergency fund is full: {wholeDollars(saved)} saved, and {months} of needs is {target}.</>;
      }}
    </Sentence>
  );
}

/** Nothing is stored until Save; the progress shown follows what is typed. */
export function EmergencyFundForm({ average, settings, onSave }: {
  average: number | null;
  settings: EmergencyFundSettings;
  onSave: (settings: EmergencyFundInput) => void;
}) {
  const [monthsText, setMonths] = useState(String(settings.months));
  const [needsText, setNeeds] = useState(settings.monthly_needs ?? "");
  const [savedText, setSaved] = useState(settings.saved ?? "");

  const months = parseMonths(monthsText);
  const needs = parseDollars(needsText);
  const saved = parseDollars(savedText);
  const needsOk = needsText.trim() === "" || (needs !== null && needs > 0);
  const savedOk = savedText.trim() === "" || saved !== null;
  const hasAverage = average !== null && average > 0;
  const fund = months !== null && needsOk && savedOk ? emergencyFund(needs ?? average, months, saved ?? 0) : null;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (months === null || !needsOk || !savedOk) return;
    onSave({ months, monthly_needs: needs === null ? null : toAmount(needs), saved: saved === null ? null : toAmount(saved) });
  };

  return (
    <form className="fund" onSubmit={submit}>
      <fieldset>
        <legend>Months to cover</legend>
        <div className="row">
          {PRESET_MONTHS.map((m) => (
            <button key={m} type="button" className={m === months ? "" : "secondary"} aria-pressed={m === months} onClick={() => setMonths(String(m))}>
              {m}
            </button>
          ))}
          <label>
            or <input className="months" inputMode="numeric" aria-label="Number of months" aria-invalid={months === null} value={monthsText} onChange={(e) => setMonths(e.target.value)} />
          </label>
        </div>
        {months === null && <p className="error small" role="alert">Enter a whole number of months from 1 to {MAX_MONTHS}.</p>}
      </fieldset>

      <label className="field">
        Monthly needs
        <input inputMode="decimal" placeholder={hasAverage ? wholeDollars(average) : "$"} aria-invalid={!needsOk} value={needsText} onChange={(e) => setNeeds(e.target.value)} />
        {needsOk ? (
          <span className="muted small">
            {hasAverage
              ? `Leave empty to use ${wholeDollars(average)}, your average spending on needs across all accounts.`
              : "No average yet: it takes a full month of imported spending in categories marked as needs."}
          </span>
        ) : (
          <span className="error small" role="alert">Enter an amount above zero, such as 2,500.</span>
        )}
      </label>

      <label className="field">
        Already saved for emergencies
        <input inputMode="decimal" placeholder="$" aria-invalid={!savedOk} value={savedText} onChange={(e) => setSaved(e.target.value)} />
        {savedOk ? (
          <span className="muted small">
            {settings.saved_at
              ? `Last changed ${new Date(settings.saved_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}.`
              : "Statements don’t include your balance, so enter it yourself."}
          </span>
        ) : (
          <span className="error small" role="alert">Enter an amount such as 5,000, or 0.</span>
        )}
      </label>

      {fund && (
        <div>
          <div className="track" role="progressbar" aria-label="Emergency fund saved" aria-valuenow={fund.percent} aria-valuemin={0} aria-valuemax={100}>
            <span className="fill" style={{ width: `${fund.percent}%` }} />
          </div>
          <p className="muted small">
            {fund.percent}% of {wholeDollars(fund.targetCents)}.{" "}
            {fund.leftCents > 0 ? `${wholeDollars(fund.leftCents)} to go.` : fund.extraCents > 0 ? `${wholeDollars(fund.extraCents)} more than you need.` : "Target reached."}
          </p>
        </div>
      )}
      <div>
        <button disabled={months === null || !needsOk || !savedOk}>Save</button>
      </div>
    </form>
  );
}
