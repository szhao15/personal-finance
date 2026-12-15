---
name: next-story
description: Pick up the next piece of work from backlog.md. Use when nothing is being worked on, when asked "what's next", to continue or start backlog work, or to add or reprioritize stories.
---

# Next story

[backlog.md](../../../backlog.md) is the source of truth for what to build.

## Pick up work

1. Read `backlog.md`.
2. If a story is **In progress**, resume it. Check the code and `git status` to see how far it got.
3. Otherwise take the first **To do** story, top to bottom, whose "Depends on" stories are all **Done**.
4. Tell the user which story it is (ID, title, priority) and how you read it. If the description leaves a choice that changes what you would build, ask before building.
5. Set its status to **In progress**, then implement it within the rules in `requirements.md`.
6. Verify it with tests, using fake dev data only. Set **Done** only when it works; if something could not be checked, leave it In progress and say why.
7. Add a line to "Already built" for what now exists. Do not commit unless asked.

One story at a time. A direct request from the user comes before the backlog.

## Add or reprioritize

- Put new ideas in `backlog.md`, not `requirements.md`.
- Give each story the next unused ID, an epic, a priority, a short description and any dependencies, then update the "next" number.
- Keep rows in build order: a story goes below the stories it depends on.
- Do not change the priority of an existing story unless the user asks; suggest it instead.
