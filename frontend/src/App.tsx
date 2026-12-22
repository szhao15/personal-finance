import { useCallback, useEffect, useMemo, useState } from "react";
import { UNCATEGORIZED, parentMap, topCategoryOf } from "./analytics";
import { api, type Account, type Category, type EmergencyFundInput, type EmergencyFundSettings, type ImportRecord, type Interval, type RecurringSetting, type Rule, type Transaction } from "./api";
import { EmergencyFundSentence } from "./EmergencyFund";
import { Overview } from "./Overview";
import { PeriodBar } from "./PeriodBar";
import { Settings, type Status } from "./Settings";
import { Spending } from "./Spending";
import { coloredCategories, monthPeriod, rangePeriod, spanOf } from "./periods";
import type { Row as TableRow } from "./TransactionTable";
import { Icon, type IconName } from "./ui";

// Set by docker-compose: "prod" when started with ./prod, otherwise the dev copy.
const isProd = import.meta.env.VITE_APP_ENV === "prod";
if (!isProd) document.title = "DEV · Personal Finance";

// A new section needs an entry here, an icon in ui.tsx and a page below.
const TABS = [
  { id: "overview", label: "Overview" },
  { id: "spending", label: "Spending" },
  { id: "settings", label: "Import and settings" },
] as const satisfies readonly { id: IconName; label: string }[];
type Tab = (typeof TABS)[number]["id"];

const tabFromHash = (): Tab => TABS.find((t) => t.id === location.hash.slice(1))?.id ?? "overview";
const NAMES_HIDDEN = "tab-names-hidden";

