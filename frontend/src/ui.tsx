// Small pieces every section shares.
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { shortDate, wholeDollars } from "./periods";
import { cents } from "./analytics";
import type { Transaction } from "./api";

const ICONS = {
  overview: <><path d="M3 15l5-5 4 3 8-8" /><path d="M3 20h18" strokeDasharray="2 3" /></>,
  spending: <><path d="M11 4a8.5 8.5 0 1 0 9 9h-9z" /><path d="M15 3.4A8.5 8.5 0 0 1 20.6 9H15z" /></>,
  settings: <path d="M12 4v10M8 10.5l4 4 4-4M4 16v4h16v-4" />,
  back: <path d="M14 6l-6 6 6 6" />,
  forward: <path d="M10 6l6 6-6 6" />,
  repeat: <path d="M17 3l3 3-3 3M4 11V9a3 3 0 0 1 3-3h13M7 21l-3-3 3-3M20 13v2a3 3 0 0 1-3 3H4" />,
  close: <path d="M7 7l10 10M17 7L7 17" />,
  down: <path d="M7 10l5 5 5-5" />,
};
export type IconName = keyof typeof ICONS;

export const Icon = ({ name, size = 22 }: { name: IconName; size?: number }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinejoin="round" strokeLinecap="round" aria-hidden>
    {ICONS[name]}
  </svg>
);

/** A button that opens a small panel under it. Closes on Escape or a click elsewhere. */
export function Popover({ label, name, children }: { label: ReactNode; name: string; children: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const close = () => {
    setOpen(false);
    button.current?.focus();
  };

  useEffect(() => {
    if (!open) return;
    root.current?.querySelector<HTMLElement>(".popover button, .popover input")?.focus();
    const outside = (e: PointerEvent) => !root.current?.contains(e.target as Node) && setOpen(false);
    const escape = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  return (
    <div className="popover-root" ref={root}>
      <button ref={button} type="button" className="plain popover-button" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(!open)}>
        {label}
        <Icon name="down" size={16} />
      </button>
      {open && (
        <div className="popover" role="dialog" aria-label={name}>
          {children(close)}
        </div>
      )}
    </div>
  );
}

/** A line of a list: name, bar, amount and a note. Opens in place when it has details. */
export function Row({ name, value, max, mark, color, amount, note, open, highlight, onToggle, onHover, children }: {
  name: string;
  value: number;
  max: number;
  mark?: number | null;
  color?: string;
  amount: number;
  note: string;
  open: boolean;
  highlight?: boolean;
  onToggle: () => void;
  onHover?: (on: boolean) => void;
  children: ReactNode;
}) {
  const id = useId();
  const width = (v: number) => `${Math.min(100, Math.max(0, max > 0 ? (v / max) * 100 : 0))}%`;
  return (
    <li>
      <button
        type="button"
        className={`plain row-line${highlight ? " hot" : ""}`}
        aria-expanded={open}
        aria-controls={id}
        onClick={onToggle}
        onPointerEnter={() => onHover?.(true)}
        onPointerLeave={() => onHover?.(false)}
      >
        <span className="row-name">{name}</span>
        <span className="track" aria-hidden>
          <span className="fill" style={{ width: width(value), background: color }} />
          {mark != null && mark > 0 && <span className="mark" style={{ left: width(mark) }} />}
        </span>
        <span className="num">{wholeDollars(amount)}</span>
        <small>{note}</small>
      </button>
      <div id={id}>{open && <div className="reveal"><div>{children}</div></div>}</div>
    </li>
  );
}

/** A sentence whose underlined figures open the numbers behind them. */
export function Sentence({ panels, children }: { panels: Record<string, () => ReactNode>; children: (figure: (key: string, text: string) => ReactNode) => ReactNode }) {
  const [open, setOpen] = useState<string | null>(null);
  const figure = (key: string, text: string) => (
    <button type="button" className="plain figure" aria-expanded={open === key} onClick={() => setOpen(open === key ? null : key)}>
      {text}
    </button>
  );
  return (
    <div>
      <p className="sentence">{children(figure)}</p>
      {open && panels[open] && <div className="reveal" key={open}><div>{panels[open]()}</div></div>}
    </div>
  );
}

/** Newest purchases first, a few at a time. */
export function PurchaseList({ rows, limit = 6 }: { rows: Transaction[]; limit?: number }) {
  const [all, setAll] = useState(false);
  if (rows.length === 0) return <p className="muted">No purchases in these dates.</p>;
  return (
    <div>
      <table className="purchases">
        <tbody>
          {(all ? rows : rows.slice(0, limit)).map((t) => (
            <tr key={t.id}>
              <td>{shortDate(t.date)}</td>
              <td>{t.merchant}</td>
              <td className="num">{(-cents(t.amount) / 100).toLocaleString("en-US", { style: "currency", currency: "USD" })}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length > limit && (
        <button type="button" className="plain link" onClick={() => setAll(!all)}>
          {all ? "Show fewer" : `Show all ${rows.length}`}
        </button>
      )}
    </div>
  );
}
