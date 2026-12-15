# personal-finance

Privacy-first, local-first personal finance app: React and TypeScript in `frontend/`, FastAPI and PostgreSQL in `backend/`. Run instructions are in `README.md`.

## Where things go

- `requirements.md`: scope, principles, constraints and decisions. Keep it short; no features.
- `backlog.md`: every feature and idea, as stories with an ID, epic, priority and status.

## Working from the backlog

- If nothing is being worked on and the user hasn't asked for something else, use the `next-story` skill.
- When a new feature or follow-up comes up, add it to `backlog.md`.
- Update a story's status as its work starts and finishes.

## Rules

- Never run `./prod` or read `.env.prod` or real statements. Develop with the fake data in `dev-data/`.
- Money is `Decimal` / `NUMERIC(12,2)`, never float. Negative = money out.
- Tests: `docker compose exec backend pytest` and `cd frontend && npm test`. Claude's settings block `docker compose exec`, so ask the user to run the backend tests.