export default function App() {
  const [tab, setTab] = useState<Tab>(tabFromHash);
  const [namesHidden, setNamesHidden] = useState(() => localStorage.getItem(NAMES_HIDDEN) === "1");
  const [status, setStatus] = useState<Status>(null);

  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [imports, setImports] = useState<ImportRecord[]>([]);
  const [rules, setRules] = useState<Rule[]>([]);
  const [recurringSettings, setRecurringSettings] = useState<RecurringSetting[]>([]);
  const [emergencyFund, setEmergencyFund] = useState<EmergencyFundSettings | null>(null);
  const [all, setAll] = useState<Transaction[] | null>(null); // null until loaded
  const [filtered, setFiltered] = useState<Transaction[]>([]); // the chosen accounts only

  // What's being looked at. Null month = the latest one imported. A range applies to Spending only.
  const [accountIds, setAccountIds] = useState<number[]>([]);
  const [chosenMonth, setChosenMonth] = useState<string | null>(null);
  const [range, setRange] = useState<{ start: string; end: string } | null>(null);

  const reload = useCallback(async () => {
    const everything = { start: null, end: null };
    const [txns, chosen, accountList, categoryList, importList, ruleList, recurringList, fund] = await Promise.all([
      api.transactions({ ...everything, accountIds: [] }),
      accountIds.length ? api.transactions({ ...everything, accountIds }) : null,
      api.accounts(),
      api.categories(),
      api.imports(),
      api.rules(),
      api.recurringSettings(),
      api.emergencyFund(),
    ]);
    setAll(txns);
    setFiltered(chosen ?? txns);
    setAccounts(accountList);
    setCategories(categoryList);
    setImports(importList);
    setRules(ruleList);
    setRecurringSettings(recurringList);
    setEmergencyFund(fund);
  }, [accountIds]);

  const run = async (action: () => Promise<void>) => {
    try {
      setStatus(null);
      await action();
    } catch (e) {
      setStatus({ kind: "error", text: (e as Error).message });
    }
  };

  useEffect(() => {
    run(reload);
  }, [reload]);

  useEffect(() => {
    const follow = () => {
      setTab(tabFromHash());
      setStatus(null);
      scrollTo(0, 0);
    };
    addEventListener("hashchange", follow);
    return () => removeEventListener("hashchange", follow);
  }, []);

  const changeCategory = (t: TableRow, category: string | null) => {
    // Offer to apply the change to the merchant's other transactions (all dates and accounts).
    const others = (all ?? []).filter((o) => o.merchant_key === t.merchant_key && o.id !== t.id && !o.is_transfer).length;
    const applyToMerchant =
      others > 0 &&
      window.confirm(
        `Also change every other transaction from ${t.merchant} to ${category ?? UNCATEGORIZED}?\n\n` +
          `OK: all from this merchant (${others} more, across all dates and accounts)\nCancel: only this one`,
      );
    run(async () => {
      const result = await api.setCategory(t.id, category, applyToMerchant);
      await reload();
      if (result.updated > 1) setStatus({ kind: "info", text: `Changed ${result.updated} transactions from ${t.merchant}.` });
    });
  };

  const setRecurring = (merchantKey: string, amount: string, interval: Interval | null) =>
    run(async () => {
      await api.setRecurring(merchantKey, amount, interval);
      await reload();
    });
  const clearRecurring = (setting: RecurringSetting) =>
    run(async () => {
      await api.clearRecurring(setting.id);
      await reload();
    });

  const saveEmergencyFund = (settings: EmergencyFundInput) =>
    run(async () => {
      await api.setEmergencyFund(settings);
      await reload();
    });

  const parents = useMemo(() => parentMap(categories), [categories]);
  // Pages group by top-level category: Movies counts as Entertainment.
  const keyOf = useMemo(() => topCategoryOf(parents), [parents]);
  const colored = useMemo(() => coloredCategories(all ?? [], keyOf, UNCATEGORIZED), [all, keyOf]);
  const span = useMemo(() => spanOf(all ?? []), [all]);
  const first = useMemo(() => spanOf(filtered)?.first ?? span?.first ?? "", [filtered, span]);
  const period = useMemo(() => {
    if (!span) return null;
    if (tab === "spending" && range) return rangePeriod(range.start, range.end, span);
    // Undoing an import can remove the month being viewed; fall back to the latest one.
    const latest = span.last.slice(0, 7);
    const valid = chosenMonth && chosenMonth >= span.first.slice(0, 7) && chosenMonth <= latest;
    return monthPeriod(valid ? chosenMonth : latest, span);
  }, [span, tab, range, chosenMonth]);

  const showMonth = (month: string) => {
    setRange(null);
    setChosenMonth(month);
  };
  const showRange = (start: string, end: string) => {
    const month = rangePeriod(start, end, span!).month;
    if (month) showMonth(month);
    else setRange({ start, end });
  };
  const toggleNames = () => {
    localStorage.setItem(NAMES_HIDDEN, namesHidden ? "0" : "1");
    setNamesHidden(!namesHidden);
  };

  return (
    <div className={namesHidden ? "app names-hidden" : "app"}>
      <nav aria-label="Sections">
        <h2 className="sr-only">Personal Finance</h2>
        {TABS.map((t) => (
          <a key={t.id} href={`#${t.id}`} className={t.id} title={t.label} aria-label={t.label} aria-current={t.id === tab ? "page" : undefined}>
            <Icon name={t.id} />
            <span>{t.label}</span>
          </a>
        ))}
        <button type="button" className="plain fold" onClick={toggleNames} title={namesHidden ? "Show names" : "Hide names"} aria-label={namesHidden ? "Show names" : "Hide names"}>
          <Icon name={namesHidden ? "forward" : "back"} />
          <span>Hide names</span>
        </button>
      </nav>

      <main className={tab}>
        {!isProd && <p className="env-badge">Development · fake data only</p>}
        {status && (
          <p className={`status ${status.kind}`} role={status.kind === "error" ? "alert" : "status"}>
            {status.text}
          </p>
        )}

        {tab === "settings" ? (
          <Settings txns={all ?? []} accounts={accounts} categories={categories} imports={imports} rules={rules} run={run} reload={reload} setStatus={setStatus} />
        ) : period && span ? (
          <>
            <PeriodBar
              period={period}
              span={span}
              onMonth={showMonth}
              onRange={tab === "spending" ? showRange : undefined}
              accounts={accounts}
              accountIds={accountIds}
              onAccounts={setAccountIds}
            />
            <div className="page" key={`${tab}${period.start}${period.end}`}>
              {tab === "overview" ? (
                <Overview txns={filtered} period={period} first={first} keyOf={keyOf} categories={categories}>
                  {/* One fund covers the household, so it ignores the account filter. */}
                  {emergencyFund && <EmergencyFundSentence txns={all ?? []} categories={categories} settings={emergencyFund} onSave={saveEmergencyFund} />}
                </Overview>
              ) : (
                <Spending
                  txns={filtered}
                  period={period}
                  first={first}
                  keyOf={keyOf}
                  colored={colored}
                  categories={categories}
                  parents={parents}
                  onCategoryChange={changeCategory}
                  recurringSettings={recurringSettings}
                  onRecurring={setRecurring}
                  onRecurringClear={clearRecurring}
                />
              )}
            </div>
          </>
        ) : (
          all && (
            <>
              <h1>Import a statement to see where your money goes.</h1>
              <p className="sentence">
                <a href="#settings">Add an account and import a CSV</a>. Everything stays on this computer.
              </p>
            </>
          )
        )}
      </main>
    </div>
  );
}
