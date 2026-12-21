import { useMemo, useState } from "react";
import { UNCATEGORIZED, categoryOf, filterByCategories, isSpending, spendBy, totalSpent, type Parents } from "./analytics";
import type { Category, Transaction } from "./api";
import { MonthBars, OTHER, Pie, categoryColor, percent } from "./Charts";
import { categoryRows, monthName, monthlySpent, periodLabel, usualSpent, versusUsual, wholeDollars, within, type Key, type Period } from "./periods";
import { RecurringSentence } from "./RecurringSentence";
import { TransactionTable, type Row as TableRow } from "./TransactionTable";
import { PurchaseList, Row, Sentence } from "./ui";

/** Where the money went, by category, for a month or any dates. */
export function Spending({ txns, period, first, keyOf, colored, categories, parents, onCategoryChange }: {
  txns: Transaction[];
  period: Period;
  first: string;
  keyOf: Key;
  colored: string[];
  categories: Category[];
  parents: Parents;
  onCategoryChange: (row: TableRow, category: string | null) => void;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [leaveOut, setLeaveOut] = useState(false);
  const [filter, setFilter] = useState("");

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
  const table = useMemo(
    () => (filter === UNCATEGORIZED ? inPeriod.filter((t) => isSpending(t) && categoryOf(t) === UNCATEGORIZED) : filterByCategories(inPeriod, filter ? [filter] : [], parents)),
    [inPeriod, filter, parents],
  );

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

      <RecurringSentence txns={txns} />

      <section className="transactions" aria-labelledby="transactions-title">
        <div className="section-head">
          <h2 id="transactions-title">Transactions ({table.length})</h2>
          <label>
            Category{" "}
            <select value={filter} onChange={(e) => setFilter(e.target.value)}>
              <option value="">All</option>
              <option value={UNCATEGORIZED}>{UNCATEGORIZED}</option>
              {categories.map((c) => (
                <option key={c.id} value={c.name}>{c.parent ? `   ↳ ${c.name}` : c.name}</option>
              ))}
            </select>
          </label>
        </div>
        <p className="muted small">Change a category to fix it. Future imports from the same merchant will follow your choice.</p>
        {table.length === 0 ? (
          <p className="muted">No transactions match.</p>
        ) : (
          <TransactionTable rows={table} showAccount categories={categories} onCategoryChange={onCategoryChange} />
        )}
      </section>
    </>
  );
}
