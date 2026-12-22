import { useMemo, type ReactNode } from "react";
import { isSpending, totalSpent } from "./analytics";
import type { Category, Transaction } from "./api";
import { MonthBars, PaceChart } from "./Charts";
import { NeedsSentence } from "./NeedsSentence";
import { biggestChange, categoryRows, incomeAndSpending, monthName, monthlySpent, pace, usualSpent, versusUsual, wholeDollars, within, type Key, type Period } from "./periods";
import { PurchaseList, Sentence } from "./ui";

/** Am I OK this month, and what's behind it? */
export function Overview({ txns, period, first, keyOf, categories, children }: { txns: Transaction[]; period: Period; first: string; keyOf: Key; categories: Category[]; children?: ReactNode }) {
  const month = monthName(period.month!);
  const { spent, income, hasIncome } = useMemo(() => incomeAndSpending(txns, period), [txns, period]);
  const usual = useMemo(() => usualSpent(txns, period, first), [txns, period, first]);
  const days = useMemo(() => pace(txns, period, first), [txns, period, first]);
  const change = useMemo(
    () => (usual === null ? null : biggestChange(categoryRows(txns, period, first, keyOf), spent - usual)),
    [txns, period, first, keyOf, usual, spent],
  );
  const compared = usual === null ? "" : `, ${versusUsual(spent - usual)}${period.partial ? " for this point in the month" : ""}`;
  const inCategory = change ? txns.filter((t) => isSpending(t) && keyOf(t) === change.name) : [];

  return (
    <>
      <h1>
        {period.partial ? `You’ve spent ${wholeDollars(spent)} so far in ${month}` : `You spent ${wholeDollars(spent)} in ${month}`}
        {compared}.
      </h1>
      <PaceChart data={days} label={period.partial ? "So far" : month} />
      {change && Math.abs(change.diff) >= 500 && (
        <Sentence
          key={`${period.start}${change.name}`}
          panels={{
            category: () => (
              <div className="evidence">
                <MonthBars months={monthlySpent(inCategory, period, first)} selected={period.month} />
                <PurchaseList rows={within(inCategory, period)} />
              </div>
            ),
          }}
        >
          {(figure) => (
            <>
              {change.isMost ? "Most of the difference" : "The biggest change"} is {change.name}, at {figure("category", wholeDollars(change.cents))}. That’s {versusUsual(change.diff)}.
            </>
          )}
        </Sentence>
      )}
      {/* Income far below spending usually means the paycheck account isn't imported, so say nothing. */}
      {hasIncome && income > spent / 2 && (
        <p className="sentence">
          {wholeDollars(income)} came into your bank accounts,{" "}
          {income >= spent ? `and you${period.partial ? "’ve kept" : " kept"} ${wholeDollars(income - spent)} of it` : `${wholeDollars(spent - income)} less than you spent`}
          {period.partial ? " so far" : ""}.
        </p>
      )}
      <NeedsSentence txns={txns} categories={categories} />
      {children}
      <Sentence
        key={period.start}
        panels={{ months: () => <div className="evidence one"><MonthBars months={monthlySpent(txns, period, first)} selected={period.month} /></div> }}
      >
        {(figure) => {
          const count = within(txns, period).filter((t) => isSpending(t) && totalSpent([t]) > 0).length;
          return <>That’s {count} {count === 1 ? "purchase" : "purchases"}. See {figure("months", "how it compares with other months")}.</>;
        }}
      </Sentence>
    </>
  );
}
