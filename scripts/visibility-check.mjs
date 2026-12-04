// Playwright normally emulates focus, so switching tabs can keep a page visible.
// Use a fresh Chrome profile with its native focus behavior for this check.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { chromium } from "playwright-core";
import { startServer } from "./serve.mjs";

const chrome =
  process.env.CHROME_PATH ??
  {
    darwin: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    win32: join(
      process.env.ProgramFiles ?? "C:\\Program Files",
      "Google/Chrome/Application/chrome.exe",
    ),
  }[process.platform] ??
  "google-chrome";
const server = await startServer({ root: "_site" });
const profile = await mkdtemp(join(tmpdir(), "matinee-visibility-"));
const child = spawn(
  chrome,
  [
    `--user-data-dir=${profile}`,
    "--headless=new",
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-background-networking",
    "--window-size=1280,900",
    "--remote-debugging-port=0",
    "about:blank",
  ],
  { stdio: ["ignore", "ignore", "pipe"] },
);
const closed = new Promise((resolve) => child.once("close", resolve));
let browser;
try {
  const lines = createInterface({ input: child.stderr });
  const endpoint = await new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error("Chrome did not start in time.")),
      15000,
    );
    timer.unref();
    child.once("error", reject);
    child.once("exit", () =>
      reject(new Error("Chrome exited before the visibility check.")),
    );
    lines.on("line", (line) => {
      const match = line.match(/^DevTools listening on (ws:\/\/\S+)/);
      if (!match) return;
      clearTimeout(timer);
      resolve(match[1]);
    });
  });
  browser = await chromium.connectOverCDP(endpoint, { noDefaults: true });
  const context = browser.contexts()[0];
  const page = context.pages()[0] ?? (await context.newPage());
  await page.goto(server.url);
  await page.locator("#player .play").click();
  await page.waitForFunction(
    () => document.querySelector("#player").elapsedMs > 400,
  );
  const other = await context.newPage();
  await other.bringToFront();
  await page.waitForFunction(
    () =>
      document.hidden && document.querySelector("#player").status === "paused",
    null,
    { polling: 100, timeout: 5000 },
  );
  const paused = await page
    .locator("#player")
    .evaluate((card) => card.elapsedMs);
  assert.equal(
    await page.locator("#player video").evaluate((video) => video.paused),
    true,
  );
  await other.waitForTimeout(600);
  await page.bringToFront();
  await page.waitForFunction(() => !document.hidden);
  await page.waitForTimeout(300);
  assert.equal(
    await page.locator("#player").evaluate((card) => card.elapsedMs),
    paused,
  );
  assert.equal(await page.locator("#balance").innerText(), "10");
  await page.locator("#player .paused-play").click();
  await page.waitForFunction(
    (at) => document.querySelector("#player").elapsedMs > at + 200,
    paused,
  );
  console.log("Chrome tab switch paused the watch until explicit resume.");
} finally {
  await browser?.close();
  if (child.pid && child.exitCode === null) child.kill();
  await closed;
  await server.close();
  await rm(profile, { recursive: true, force: true, maxRetries: 3 });
}
