---
name: demo-story
description: Record a human-paced video and screenshots of a story working in the real app, using fake data. Use after implementing a backlog story, before a merge, or when the user asks to see or verify a feature.
---

# Demo a story

Unit tests aren't enough for review: the user wants to watch each feature work in the real UI, at a pace they can follow.

## Rules

- **Fake data only.** Never run `./prod` or point a demo at real statements. `run.sh` generates fake data and starts its own throwaway database.
- **One app at a time.** Every copy of the app uses ports 5173, 8000 and 5432, so record stories one after another.
- **Recordings are not kept in the repo.** Write them to the session's scratchpad and send them in chat with `SendUserFile`.
- **Drive the UI only.** Do not call the API directly, and do not seed the database.
- **Match the proof to the change.** For a small visual change (an icon, spacing, wording), send only a screenshot of it. Send a video for a new feature or a changed flow.
- **Don't film the setup.** List the accounts and statements the story needs in `accounts`. They are imported through the page before recording starts, and the video opens with a few seconds on what was loaded. Film an import only when the story is about importing.

## Steps

1. Write a scenario file in the scratchpad (not in the repo). It exports `accounts` (`name`, `file` in `dev-data/`, and `type` when it isn't a credit card) and `default async function (demo)`, which starts on the Overview with that data loaded and uses only these helpers:
   - `demo.say(text)`: show a caption for what comes next.
   - `demo.click(locator, caption)`, `demo.select(locator, option, caption)`, `demo.type(locator, text, caption)`, `demo.upload(locator, demo.data("fake_chase_card.csv"), caption)`: each captions the step, moves a visible cursor to the control, highlights it, pauses, acts, and pauses again.
   - `demo.show(locator, caption, "shot-name")`: scroll to a result, hold it on screen and save a screenshot.
   - `demo.page` for locators, and `demo.wait()` after an action whose result loads slowly.

   Go straight to the story and show each acceptance point of the story with its own caption, ending on the result.
2. Run it against the story's checkout, after the branch has merged the latest `develop` (so the demo shows what the PR will merge):

   ```bash
   sh .claude/skills/demo-story/run.sh <checkout> <scenario.mjs> <scratchpad>/demo-<story> <story>
   ```

   `DEMO_PACE=1.5` slows it further. The first run installs Playwright and Chromium into this skill's folder and cache.
3. Look at the screenshots yourself before sending anything. If a step failed or shows the wrong thing, fix the scenario or report the bug; don't send a broken demo as proof.
4. Send the video and the key screenshots (or only the screenshot, for a small visual change) with `SendUserFile`, with a caption saying what each shows and anything that looked wrong.

## Example scenario

```js
export const accounts = [
  { name: "Chase", file: "fake_chase_card.csv" }, // first, so the others learn categories from it
  { name: "Savings", file: "fake_sofi_savings.csv", type: "savings" },
];

export default async function (demo) {
  const { page } = demo;
  await demo.click(page.locator("nav a.spending"), "Open Spending");
  await demo.show(page.locator(".rows"), "Spending by category, against the usual amount", "categories");
}
```
