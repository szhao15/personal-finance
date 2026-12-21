# personal-finance

Privacy-first, local-first personal finance app: React and TypeScript in `frontend/`, FastAPI and PostgreSQL in `backend/`. Run instructions are in `README.md`.

## Where things go

- `requirements.md`: scope, principles, constraints and decisions. Keep it short; no features.
- `backlog.md`: every feature and idea still to build, as stories with an ID, epic and priority.

## Working from the backlog

- If nothing is being worked on and the user hasn't asked for something else, use the `next-story` skill.
- When a new feature or follow-up comes up, add it to `backlog.md`.
- The backlog lists only work that is left. When I approve a story's pull request, the `review-story` skill removes it; don't remove it earlier.
- Before a story is merged, show it working with the `demo-story` skill: a human-paced recording of the real UI with fake data, sent in chat and never committed.

## Git

- Every story or change gets its own `feature/…` branch from the latest `develop`; never commit directly to `develop` or `main`.
- Commit and push incrementally. Feedback from the user gets its own `FIN-<n>: feedback: …` commit describing what was asked and changed.
- Before opening a PR, merge `develop` into the branch, resolve conflicts and re-run tests. The `next-story` skill has the details.

## Rules

- Never run `./prod` or read `.env.prod` or real statements. Develop with the fake data in `dev-data/`.
- Money is `Decimal` / `NUMERIC(12,2)`, never float. Negative = money out.
- Tests: `cd frontend && npm test` and `npx tsc --noEmit`. Claude's settings block `docker compose exec`, so run backend tests outside Docker: `python3 -m venv .venv && .venv/bin/pip install -r backend/requirements.txt && cd backend && ../.venv/bin/pytest`.
