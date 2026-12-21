# Backlog

The one place for features and ideas. [requirements.md](requirements.md) holds only the project's scope and constraints.

**MVP goal:** each month, I can load my real statements and investment holdings and see what I earned, what I spent, what recurs, whether I'm within budget, how big my emergency fund should be, and how close I am to coast FIRE.

## How this works

| Priority | Meaning | Release |
|---|---|---|
| **P0** | The MVP goal can't be met without it | MVP |
| **P1** | Part of the MVP, built after the P0 stories | MVP |
| **P2** | Next up after the MVP | Enhancement |
| **P3** | Long-term or optional | Enhancement |

| Epic | Covers |
|---|---|
| **Budgeting** | Statements, spending, income, budgets and the emergency fund |
| **Portfolio** | Investment accounts, net worth and retirement goals |
| **Assistant** | Private AI features |
| **Platform** | Data, security, quality and hosting, used by every section |

- **Order:** rows are listed in the order to build them. The next story is the first one marked To do whose dependencies are all Done.
- **Status:** To do, In progress, or Done. Only one story is In progress at a time.
- **New stories:** take the next unused number (next: FIN-45) and go in the table for their priority.

## Already built

- **Budgeting:** CSV import for Chase, Citi and Bilt credit cards, with preview, duplicate detection, import history and undo
- **Budgeting:** accounts, and one transaction list with sorting and filters for account, date range and category
- **Budgeting:** categories and subcategories, rules, and learning from manual category changes
- **Budgeting:** card payments marked as transfers
- **Budgeting:** an Overview of the month against your usual spending, and a Spending page with a category pie, any date range, top merchants and month-by-month totals
- **Platform:** one design for every section: side tabs, plain sentences, light and dark themes, and a phone layout (FIN-44)
- **Platform:** separate dev (fake data) and prod (real data) copies

## MVP

| ID | Epic | Title | Description | Priority | Depends on | Status |
|---|---|---|---|---|---|---|
| FIN-1 | Budgeting | Import checking and savings statements | CSV import for bank accounts, with an account type when creating an account. | P0 | | To do |
| FIN-2 | Budgeting | Detect transfers between my accounts | Mark card payments from checking and moves to savings as transfers, so nothing is counted twice. | P0 | FIN-1 | To do |
| FIN-3 | Budgeting | Track monthly income | A section for income by month, taken from bank deposits or entered by hand. | P0 | FIN-1 | To do |
| FIN-4 | Budgeting | Detect recurring transactions | Find charges from the same merchant at a similar amount and regular interval. List subscriptions with the total monthly cost. | P0 | | To do |
| FIN-40 | Budgeting | Show recurring transactions in budgets | In each budget, show the recurring transactions that count against it and how much of the budget they take up. | P0 | FIN-4, FIN-5 | To do |
| FIN-41 | Budgeting | Mark different spending categories as needs (default: housing, groceries, utlities, transportation, health & insurance) | The user has the abillity to select different categories as a need, with a monthly total of all needs that can be used for an emergency fund calculator | P0 | | To do |
| FIN-19 | Portfolio | Import investment holdings | CSV import from brokerages (Fidelity, Vanguard, Schwab) for 401k, Roth IRA, Traditional IRA, HSA, taxable and cash accounts: ticker, shares, cost basis and value. | P0 | | To do |
| FIN-20 | Portfolio | Portfolio views | Total value, asset allocation (by account and combined) and breakdown by tax treatment. | P0 | FIN-19 | To do |
| FIN-15 | Budgeting | Emergency fund calculator | Monthly needs times 3, 6 or 9 months, or a number of months I choose. Show how much of that target is already saved. | P1 | FIN-41 | To do |
| FIN-42 | Portfolio | Coast FIRE calculator | Set a coast FIRE goal (ages, retirement spending, withdrawal rate and expected return, all editable), choose which investment accounts count, and show how close I am. | P1 | FIN-19 | To do |
| FIN-6 | Budgeting | Savings rate and needs vs. wants | Show needs, wants and savings as shares of income. | P1 | FIN-3, FIN-41 | To do |
| FIN-7 | Budgeting | Income vs. expenses chart | Cash flow per month. | P1 | FIN-3 | To do |
| FIN-8 | Budgeting | Search transactions and filter by amount | Text search and a minimum and maximum amount. | P1 | | To do |
| FIN-44 | Platform | Consistent UX and design | Based on the Statement mockup (`design/mockups/a-statement.html`): icon and word tabs, a category pie, a date picker, and budgets inside Spending instead of their own tab. New sections reuse the pieces in `frontend/src/ui.tsx` and `Charts.tsx`. | P0 | | Done |
| FIN-11 | Platform | Automated checks in CI | GitHub Actions runs lint, tests and dependency and security scans on every push. | P1 | | To do |

