---
name: review-story
description: Review a finished story or its pull request with the user, and once they approve it, remove the story from backlog.md. Use when a story branch or PR is ready for review, when the user asks to review one, or when they approve one ("looks good", "approved", "ready to merge").
---

# Review a story

[backlog.md](../../../backlog.md) lists only work that is left, with no status column. A story leaves it here, when the user approves the work, and at no other time.

## Prepare the review

1. Find the story's branch (`feature/fin-<n>-…`) and its pull request, if it has one.
2. Check it is ready: `origin/develop` is merged in, the backend and frontend tests and the type check pass, and the `demo-story` recording shows the current version. Fix what's missing first.
3. Read the full diff against `origin/develop`. Check it against the story's description and the rules in `requirements.md`.
4. Tell the user what changed, how it was checked, what was not checked, and any part of the story that isn't done. Send the demo if they haven't seen it.
5. Ask whether they approve it. Passing tests, a merged branch or your own review are not approval.

If they ask for changes, make them as feedback commits (see `next-story`), then review again.

## After the user approves

On the story's branch, so the backlog changes in the same merge as the code:

1. Merge `origin/develop` if it has moved, and re-run the tests.
2. In `backlog.md`:
   - delete the story's row, and any story note only it used;
   - remove its ID from other stories' "Depends on";
   - add or update a line in "Already built" for what now exists;
   - if part of the story is left, keep the row but rewrite its title and description to cover only that part, and leave "Depends on" references that need it;
   - add rows for follow-ups the user agreed to.
3. Commit as `FIN-<n>: remove from backlog, approved` and push.
4. Merge only if the user said to merge. Otherwise tell them it is ready to merge.

If the work was already merged without this step, make the same `backlog.md` edit on a new branch.
