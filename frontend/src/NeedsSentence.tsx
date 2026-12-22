import { useMemo } from "react";
import type { Category, Transaction } from "./api";
import { MonthBars } from "./Charts";
import { monthlyNeeds } from "./needs";
import { monthName, wholeDollars } from "./periods";
import { Sentence } from "./ui";

/** What the categories marked as needs cost in a usual month. */
export function NeedsSentence({ txns, categories }: { txns: Transaction[]; categories: Category[] }) {
  const needs = useMemo(() => monthlyNeeds(txns, categories), [txns, categories]);
  if (!needs || needs.byCategory.length === 0) return null;
  const { months } = needs;
  const from = monthName(months[0].month);
  const to = monthName(months[months.length - 1].month);
  return (
    <Sentence
      panels={{
        needs: () => (
          <div className="evidence">
            <div>
              <MonthBars months={months} />
              <p className="muted small">
                {months.length === 1 ? `Based on ${from}, the only full month imported.` : `The average of ${from} to ${to}, the latest full months imported.`}{" "}
                <a href="#settings">Choose which categories are needs</a>.
              </p>
            </div>
            <table className="purchases">
              <tbody>
                {needs.byCategory.map((c) => (
                  <tr key={c.name}>
                    <td>{c.name}</td>
                    <td className="num">{wholeDollars(c.cents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ),
      }}
    >
      {(figure) => <>Your needs cost about {figure("needs", wholeDollars(needs.cents))} a month.</>}
    </Sentence>
  );
}
