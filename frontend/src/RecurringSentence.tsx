import { useMemo } from "react";
import { formatCents } from "./analytics";
import type { Transaction } from "./api";
import { shortDate, wholeDollars } from "./periods";
import { INTERVAL_LABELS, detectRecurring, totalMonthly } from "./recurring";
import { Sentence } from "./ui";

/** What subscriptions and other repeating charges cost a month. Looks at the last 13 months imported,
 *  whatever dates the page shows. */
export function RecurringSentence({ txns }: { txns: Transaction[] }) {
  const items = useMemo(() => detectRecurring(txns), [txns]);
  if (items.length === 0) return null;
  return (
    <Sentence
      panels={{
        recurring: () => (
          <>
            <div className="table-wrap recurring">
              <table>
                <thead>
                  <tr>
                    <th>Merchant</th>
                    <th>Category</th>
                    <th className="num">Amount</th>
                    <th>Repeats</th>
                    <th>Next expected</th>
                    <th className="num">Per month</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((r) => (
                    <tr key={`${r.merchantKey}|${r.typicalCents}`}>
                      <td>{r.merchant}</td>
                      <td>{r.category}</td>
                      <td className="num">{formatCents(r.typicalCents)}</td>
                      <td>{INTERVAL_LABELS[r.interval]}</td>
                      <td>{shortDate(r.nextDate)}</td>
                      <td className="num">{formatCents(r.monthlyCents)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="muted small">Charges from the same merchant at a similar amount and a regular interval, in the last 13 months imported.</p>
          </>
        ),
      }}
    >
      {(figure) => {
        const total = figure("recurring", wholeDollars(totalMonthly(items)));
        return items.length === 1 ? <>One charge repeats, costing about {total} a month.</> : <>{items.length} charges repeat, costing about {total} a month.</>;
      }}
    </Sentence>
  );
}
