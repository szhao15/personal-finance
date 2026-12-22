import { useMemo, useRef, useState, type FormEvent } from "react";
import { UNCATEGORIZED } from "./analytics";
import { ACCOUNT_TYPES, api, type Account, type AccountType, type Category, type ImportRecord, type Preview, type Rule, type Transaction } from "./api";
import { CategoryManager } from "./CategoryManager";
import { NeedsSentence } from "./NeedsSentence";
import { TransactionTable } from "./TransactionTable";

export type Status = { kind: "error" | "info"; text: string } | null;

/** Everything that brings data in or sorts it: statements, accounts, categories and rules. */
export function Settings({ txns, accounts, categories, imports, rules, run, reload, setStatus }: {
  txns: Transaction[];
  accounts: Account[];
  categories: Category[];
  imports: ImportRecord[];
  rules: Rule[];
  run: (action: () => Promise<void>) => Promise<void>;
  reload: () => Promise<void>;
  setStatus: (status: Status) => void;
}) {
  const [chosenAccount, setImportAccountId] = useState<number | null>(null);
  const importAccountId = chosenAccount ?? accounts[0]?.id ?? null;
  const [newAccount, setNewAccount] = useState("");
  const [newAccountType, setNewAccountType] = useState<AccountType>("credit_card");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [rule, setRule] = useState({ match_text: "", category: "" });
  const fileInput = useRef<HTMLInputElement>(null);
  const categoryNames = useMemo(() => categories.map((c) => c.name), [categories]);
  const newRows = preview?.rows.filter((r) => !r.duplicate).length ?? 0;

  const addAccount = (e: FormEvent) => {
    e.preventDefault();
    run(async () => {
      const account = await api.createAccount(newAccount.trim(), newAccountType);
      setNewAccount("");
      setImportAccountId(account.id);
      await reload();
    });
  };

  const showPreview = (e: FormEvent) => {
    e.preventDefault();
    if (!file || importAccountId === null) return;
    run(async () => setPreview(await api.preview(importAccountId, file)));
  };

  const confirmImport = () => {
    if (!file || importAccountId === null) return;
    run(async () => {
      const result = await api.commit(importAccountId, file);
      setPreview(null);
      setFile(null);
      if (fileInput.current) fileInput.current.value = "";
      await reload();
      setStatus({ kind: "info", text: `Imported ${result.inserted} transactions, skipped ${result.skipped} duplicates.` });
    });
  };

  const createCategory = (name: string, parent: string | null) =>
    run(async () => {
      await api.createCategory(name, parent);
      await reload();
      setStatus({ kind: "info", text: parent ? `Added ${name} inside ${parent}.` : `Added ${name}.` });
    });

  const renameCategory = (c: Category, name: string) =>
    run(async () => {
      await api.renameCategory(c.id, name);
      await reload();
    });

  const deleteCategory = (c: Category) =>
    run(async () => {
      const result = await api.deleteCategory(c.id);
      await reload();
      setStatus({
        kind: "info",
        text: `Deleted ${c.name}. ${result.moved} transactions moved to ${c.parent ?? UNCATEGORIZED}.`,
      });
    });

  const toggleNeed = (c: Category, isNeed: boolean) =>
    run(async () => {
      await api.setCategoryNeed(c.id, isNeed);
      await reload();
    });

  const undoImport = (imp: ImportRecord) => {
    if (!window.confirm(`Undo import of ${imp.filename}? Its ${imp.row_count} transactions will be removed.`)) return;
    run(async () => {
      await api.undoImport(imp.id);
      await reload();
    });
  };

  const addRule = (e: FormEvent) => {
    e.preventDefault();
    run(async () => {
      await api.createRule(rule.match_text.trim(), rule.category.trim());
      setRule({ match_text: "", category: "" });
      await reload();
      setStatus({ kind: "info", text: "Rule saved and applied to matching transactions." });
    });
  };

  const deleteRule = (r: Rule) => {
    if (!window.confirm(`Delete the rule "${r.match_text}" → ${r.category}?`)) return;
    run(async () => {
      await api.deleteRule(r.id);
      await reload();
      setStatus({
        kind: "info",
        text: "Rule deleted. Future imports won't use it; transactions it already categorized keep their category.",
      });
    });
  };

  return (
    <div className="settings">
      <h1>Import and settings</h1>

      <section>
        <h2>Import a statement</h2>
        <div className="row">
          <label>
            Account{" "}
            <select value={importAccountId ?? ""} onChange={(e) => setImportAccountId(Number(e.target.value))}>
              {accounts.length === 0 && <option value="">No accounts yet</option>}
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({ACCOUNT_TYPES[a.type] ?? a.type})
                  {a.last4 ? ` ••${a.last4}` : ""}
                </option>
              ))}
            </select>
          </label>
          <form onSubmit={addAccount} className="row">
            <label>
              New account <input value={newAccount} onChange={(e) => setNewAccount(e.target.value)} />
            </label>
            <select
              aria-label="Account type"
              value={newAccountType}
              onChange={(e) => setNewAccountType(e.target.value as AccountType)}
            >
              {Object.entries(ACCOUNT_TYPES).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
            <button disabled={!newAccount.trim()}>Add</button>
          </form>
        </div>
        <form onSubmit={showPreview} className="row">
          <label>
            Statement CSV (Chase, Citi, Bilt or SoFi){" "}
            <input
              ref={fileInput}
              type="file"
              accept=".csv,text/csv"
              onChange={(e) => {
                setFile(e.target.files?.[0] ?? null);
                setPreview(null);
              }}
            />
          </label>
          <button disabled={!file || importAccountId === null}>Preview</button>
        </form>

        {preview && (
          <div className="preview">
            {preview.warning && <p className="status error">{preview.warning}</p>}
            {preview.already_imported && <p className="status error">This exact file was already imported.</p>}
            <p>
              {preview.bank} statement{preview.last4 ? ` (card ••${preview.last4})` : ""}: {preview.rows.length} rows found, {newRows} new.
            </p>
            <TransactionTable
              rows={preview.rows.map((r, i) => ({ ...r, id: i, account: "" }))}
              flag={(r) => (preview.rows[r.id].duplicate ? "Duplicate" : "New")}
            />
            <div className="row">
              <button onClick={confirmImport} disabled={newRows === 0}>
                Import {newRows} transactions
              </button>
              <button className="secondary" onClick={() => setPreview(null)}>
                Cancel
              </button>
            </div>
          </div>
        )}
      </section>

      <section>
        <h2>Import history</h2>
        {imports.length === 0 ? (
          <p className="muted">Nothing imported yet.</p>
        ) : (
          <ul className="imports">
            {imports.map((imp) => (
              <li key={imp.id}>
                <span>
                  {imp.filename} · {imp.account} · {imp.row_count} rows ·{" "}
                  {new Date(imp.imported_at).toLocaleString("en-US", {
                    month: "2-digit",
                    day: "2-digit",
                    year: "numeric",
                    hour: "numeric",
                    minute: "2-digit",
                  })}
                </span>
                <button className="secondary" onClick={() => undoImport(imp)}>
                  Undo
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2>Categories</h2>
        <p className="muted">
          Add your own categories, or subcategories to be more specific (e.g. Movies inside Entertainment). A parent's totals
          include its subcategories. Mark what you need to live on, such as housing, groceries and utilities, as needs.
        </p>
        <NeedsSentence txns={txns} categories={categories} />
        <CategoryManager categories={categories} onCreate={createCategory} onRename={renameCategory} onDelete={deleteCategory} onToggleNeed={toggleNeed} />
      </section>

      <section>
        <h2>Category rules</h2>
        <p className="muted">Transactions whose description contains the text get this category, overriding the bank’s.</p>
        <form onSubmit={addRule} className="row">
          <label>
            Description contains{" "}
            <input value={rule.match_text} onChange={(e) => setRule({ ...rule, match_text: e.target.value })} />
          </label>
          <label>
            Category{" "}
            <input
              value={rule.category}
              onChange={(e) => setRule({ ...rule, category: e.target.value })}
              list="category-names"
            />
            <datalist id="category-names">
              {categoryNames.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </label>
          <button disabled={!rule.match_text.trim() || !rule.category.trim()}>Add rule</button>
        </form>
        {rules.length === 0 ? (
          <p className="muted">No rules yet.</p>
        ) : (
          <ul className="imports">
            {rules.map((r) => (
              <li key={r.id}>
                <span>
                  Description contains <strong>{r.match_text}</strong> → {r.category}
                </span>
                <button className="secondary" onClick={() => deleteRule(r)} aria-label={`Delete rule ${r.match_text}`}>
                  Delete
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
