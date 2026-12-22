import { useId, useMemo, useRef, useState } from "react";
import { UNCATEGORIZED, categoryOf, cents, filterByCategories, isSpending, spendBy, totalSpent, type Parents } from "./analytics";
import type { Category, Interval, RecurringSetting, Transaction } from "./api";
import { MonthBars, OTHER, Pie, categoryColor, percent } from "./Charts";
import { categoryRows, monthName, monthlySpent, periodLabel, usualSpent, versusUsual, wholeDollars, within, type Key, type Period } from "./periods";
import { INTERVAL_LABELS, detectRecurring, guessInterval, notRecurring, type Recurring } from "./recurring";
import { RecurringSentence } from "./RecurringSentence";
import { NO_FILTERS, isFiltering, limitProblem, parseLimit, searchTransactions, type TableFilters } from "./search";
import { TransactionTable, type Row as TableRow } from "./TransactionTable";
import { PurchaseList, Row, Sentence } from "./ui";

/** Where the money went, by category, for a month or any dates. */
export function Spending({ txns, period, first, keyOf, colored, categories, parents, filters, onFilters, onCategoryChange, recurringSettings, onRecurring, onRecurringClear }: {
  txns: Transaction[];
  period: Period;
  first: string;
  keyOf: Key;
  colored: string[];
  categories: Category[];
  parents: Parents;
  filters: TableFilters;
  onFilters: (filters: TableFilters) => void;
  onCategoryChange: (row: TableRow, category: string | null) => void;
  recurringSettings: RecurringSetting[];
  onRecurring: (merchantKey: string, amount: string, interval: Interval | null) => void;
  onRecurringClear: (setting: RecurringSetting) => void;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [leaveOut, setLeaveOut] = useState(false);

  const inPeriod = useMemo(() => within(txns, period), [txns, period]);
  const spent = totalSpent(inPeriod);
  const usual = useMemo(() => usualSpent(txns, period, first), [txns, period, first]);
  const rows = useMemo(() => categoryRows(txns, period, first, keyOf), [txns, period, first, keyOf]);
  const max = Math.max(...rows.map((r) => Math.max(r.cents, r.usual ?? 0)), 1);
  const merchants = useMemo(() => spendBy(inPeriod, (t) => t.merchant).slice(0, 10), [inPeriod]);

  // Slices keep the color order, not size order, so they don't jump around between months.
  const positive = rows.filter((r) => r.cents > 0);
  const biggest = positive[0];
  const dominates = positive.length > 2 && biggest.cents > spent * 0.45;
  const shown = positive.filter((r) => !(leaveOut && dominates && r === biggest));
  const rest = shown.filter((r) => !colored.includes(r.name) && r.name !== UNCATEGORIZED);
  const slices = [
    ...[...colored, UNCATEGORIZED].flatMap((name) => shown.filter((r) => r.name === name)),
    ...(rest.length ? [{ name: OTHER, cents: rest.reduce((s, r) => s + r.cents, 0) }] : []),
  ].map((r) => ({ name: r.name, cents: r.cents, color: categoryColor(colored, r.name) }));
  const sliceOf = (name: string | null) => (rest.some((r) => r.name === name) ? OTHER : name);
  const active = sliceOf(hovered ?? open);
  const named = slices.find((s) => s.name === active) ?? slices.reduce((a, b) => (b.cents > a.cents ? b : a), slices[0]);
  const shownTotal = slices.reduce((s, x) => s + x.cents, 0);

  const toggle = (name: string) => setOpen(open === name ? null : name);
  const table = useMemo(() => {
    const { category } = filters;
    const inCategory = category === UNCATEGORIZED ? inPeriod.filter((t) => isSpending(t) && categoryOf(t) === UNCATEGORIZED) : filterByCategories(inPeriod, category ? [category] : [], parents);
    return searchTransactions(inCategory, filters);
  }, [inPeriod, filters, parents]);

  const recurring = useMemo(() => detectRecurring(txns, recurringSettings), [txns, recurringSettings]);
  const recurringIds = useMemo(() => new Set(recurring.flatMap((r) => r.ids)), [recurring]);
  const dismissed = useMemo(() => notRecurring(txns, recurringSettings), [txns, recurringSettings]);
  const [recurringNote, setRecurringNote] = useState("");

  const changeRecurring = (r: Recurring, interval: Interval | null) => {
    // Unmarking something the app wouldn't detect on its own just forgets the mark.
    const without = recurringSettings.filter((s) => s !== r.setting);
    const stillDetected = detectRecurring(txns, without).some((d) => d.ids.some((i) => r.ids.includes(i)));
    if (interval === null && r.setting && !stillDetected) onRecurringClear(r.setting);
    else onRecurring(r.merchantKey, r.setting?.amount ?? (r.typicalCents / 100).toFixed(2), interval);
  };

  const toggleRecurring = (row: TableRow) => {
    const current = recurring.find((r) => r.ids.includes(row.id));
    if (current) {
      changeRecurring(current, null);
      setRecurringNote(`${current.merchant} no longer counts as recurring.`);
      return;
    }
    const charge = { merchant_key: row.merchant_key!, amount: (-cents(row.amount) / 100).toFixed(2) };
    const interval = guessInterval(txns, { ...charge, amount: row.amount });
    const others = recurringSettings.filter((s) => s.merchant_key !== charge.merchant_key || s.amount !== charge.amount);
    const result = detectRecurring(txns, [...others, { id: -1, ...charge, interval }]).find((r) => r.setting?.id === -1);
    if (!result) {
      setRecurringNote(`${row.merchant} wasn’t marked: it has no recent charge like this one, so it looks like it has stopped.`);
      return;
    }
    onRecurring(charge.merchant_key, charge.amount, interval);
    setRecurringNote(`${row.merchant} now counts as recurring (${INTERVAL_LABELS[interval].toLowerCase()}). You can change how often in the list of charges that repeat.`);
  };

  const compared = usual === null ? "" : `, ${versusUsual(spent - usual)}${period.partial ? " for this point in the month" : ""}`;
  return (
    <>
      <h1>
        {period.month
          ? `You${period.partial ? "’ve" : ""} spent ${wholeDollars(spent)}${period.partial ? " so far" : ""} in ${monthName(period.month)}${compared}.`
          : `You spent ${wholeDollars(spent)} from ${periodLabel(period)}.`}
      </h1>

      {rows.length === 0 ? (
        <p className="sentence">No spending in these dates.</p>
      ) : (
        <div className="split">
          <div className="pie-side">
            {named && (
              <>
                <Pie slices={slices} active={active} onHover={setHovered} onSelect={(name) => name !== OTHER && toggle(name)} />
                <p className="pie-name">{named.name} {percent(named.cents, shownTotal)}</p>
              </>
            )}
            {dominates && (
              <button type="button" className="plain link" aria-pressed={leaveOut} onClick={() => setLeaveOut(!leaveOut)}>
                {leaveOut ? "Include" : "Leave out"} {biggest.name}
              </button>
            )}
          </div>
          <div>
            <ul className="rows">
              {rows.map((r) => {
                const own = txns.filter((t) => isSpending(t) && keyOf(t) === r.name);
                const subs = spendBy(within(own, period), categoryOf).filter((s) => s.name !== r.name);
                return (
                  <Row
                    key={r.name}
                    name={r.name}
                    value={r.cents}
                    max={max}
                    mark={r.usual}
                    color={categoryColor(colored, r.name)}
                    amount={r.cents}
                    note={r.usual === null ? `${percent(r.cents, spent)} of spending` : versusUsual(r.cents - r.usual)}
                    open={open === r.name}
                    highlight={hovered === r.name}
                    onToggle={() => toggle(r.name)}
                    onHover={(on) => setHovered(on ? r.name : null)}
                  >
                    {subs.length > 0 && <p className="muted small">Includes {subs.map((s) => `${s.name} ${wholeDollars(s.cents)}`).join(", ")}</p>}
                    <div className="evidence">
                      <MonthBars months={monthlySpent(own, period, first)} selected={period.month} />
                      <PurchaseList rows={within(own, period)} />
                    </div>
                  </Row>
                );
              })}
            </ul>
            {usual !== null && <p className="muted small">The upright mark is your usual amount{period.partial ? " by this date" : ""}, from up to three earlier months.</p>}
          </div>
        </div>
      )}

      {merchants.length > 0 && (
        <Sentence
          key={`${period.start}${period.end}`}
          panels={{
            merchants: () => (
              <table className="purchases top-merchants">
                <tbody>
                  {merchants.map((m) => (
                    <tr key={m.name}>
                      <td>{m.name}</td>
                      <td className="num">{wholeDollars(m.cents)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ),
            months: () => <div className="evidence one"><MonthBars months={monthlySpent(txns, period, first)} selected={period.month} /></div>,
          }}
        >
          {(figure) => (
            <>
              The most went to {merchants[0].name}, at {figure("merchants", wholeDollars(merchants[0].cents))}. See {figure("months", "spending month by month")}.
            </>
          )}
        </Sentence>
      )}

      <RecurringSentence items={recurring} dismissed={dismissed} onChange={changeRecurring} onRestore={onRecurringClear} />

      <section className="transactions" aria-labelledby="transactions-title">
        <h2 id="transactions-title">Transactions ({isFiltering(filters) ? `${table.length} of ${inPeriod.length}` : table.length})</h2>
        <FilterBar filters={filters} onChange={onFilters} categories={categories} />
        <p className="muted small">Change a category to fix it. Future imports from the same merchant will follow your choice. Use the repeat icon to mark a charge as recurring, or not.</p>
        <p className="small" role="status">{recurringNote}</p>
        {table.length === 0 ? (
          <p className="muted" role="status">
            {inPeriod.length > 0 ? "No transactions match in these dates. Try other filters, or choose more dates at the top of the page." : "No transactions in these dates."}
          </p>
        ) : (
          <TransactionTable rows={table} showAccount categories={categories} onCategoryChange={onCategoryChange} recurringIds={recurringIds} onRecurringToggle={toggleRecurring} />
        )}
      </section>
    </>
  );
}

/** Search, category and amount limits for the transactions table. */
function FilterBar({ filters, onChange, categories }: { filters: TableFilters; onChange: (filters: TableFilters) => void; categories: Category[] }) {
  const search = useRef<HTMLInputElement>(null);
  const problemId = useId();
  const problem = limitProblem(filters);
  const set = (change: Partial<TableFilters>) => onChange({ ...filters, ...change });
  const clear = () => {
    onChange(NO_FILTERS);
    search.current?.focus(); // the button is about to disappear
  };
  const limit = (key: "min" | "max", label: string) => (
    <label>
      {label}
      <input
        className="limit"
        inputMode="decimal"
        autoComplete="off"
        placeholder="$"
        value={filters[key]}
        onChange={(e) => set({ [key]: e.target.value })}
        // When the two limits conflict, both are part of the problem.
        aria-invalid={problem !== null && (parseLimit(filters[key]) === undefined || (parseLimit(filters.min) !== undefined && parseLimit(filters.max) !== undefined))}
        aria-describedby={problem ? problemId : undefined}
      />
    </label>
  );
  return (
    <>
      <div className="filters" role="search" aria-label="Transactions">
        <label className="wide">
          Search descriptions
          <input ref={search} type="search" autoComplete="off" value={filters.text} onChange={(e) => set({ text: e.target.value })} />
        </label>
        <label>
          Category
          <select value={filters.category} onChange={(e) => set({ category: e.target.value })}>
            <option value="">All</option>
            <option value={UNCATEGORIZED}>{UNCATEGORIZED}</option>
            {categories.map((c) => (
              <option key={c.id} value={c.name}>{c.parent ? `   ↳ ${c.name}` : c.name}</option>
            ))}
          </select>
        </label>
        {limit("min", "Minimum amount")}
        {limit("max", "Maximum amount")}
        {isFiltering(filters) && <button type="button" className="plain link" onClick={clear}>Clear filters</button>}
      </div>
      <p id={problemId} className="error small" role="status">{problem}</p>
    </>
  );
}
