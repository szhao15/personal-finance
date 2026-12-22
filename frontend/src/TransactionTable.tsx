import { useMemo, useState } from "react";
import { UNCATEGORIZED, formatDate, sortRows, type SortDir, type SortKey } from "./analytics";
import { money, type Category, type Transaction } from "./api";
import { Icon } from "./ui";

export type Row = Pick<Transaction, "id" | "date" | "merchant" | "amount" | "category" | "is_transfer" | "account"> &
  Partial<Pick<Transaction, "merchant_key">>;

const NEW_CATEGORY = "__new__";

function CategorySelect({ row, categories, onChange }: { row: Row; categories: Category[]; onChange: (row: Row, category: string | null) => void }) {
  const choose = (value: string) => {
    if (value !== NEW_CATEGORY) return onChange(row, value || null);
    const name = window.prompt("New category name")?.trim();
    if (name) onChange(row, name);
  };
  return (
    <select aria-label={`Category for ${row.merchant} on ${formatDate(row.date)}`} value={row.category ?? ""} onChange={(e) => choose(e.target.value)}>
      <option value="">{UNCATEGORIZED}</option>
      {/* Categories arrive parents-first, so each subcategory sits indented under its parent. */}
      {categories.map((c) => (
        <option key={c.id} value={c.name}>
          {c.parent ? `   ↳ ${c.name}` : c.name}
        </option>
      ))}
      <option value={NEW_CATEGORY}>New category…</option>
    </select>
  );
}

export function TransactionTable({
  rows,
  flag,
  showAccount,
  categories = [],
  onCategoryChange,
  recurringIds,
  onRecurringToggle,
}: {
  rows: Row[];
  flag?: (row: Row) => string;
  showAccount?: boolean;
  categories?: Category[];
  onCategoryChange?: (row: Row, category: string | null) => void;
  /** Transactions that count as recurring. Only shown with onRecurringToggle. */
  recurringIds?: Set<number>;
  onRecurringToggle?: (row: Row) => void;
}) {
  const [sort, setSort] = useState<{ key: SortKey; dir: SortDir }>({ key: "date", dir: "desc" });
  const sorted = useMemo(() => sortRows(rows, sort.key, sort.dir), [rows, sort]);

  const categoryCell = (r: Row) => {
    if (r.is_transfer) return <span className="muted">Transfer</span>;
    if (onCategoryChange) return <CategorySelect row={r} categories={categories} onChange={onCategoryChange} />;
    return r.category ?? UNCATEGORIZED;
  };

  const repeatButton = (r: Row) => {
    if (r.is_transfer || Number(r.amount) >= 0) return null;
    const on = recurringIds?.has(r.id) ?? false;
    return (
      <button
        type="button"
        className="plain repeat"
        aria-pressed={on}
        aria-label={`${r.merchant} on ${formatDate(r.date)} is recurring`}
        title={on ? "Recurring. Click if it isn’t." : "Mark as recurring"}
        onClick={() => onRecurringToggle?.(r)}
      >
        <Icon name="repeat" size={18} />
      </button>
    );
  };

  // Click a heading to sort by it; click again to reverse. Dates start newest first,
  // amounts largest spending first, text A to Z.
  const header = (key: SortKey, label: string, className?: string) => {
    const active = sort.key === key;
    const next: SortDir = active ? (sort.dir === "asc" ? "desc" : "asc") : key === "date" ? "desc" : "asc";
    return (
      <th className={className} aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}>
        <button type="button" className="sort" onClick={() => setSort({ key, dir: next })}>
          {label}
          <span aria-hidden className={active ? "sort-arrow active" : "sort-arrow"}>
            {active ? (sort.dir === "asc" ? "▲" : "▼") : "↕"}
          </span>
        </button>
      </th>
    );
  };

  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            {header("date", "Date")}
            {header("merchant", "Description")}
            {showAccount && header("account", "Account")}
            {header("category", "Category")}
            {onRecurringToggle && <th>Repeats</th>}
            {header("amount", "Amount", "num")}
            {flag && <th>Status</th>}
          </tr>
        </thead>
        <tbody>
          {sorted.map((r) => (
            <tr key={r.id}>
              <td>{formatDate(r.date)}</td>
              <td>{r.merchant}</td>
              {showAccount && <td>{r.account}</td>}
              <td>{categoryCell(r)}</td>
              {onRecurringToggle && <td>{repeatButton(r)}</td>}
              <td className={`num ${Number(r.amount) > 0 ? "credit" : ""}`}>{money(r.amount)}</td>
              {flag && <td>{flag(r)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
