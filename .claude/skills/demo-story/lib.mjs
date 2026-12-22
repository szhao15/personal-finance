// Human-paced UI demo helpers. A scenario file exports `default async function (demo)` and uses
// these helpers, so every recording moves at a speed a reviewer can follow:
// each action shows a caption saying what is about to happen, moves a visible cursor to the
// element, highlights it, pauses, acts, then pauses again before the next step.
import { chromium } from "@playwright/test";
import { mkdirSync, renameSync } from "node:fs";
import path from "node:path";

const PACE = Number(process.env.DEMO_PACE ?? 1); // 2 = twice as slow
const BEFORE_MS = 1200 * PACE; // looking for the control
const AFTER_MS = 1200 * PACE; // watching what the action changed
const TYPE_DELAY_MS = 90 * PACE; // per keystroke

const OVERLAY = `
  #demo-caption { position: fixed; left: 50%; bottom: 24px; transform: translateX(-50%); z-index: 2147483647;
    background: rgba(17,24,39,.92); color: #fff; font: 600 18px system-ui, sans-serif; padding: 10px 18px;
    border-radius: 8px; max-width: 80vw; text-align: center; pointer-events: none; }
  #demo-cursor { position: fixed; left: 0; top: 0; width: 22px; height: 22px; margin: -11px 0 0 -11px;
    border-radius: 50%; background: rgba(239,68,68,.35); border: 2px solid rgb(239,68,68);
    z-index: 2147483647; pointer-events: none; transition: transform .6s ease; }
  #demo-cursor.press { background: rgba(239,68,68,.8); }
  .demo-highlight { outline: 3px solid rgb(239,68,68) !important; outline-offset: 3px !important; }
`;

/** Before recording: wait for the app, then add each account and import its statement through the
 *  page at full speed, so the video doesn't spend time on it. */
async function prepare(browser, { url, accounts, data }) {
  const page = await browser.newPage();
  // Vite installs packages on first start and the API runs migrations.
  for (let i = 0; ; i++) {
    try {
      await page.goto(url, { timeout: 10000 });
      await page.getByRole("heading", { name: "Personal Finance" }).waitFor({ timeout: 5000 });
      await page.waitForTimeout(1500);
      if (!(await page.getByRole("alert").isVisible())) break;
    } catch {}
    if (i > 90) throw new Error("the app did not come up");
    await page.waitForTimeout(3000);
  }
  if (accounts.length) await page.locator("nav a.settings").click();
  for (const { name, file, type = "credit_card" } of accounts) {
    const form = page.locator("form", { has: page.getByText("New account") });
    await form.getByRole("textbox").fill(name);
    await form.getByLabel("Account type").selectOption(type);
    await form.getByRole("button", { name: "Add", exact: true }).click();
    await page.locator("select option:checked", { hasText: name }).waitFor({ state: "attached" });
    await page.locator('input[type="file"]').setInputFiles(path.join(data, file));
    await page.getByRole("button", { name: "Preview" }).click();
    await page.getByRole("button", { name: /^Import \d+ transactions$/ }).click();
    await page.locator(".imports li", { hasText: file }).waitFor();
    console.log("loaded:", name, await page.getByText(/^Imported \d+ transactions/).innerText());
  }
  await page.close();
}

/** Open the video with a few seconds on the accounts and transactions that were loaded. */
async function showLoaded({ page, say }) {
  const glance = async (tab, section, caption) => {
    await page.locator(`nav a.${tab}`).click();
    await section.evaluate((el) => el.scrollIntoView({ block: "start" }));
    await say(caption);
  };
  await glance("settings", page.locator("section", { has: page.getByRole("heading", { name: "Import history" }) }), "Already loaded: these accounts and fake statements");
  await glance("spending", page.locator("section.transactions"), "And their transactions");
  await page.goto(page.url().split("#")[0]); // start the story from the Overview
  await page.waitForLoadState("networkidle");
}

