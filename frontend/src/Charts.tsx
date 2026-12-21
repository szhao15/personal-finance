import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { UNCATEGORIZED, formatCents } from "./analytics";
import { monthName, shortMonth, wholeDollars } from "./periods";

const AXIS = { fontSize: 13, fill: "var(--muted)" };
export const OTHER = "Everything else";

/** Color for a category: one of eight set in styles.css, or a neutral for the rest. */
export const categoryColor = (colored: string[], name: string) => {
  const i = colored.indexOf(name);
  if (i !== -1) return `var(--c${i})`;
  return name === UNCATEGORIZED ? "var(--muted)" : "var(--neutral)";
};

/** Running total for the month against the usual one. */
export function PaceChart({ data, label }: { data: { day: number; current: number | null; usual: number | null }[]; label: string }) {
  const hasUsual = data.some((d) => d.usual !== null);
  return (
    <div className="pace">
      <p className="legend" aria-hidden>
        <span className="key-line" /> {label}
        {hasUsual && (
          <>
            <span className="key-line usual" /> Usual
          </>
        )}
      </p>
      <ResponsiveContainer width="100%" height={250}>
        <LineChart data={data} margin={{ left: 0, right: 12, top: 8 }} accessibilityLayer>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis dataKey="day" tick={AXIS} ticks={[1, 10, 20, data.length]} interval={0} tickLine={false} axisLine={false} />
          <YAxis
            tickFormatter={(v: number) => wholeDollars(v * 100)}
            tick={AXIS}
            width={58}
            tickCount={4}
            tickLine={false}
            axisLine={false}
          />
          <Tooltip
            formatter={(v) => formatCents(Math.round(Number(v) * 100))}
            labelFormatter={(d) => `Day ${d}`}
            contentStyle={{ background: "var(--bg)", border: "1px solid var(--border)", color: "var(--text)", borderRadius: 6 }}
          />
          {hasUsual && (
            <Line dataKey="usual" name="Usual" stroke="var(--muted)" strokeDasharray="3 4" dot={false} strokeWidth={1.5} isAnimationActive={false} />
          )}
          <Line dataKey="current" name={label} stroke="var(--accent)" dot={false} strokeWidth={2.5} isAnimationActive={!matchMedia("(prefers-reduced-motion: reduce)").matches} animationDuration={700} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

/** One column per month. `selected` is drawn in the accent; the others are quiet. */
export function MonthBars({ months, selected }: { months: { month: string; cents: number }[]; selected?: string | null }) {
  const max = Math.max(...months.map((m) => m.cents), 1);
  return (
    <div className="scroll-x">
      <ol className="month-bars" style={{ gridTemplateColumns: `repeat(${months.length}, minmax(48px, 72px))` }}>
        {months.map((m, i) => (
          <li key={m.month} className={!selected || m.month === selected ? "on" : undefined} title={`${monthName(m.month)} ${m.month.slice(0, 4)}`}>
            {wholeDollars(m.cents)}
            <span className="bar-v" style={{ height: `${(Math.max(m.cents, 0) / max) * 100}px`, animationDelay: `${i * 35}ms` }} />
            {shortMonth(m.month)}
          </li>
        ))}
      </ol>
    </div>
  );
}

export type Slice = { name: string; cents: number; color: string };
const at = (r: number, angle: number) => `${(r * Math.cos(angle)).toFixed(2)} ${(r * Math.sin(angle)).toFixed(2)}`;

/** Share of spending by category. Hover, focus or select a slice to name it. */
export function Pie({ slices, active, onHover, onSelect }: { slices: Slice[]; active: string | null; onHover: (name: string | null) => void; onSelect: (name: string) => void }) {
  const total = slices.reduce((s, x) => s + x.cents, 0);
  let angle = -Math.PI / 2;
  return (
    <svg className="pie" viewBox="-106 -106 212 212" role="group" aria-label="Spending by category">
      <mask id="pie-sweep">
        <circle r="53" pathLength={1} transform="rotate(-90)" />
      </mask>
      <g mask="url(#pie-sweep)">
        {slices.map((s) => {
          const start = angle;
          const turn = (s.cents / total) * 2 * Math.PI;
          angle += turn;
          const middle = start + turn / 2;
          const props = {
            role: "button",
            tabIndex: 0,
            "aria-label": `${s.name}, ${wholeDollars(s.cents)}, ${percent(s.cents, total)}`,
            className: s.name === active ? "active" : undefined,
            style: { fill: s.color, "--x": `${Math.cos(middle) * 6}px`, "--y": `${Math.sin(middle) * 6}px` } as React.CSSProperties,
            onPointerEnter: () => onHover(s.name),
            onPointerLeave: () => onHover(null),
            onFocus: () => onHover(s.name),
            onBlur: () => onHover(null),
            onClick: () => onSelect(s.name),
            onKeyDown: (e: React.KeyboardEvent) => {
              if (e.key !== "Enter" && e.key !== " ") return;
              e.preventDefault();
              onSelect(s.name);
            },
          };
          // An arc can't draw a full turn, so a single category is a circle.
          if (slices.length === 1) return <circle key={s.name} r="98" {...props} />;
          return <path key={s.name} d={`M0 0L${at(98, start)}A98 98 0 ${turn > Math.PI ? 1 : 0} 1 ${at(98, angle)}Z`} {...props} />;
        })}
      </g>
    </svg>
  );
}

export const percent = (part: number, total: number) => {
  const p = total > 0 ? (part / total) * 100 : 0;
  return p > 0 && p < 1 ? "under 1%" : `${Math.round(p)}%`;
};
