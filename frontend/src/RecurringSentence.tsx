import { formatCents } from "./analytics";
import type { Interval, RecurringSetting } from "./api";
import { shortDate, wholeDollars } from "./periods";
import { INTERVAL_LABELS, totalMonthly, type Recurring } from "./recurring";
import { Icon, Sentence } from "./ui";

/** What subscriptions and other repeating charges cost a month, from the last 13 months imported,
 *  whatever dates the page shows. Opens the list, where each one can be corrected. */
export function RecurringSentence({ items, dismissed, onChange, onRestore }: {
  items: Recurring[];
  dismissed: { setting: RecurringSetting; merchant: string }[];
  onChange: (item: Recurring, interval: Interval | null) => void;
  onRestore: (setting: RecurringSetting) => void;
}) {
  if (items.length === 0 && dismissed.length === 0) return null;
  const list = () => (
    <>
      {items.length > 0 && (
        <div className="table-wrap recurring">
          <table>
            <thead>
              <tr>
                <th>Merchant</th>
                <th>Category</th>
                <th>Repeats</th>
                <th>Next expected</th>
                <th className="num">Amount</th>
                <th className="num">Per month</th>
                <th><span className="sr-only">Remove</span></th>
              </tr>
            </thead>
            <tbody>
              {items.map((r) => (
                <tr key={`${r.merchantKey}|${r.setting?.amount ?? r.typicalCents}`}>
                  <td>{r.merchant}</td>
                  <td>{r.category}</td>
                  <td>
                    <select
                      aria-label={`How often ${r.merchant} repeats`}
                      value={r.interval}
                      onChange={(e) => onChange(r, e.target.value as Interval)}
                    >
                      {Object.entries(INTERVAL_LABELS).map(([value, label]) => (
                        <option key={value} value={value}>{label}</option>
                      ))}
                    </select>
                  </td>
                  <td>{shortDate(r.nextDate)}</td>
                  <td className="num">{formatCents(r.typicalCents)}</td>
                  <td className="num">{formatCents(r.monthlyCents)}</td>
                  <td className="num">
                    <button type="button" className="plain remove" title="Remove: not recurring" aria-label={`Remove ${r.merchant} from recurring charges`} onClick={() => onChange(r, null)}>
                      <Icon name="close" size={18} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {dismissed.length > 0 && (
        <ul className="imports small dismissed" aria-label="Marked as not recurring">
          {dismissed.map(({ setting, merchant }) => (
            <li key={setting.id}>
              <span className="muted">{merchant}, about {formatCents(Math.round(Number(setting.amount) * 100))}: removed, not recurring</span>
              <button className="secondary" onClick={() => onRestore(setting)} aria-label={`Undo: ${merchant} is not recurring`}>Undo</button>
            </li>
          ))}
        </ul>
      )}
      <p className="muted small">
        Charges from the same merchant at a similar amount and a regular interval, in the last 13 months imported. Removing one keeps its transactions. To add one the app missed, use the repeat icon in the transactions below.
      </p>
    </>
  );
  return (
    <Sentence panels={{ recurring: list }}>
      {(figure) => {
        if (items.length === 0) return <>{figure("recurring", "No charges")} count as recurring.</>;
        const total = figure("recurring", wholeDollars(totalMonthly(items)));
        return items.length === 1 ? <>One charge repeats, costing about {total} a month.</> : <>{items.length} charges repeat, costing about {total} a month.</>;
      }}
    </Sentence>
  );
}