export async function record({ url, scenario, accounts = [], data, out, name }) {
  mkdirSync(out, { recursive: true });
  const browser = await chromium.launch();
  try { await prepare(browser, { url, accounts, data }); } catch (error) { await browser.close(); throw error; }
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    recordVideo: { dir: out, size: { width: 1440, height: 900 } },
  });
  const page = await context.newPage();
  const shots = [];
  let n = 0;

  const ensureOverlay = () =>
    page.evaluate((css) => {
      if (document.getElementById("demo-caption")) return;
      const style = document.createElement("style");
      style.textContent = css;
      document.head.append(style);
      for (const id of ["demo-caption", "demo-cursor"]) {
        const el = document.createElement("div");
        el.id = id;
        document.body.append(el);
      }
    }, OVERLAY);

  const demo = {
    page,
    data: (file) => path.join(data, file),
    wait: (ms = AFTER_MS) => page.waitForTimeout(ms),

    /** Show a caption describing the current step. */
    async say(text) {
      await ensureOverlay();
      await page.evaluate((t) => (document.getElementById("demo-caption").textContent = t), text);
      console.log("step:", text);
      await page.waitForTimeout(BEFORE_MS);
    },

    /** Caption, move the cursor to the element, highlight it, pause, run the action, pause. */
    async act(locator, caption, action) {
      await ensureOverlay();
      await locator.scrollIntoViewIfNeeded();
      await page.evaluate((t) => (document.getElementById("demo-caption").textContent = t), caption);
      console.log("step:", caption);
      const box = await locator.boundingBox();
      if (box) {
        await page.evaluate(
          ([x, y]) => (document.getElementById("demo-cursor").style.transform = `translate(${x}px, ${y}px)`),
          [box.x + box.width / 2, box.y + box.height / 2],
        );
      }
      await locator.evaluate((el) => el.classList.add("demo-highlight"));
      await page.waitForTimeout(BEFORE_MS);
      await page.evaluate(() => document.getElementById("demo-cursor").classList.add("press"));
      await action(locator);
      await page.evaluate(() => document.getElementById("demo-cursor")?.classList.remove("press"));
      await locator.evaluate((el) => el.classList.remove("demo-highlight")).catch(() => {});
      await page.waitForTimeout(AFTER_MS);
    },

    click: (locator, caption) => demo.act(locator, caption, (l) => l.click()),
    select: (locator, option, caption) => demo.act(locator, caption, (l) => l.selectOption(option)),
    type: (locator, text, caption) =>
      demo.act(locator, caption, async (l) => {
        await l.fill("");
        await l.pressSequentially(text, { delay: TYPE_DELAY_MS });
      }),
    upload: (locator, file, caption) => demo.act(locator, caption, (l) => l.setInputFiles(file)),

    /** Scroll to a region, caption it, hold so it can be read, and save a screenshot of it. */
    async show(locator, caption, shotName) {
      await locator.scrollIntoViewIfNeeded();
      await demo.say(caption);
      await locator.evaluate((el) => el.classList.add("demo-highlight"));
      await page.waitForTimeout(2000 * PACE);
      await locator.evaluate((el) => el.classList.remove("demo-highlight"));
      if (shotName) {
        const file = path.join(out, `${String(++n).padStart(2, "0")}-${shotName}.png`);
        await page.evaluate(() => (document.getElementById("demo-caption").style.visibility = "hidden"));
        await locator.screenshot({ path: file });
        await page.evaluate(() => (document.getElementById("demo-caption").style.visibility = ""));
        shots.push(file);
      }
    },
  };

  await page.goto(url);
  await page.waitForLoadState("networkidle");

  try {
    if (accounts.length) await showLoaded(demo);
    await scenario(demo);
    await demo.say("End of demo");
  } finally {
    const video = page.video();
    await context.close();
    await browser.close();
    const file = path.join(out, `${name}-walkthrough.webm`);
    renameSync(await video.path(), file);
    console.log("video:", file);
    for (const s of shots) console.log("screenshot:", s);
  }
}
