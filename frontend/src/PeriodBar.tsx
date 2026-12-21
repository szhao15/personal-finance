import { useState, type FormEvent } from "react";
import { prevMonth, type Preset } from "./analytics";
import type { Account } from "./api";
import { nextMonth, periodLabel, presetDates, rangeProblem, shortDate, type Period, type Span } from "./periods";
import { Icon, Popover } from "./ui";

const RANGES: [Exclude<Preset, "custom">, string][] = [
  ["this-month", "Latest month"],
  ["3-months", "Last 3 months"],
  ["ytd", "This year"],
  ["all", "Everything"],
];

/** Month arrows, the account filter and, when `onRange` is given, a picker for any dates. */
export function PeriodBar({ period, span, onMonth, onRange, accounts, accountIds, onAccounts }: {
  period: Period;
  span: Span;
  onMonth: (month: string) => void;
  onRange?: (start: string, end: string) => void;
  accounts: Account[];
  accountIds: number[];
  onAccounts: (ids: number[]) => void;
}) {
  // From a custom range, the arrows step from the month it ends in.
  const month = period.end.slice(0, 7);
  const toggle = (id: number) => {
    const next = accountIds.includes(id) ? accountIds.filter((x) => x !== id) : [...accountIds, id];
    onAccounts(next.length === accounts.length ? [] : next); // every account = no filter
  };
  const label = periodLabel(period);
  return (
    <div className="period-bar">
      <button type="button" className="plain step" aria-label="Previous month" disabled={month <= span.first.slice(0, 7)} onClick={() => onMonth(prevMonth(month))}>
        <Icon name="back" size={18} />
      </button>
      {onRange ? (
        <Popover label={label} name="Choose dates">
          {(close) => <DatePicker period={period} span={span} onPick={(a, b) => { onRange(a, b); close(); }} />}
        </Popover>
      ) : (
        <strong className="period-name">{label}</strong>
      )}
      <button type="button" className="plain step" aria-label="Next month" disabled={month >= span.last.slice(0, 7)} onClick={() => onMonth(nextMonth(month))}>
        <Icon name="forward" size={18} />
      </button>
      {accounts.length > 1 && (
        <Popover label={accountIds.length === 0 ? "All accounts" : accountIds.length === 1 ? accounts.find((a) => a.id === accountIds[0])?.name : `${accountIds.length} accounts`} name="Choose accounts">
          {() => (
            <div className="choices">
              <label className="check">
                <input type="checkbox" checked={accountIds.length === 0} onChange={() => onAccounts([])} /> All accounts
              </label>
              {accounts.map((a) => (
                <label key={a.id} className="check">
                  <input type="checkbox" checked={accountIds.includes(a.id)} onChange={() => toggle(a.id)} />
                  {a.name}
                  {a.last4 ? ` ••${a.last4}` : ""}
                </label>
              ))}
            </div>
          )}
        </Popover>
      )}
    </div>
  );
}

function DatePicker({ period, span, onPick }: { period: Period; span: Span; onPick: (start: string, end: string) => void }) {
  const [start, setStart] = useState(period.start);
  const [end, setEnd] = useState(period.end);
  const [problem, setProblem] = useState<string | null>(null);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const p = rangeProblem(start, end, span);
    setProblem(p);
    if (!p) onPick(start, end);
  };
  const years = span.first.slice(0, 4) !== span.last.slice(0, 4);
  return (
    <>
      {RANGES.map(([preset, name]) => {
        const r = presetDates(preset, span);
        return (
          <button key={preset} type="button" className="plain preset" aria-current={r.start === period.start && r.end === period.end} onClick={() => onPick(r.start, r.end)}>
            <span>{name}</span>
            <span className="muted">{shortDate(r.start, years)} to {shortDate(r.end, years)}</span>
          </button>
        );
      })}
      <form className="dates" onSubmit={submit} noValidate>
        <label>From <input type="date" value={start} onChange={(e) => setStart(e.target.value)} /></label>
        <label>To <input type="date" value={end} onChange={(e) => setEnd(e.target.value)} /></label>
        {problem && <p className="error" role="alert">{problem}</p>}
        <button>Show these dates</button>
      </form>
      <p className="muted small">Your statements cover {shortDate(span.first, true)} to {shortDate(span.last, true)}.</p>
    </>
  );
}
