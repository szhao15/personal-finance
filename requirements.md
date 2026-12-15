# Personal Finance App — Requirements

Project scope and constraints. Features and ideas live in [backlog.md](backlog.md).

## Vision

An application to help me (and others) manage personal finances: see all spending in one place, track every investment account, and eventually ask questions about my finances in plain English, **without giving up privacy**.

This is also a learning project, so some technology choices are made partly for what they teach (local LLMs, AWS, security engineering, data parsing, full-stack TypeScript and Python).

## Scope

The app is organized into sections that match the backlog's epics:

- **Budgeting:** import bank and card statements; track spending, income and budgets.
- **Portfolio:** import investment accounts, including retirement (401k, HSA, IRA) and brokerage, and track progress toward goals.
- **Assistant (later):** ask questions about my finances using a private, local model.

## Guiding principles

1. **Privacy by default.** Financial data never leaves the user's control unless the user explicitly opts in.
2. **Local-first.** The app runs fully on the user's own machine. Cloud hosting is optional and comes later.
3. **No third-party data sharing.** No analytics, telemetry or ad trackers. No bank aggregator (e.g. Plaid or SimpleFIN): data comes in by file import only.
4. **User owns the data.** The user can export or permanently delete everything at any time.
5. **Start small.** Build a working slice end to end, then add to it.

## Privacy and security rules

These apply to every story.

- Encrypt data at rest (FileVault locally, KMS if hosted) and use HTTPS once the app is hosted or shared.
- Don't keep uploaded files after parsing; keep only the extracted data.
- No account numbers, amounts or descriptions in logs.
- Store and show only the last 4 digits of account numbers.
- AI features are local by default and have read-only access to data.

## Tech stack

- **Frontend:** React and TypeScript (Vite), Recharts
- **Backend:** Python and FastAPI, SQLAlchemy and Alembic
- **Database:** PostgreSQL
- **Running it:** Docker Compose
- **Testing:** pytest and Vitest

**Money rule:** never store currency as floats. Use `NUMERIC(12,2)` and Python `Decimal`. Negative = money out, positive = money in.

## Decisions (2026-11-04)

- **Users:** built for one user (me), running locally, with no login screen for now. Making it public later is a goal and a future phase.
- **Database:** data is stored in a Docker volume and backed up with `pg_dump`.
- **Running the app:** three services (`db`, `backend`, `frontend`) started with `docker compose up`, all bound to `127.0.0.1`. The DB password lives in an ignored `.env` file.
- **Dev vs. prod:** separate Compose projects and databases. `finance-dev` (default) holds only generated fake data. `finance-prod` (`./prod`) holds real statements and is never run while developing with an AI assistant.
- **Imports:** parsed in memory and previewed before saving. Only the transactions and an import record with the file's SHA-256 hash are saved.
- **Deferred:** which local model to use is decided when the assistant is built.
