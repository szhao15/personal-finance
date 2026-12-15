import { useEffect, useMemo, useState } from "react";
import { api, type Category, type Transaction } from "./api";
import { formatCents, formatDate } from "./analytics";
import { monthlyNeeds, needsWindow } from "./needs";

const MONTH_OPTIONS = [3, 6, 12];

/** "Monthly needs": average monthly spending in need categories over recent full months, all accounts.
 *  Loads its own transactions, since the page's date filter may not cover those months. */
export function NeedsSummary({ categories }: { categories: Category[] }) {
  const [months, setMonths] = useState(3);
  const [txns, setTxns] = useState<Transaction[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const range = needsWindow(months);

  // Refetch whenever the page reloads its categories (after any category or transaction change).
  useEffect(() => {
    let current = true;
    api
      .transactions({ ...range, accountIds: [] })
      .then((list) => current && (setTxns(list), setError(null)))
      .catch((e: Error) => current && setError(e.message));
    return () => {
      current = false;
    };
  }, [range.start, range.end, categories]);

  const needs = useMemo(() => (txns ? monthlyNeeds(txns, categories, months) : null), [txns, categories, months]);

  return (
    <div className="needs-summary">
      <div className="row">
        <strong>Monthly needs: {needs ? formatCents(needs.monthlyCents) : "…"}</strong>
        <label>
          averaged over the last{" "}
          <select value={months} onChange={(e) => setMonths(Number(e.target.value))}>
            {MONTH_OPTIONS.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>{" "}
          full months
        </label>
        <span className="muted">
          ({formatDate(range.start)} – {formatDate(range.end)}, all accounts)
        </span>
      </div>
      {error && <p className="muted">Couldn't load spending: {error}</p>}
      {needs && needs.byCategory.length > 0 && (
        <ul className="needs-breakdown">
          {needs.byCategory.map((c) => (
            <li key={c.name}>
              <span>{c.name}</span>
              <span>{formatCents(c.cents)}/mo</span>
            </li>
          ))}
        </ul>
      )}
      {needs && needs.byCategory.length === 0 && (
        <p className="muted">No spending in need categories in these months. Mark categories as needs below.</p>
      )}
    </div>
  );
}
