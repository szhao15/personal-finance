---
name: next-story
description: Pick up the next piece of work from backlog.md. Use when nothing is being worked on, when asked "what's next", to continue or start backlog work, or to add or reprioritize stories.
---

# Next story

[backlog.md](../../../backlog.md) is the source of truth for what to build. It lists only work that is left and has no status column: a story with an unmerged `feature/fin-<n>-…` branch is in progress, and one that is no longer listed is done.

## Pick up work

1. Read `backlog.md`.
2. Look for stories already in progress: `git fetch origin`, then `git branch -a --no-merged origin/develop` and `git worktree list`. Resume one unless another session is working on it. Check its commits and `git status` to see how far it got.
3. Otherwise take the first story, top to bottom, that has no unmerged branch and whose "Depends on" stories are no longer in the backlog.
4. Tell the user which story it is (ID, title, priority) and how you read it. If the description leaves a choice that changes what you would build, ask before building.
5. Create its branch and push it, which marks the story as in progress, then implement it within the rules in `requirements.md` (see "Branches and commits" below).
6. Verify it with tests, using fake dev data only, then record it working with the `demo-story` skill and send the recording. If something could not be checked, say what and why.
7. Bring the branch up to date with `develop`, resolve any conflicts, and open the PR (see "Before the PR").
8. Review it with the user through the `review-story` skill, which removes the story from the backlog once they approve. Do not remove it yourself before that.

One story at a time per session. A direct request from the user comes before the backlog.

## Branches and commits

- **One branch per story**, cut from the latest `develop`: `git fetch origin` first, then branch from `origin/develop`. Name it `feature/fin-<n>-<short-slug>`, e.g. `feature/fin-4-recurring-charges`. Never commit straight to `develop` or `main`.
- **Commit as you go.** Commit each working step (tests passing) on the story branch rather than one commit at the end. Start each message with the story ID: `FIN-4: Detect monthly and yearly charges`.
- **Push after each commit** once the branch exists on GitHub, so the work is never only local.
- **Feedback gets its own commit.** When the user, or an orchestrating session on the user's behalf, asks for a change, make it in a separate commit and push it:

  ```
  FIN-1: feedback: keep bank deposits out of spending

  Feedback: paychecks into checking and savings lowered "Total spent";
  track income separately.
  Change: added isIncome/isSpending and an Income tile; card refunds
  still offset spending.
  ```

  The first line names the change; the body records what was asked and what was done, so the git history shows why the code changed.
- End each commit message with the attribution line the session's instructions give.

## Before the PR

1. `git fetch origin` and merge `origin/develop` into the story branch.
2. If there are conflicts, resolve them so both sides keep working: keep both stories' changes, and renumber an Alembic migration if two branches added the same number. Commit the merge as `FIN-<n>: merge develop` and say in the body which files conflicted and how they were resolved.
3. Re-run the backend and frontend tests and the type check on the merged result, and re-record the demo if the merge changed what it shows.
4. Push, then open the PR against `develop` with: what changed, how it was verified (tests and demo), what wasn't verified, and any follow-up other branches need.
5. Only merge when the user says so. After a PR merges, other open story branches merge `develop` again before their own PR.

## Several stories in parallel

When the user asks for an orchestrator, start one session per story. Each session:
- works in its own worktree on its own `feature/fin-<n>-…` branch from `develop`, and follows "Branches and commits" above;
- stops and asks the orchestrator when a choice would change what gets built; the orchestrator asks the user rather than guessing;
- does not start the Docker stack while others are running (they share ports); the orchestrator records demos one at a time.

The orchestrator relays feedback to the session that owns the story, so each change lands as a feedback commit on that story's branch, and it reviews each branch (tests, a trial merge of all branches, demos) before asking the user to merge.

## Add or reprioritize

- Put new ideas in `backlog.md`, not `requirements.md`.
- Give each story the next unused ID, an epic, a priority, a short description and any dependencies, then update the "next" number.
- Keep rows in build order: a story goes below the stories it depends on.
- Do not change the priority of an existing story unless the user asks; suggest it instead.