## Enhancements: next (P2)

| ID | Epic | Title | Description | Priority | Depends on | Status |
|---|---|---|---|---|---|---|
| FIN-5 | Budgeting | Monthly budgets | Set a budget per category and show budget vs. actual with progress bars and overspending warnings. Part of the Spending page, not a separate tab (FIN-44). For a custom date range, add up whole months, share part months out by day, and count bills such as rent in full if they fall due in the range. | P0 | | To do |
| FIN-9 | Platform | Export and back up data | Download everything as CSV or JSON, and make encrypted backups. | P1 | | To do |
| FIN-10 | Platform | Delete all data | One action that permanently removes everything, with a confirmation. | P1 | | To do |
| FIN-12 | Budgeting | Notes and tags | Add notes and tags to a transaction. | P2 | | To do |
| FIN-13 | Budgeting | Split transactions | Divide one transaction across several categories. | P2 | | To do |
| FIN-14 | Budgeting | Subscription warnings and upcoming bills | Flag price increases and forgotten subscriptions, and list bills coming due. | P2 | FIN-4 | To do |
| FIN-16 | Budgeting | Savings goals | Targets such as "Vacation: $3k by June", with progress. | P2 | | To do |
| FIN-17 | Budgeting | Monthly and yearly reports | Summaries, including a year-end spending report. | P2 | | To do |
| FIN-18 | Budgeting | Import OFX/QFX files | Support the other common bank export formats. | P2 | | To do |
| FIN-21 | Portfolio | Net worth over time | Assets (including manual ones such as a home or car) minus liabilities (cards, loans), from periodic snapshots. | P2 | FIN-19 | To do |
| FIN-38 | Platform | Ponytail audit | Run the audit and fix the underlying issues it finds. | P2 | | To do |

## Enhancements: long-term (P3)

| ID | Epic | Title | Description | Priority | Depends on | Status |
|---|---|---|---|---|---|---|
| FIN-23 | Portfolio | Market prices | Fetch current prices by sending only ticker symbols, never quantities or account details. Allow manual entry and turning it off. | P3 | FIN-19 | To do |
| FIN-24 | Portfolio | Performance and fund overlap | Returns over time, contributions vs. gains, dividends, S&P 500 comparison and funds held in several accounts. | P3 | FIN-19 | To do |
| FIN-25 | Assistant | Local AI assistant | Ask questions in plain English. See notes below. | P3 | | To do |
| FIN-26 | Assistant | AI category suggestions | A local model suggests categories for unknown merchants. | P3 | | To do |
| FIN-28 | Budgeting | Import PDF statements | The hardest format to parse. | P3 | | To do |
| FIN-29 | Budgeting | Tax helpers | Tag tax-relevant transactions (charitable, medical, HSA-eligible) and track 401k, IRA and HSA contribution limits. | P3 | | To do |
| FIN-30 | Budgeting | Alerts | Unusual spending, large transactions and budget limits reached. | P3 | FIN-5 | To do |
| FIN-43 | Budgeting | Offer to create a rule | When I change a merchant's category, offer to save it as a rule. | P3 | | To do |
| FIN-32 | Platform | Login, MFA and HTTPS | Required before anyone else uses the app or it is hosted. argon2 or bcrypt passwords, TOTP. | P3 | | To do |
| FIN-34 | Platform | Optional AWS deployment | A second, hosted mode. See notes below. | P3 | FIN-32 | To do |
| FIN-36 | Platform | End-to-end tests | Playwright tests of the main flows. | P3 | | To do |
| FIN-37 | Platform | Desktop app | Revisit a Tauri wrapper after the MVP. | P3 | | To do |
| FIN-39 | Platform | Evaluate Graphify | See how much it can save on token usage. | P3 | | To do |

## Story notes

**FIN-25, local AI assistant**
- Example questions: "How much did I spend on dining in Q2 vs. Q1?", "What subscriptions am I paying for?", "What's my Roth vs. pre-tax split?"
- A local model (e.g. Ollama running Llama, Qwen or Mistral), with plain tool calling before any framework.
- The model calls read-only tools (e.g. `get_spending_by_category(start, end)`) or writes read-only SQL that is checked before it runs.
- Defend against prompt injection, such as instructions hidden in a merchant description.
- Show exactly which data was sent to the model for each answer.

**FIN-34, AWS deployment**
- Compute: ECS Fargate, App Runner or Lambda
- Data: RDS PostgreSQL with KMS; S3 with SSE-KMS and lifecycle rules that delete raw statements
- Auth, secrets and auditing: Cognito, Secrets Manager, CloudTrail and CloudWatch (no sensitive data in logs)
- Infrastructure as code: Terraform or AWS CDK
- Compare Amazon Bedrock with a local model
