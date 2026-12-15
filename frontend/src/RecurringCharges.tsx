import { useEffect, useMemo, useState } from "react";
import { formatCents, formatDate } from "./analytics";
import { api } from "./api";
import { INTERVAL_LABELS, detectRecurring, historyStart, totalMonthly, type Recurring } from "./recurring";

/** Subscriptions and other recurring charges for the selected accounts. Loads its own 13 months of
 *  history so detection works whatever date range is picked. `reloadKey` changes whenever the
 *  app reloads its data (after an import, undo or category change), so this list follows. */
export function RecurringCharges({ accountIds, reloadKey }: { accountIds: number[]; reloadKey: unknown }) {
  const [items, setItems] = useState<Recurring[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    api
      .transactions({ start: historyStart(), end: null, accountIds })
      .then((txns) => {
        if (!current) return;
        setItems(detectRecurring(txns));
        setError(null);
      })
      .catch((e: Error) => {
        if (current) setError(e.message);
      });
    return () => {
      current = false;
    };
  }, [accountIds, reloadKey]);

  const total = useMemo(() => totalMonthly(items), [items]);

  return (
    <details className="collapsible" open>
      <summary>
        <h2>Recurring ({items.length})</h2>
      </summary>
      <p className="muted">
        Charges from the same merchant at a similar amount and a regular interval, found in the last 13 months for the
        selected accounts (the date range doesn't apply).
      </p>
      {error ? (
        <p className="status error" role="alert">
          {error}
        </p>
      ) : items.length === 0 ? (
        <p className="muted">No recurring charges found.</p>
      ) : (
        <>
          <div className="stats">
            <div>
              <span className="muted">Total per month</span>
              <strong>{formatCents(total)}</strong>
            </div>
            <div>
              <span className="muted">Per year</span>
              <strong>{formatCents(total * 12)}</strong>
            </div>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Merchant</th>
                  <th>Category</th>
                  <th>Interval</th>
                  <th className="num">Typical amount</th>
                  <th>Last charge</th>
                  <th>Next expected</th>
                  <th className="num">Per month</th>
                </tr>
              </thead>
              <tbody>
                {items.map((r) => (
                  <tr key={r.merchantKey}>
                    <td>{r.merchant}</td>
                    <td>{r.category}</td>
                    <td>{INTERVAL_LABELS[r.interval]}</td>
                    <td className="num">{formatCents(r.typicalCents)}</td>
                    <td>{formatDate(r.lastDate)}</td>
                    <td>{formatDate(r.nextDate)}</td>
                    <td className="num">{formatCents(r.monthlyCents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </details>
  );
}
