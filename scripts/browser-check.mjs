// A real Chrome check for the standalone demo. It serves the built _site
// locally, runs the complete watch and credit flow, and inspects the host
// previews and the 390 pixel layouts. No external site is visited.
import assert from "node:assert/strict";
import { rewrites } from "../examples/rewrites.mjs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { chromium } from "playwright-core";
import { startServer } from "./serve.mjs";
import { reviewPlacements } from "./placement-check.mjs";

const output = "output/browser";
await mkdir(output, { recursive: true });

const server = await startServer({ root: "_site" });
const browser = await chromium.launch({
  headless: true,
  ...(process.env.CHROME_PATH
    ? { executablePath: process.env.CHROME_PATH }
    : { channel: "chrome" }),
});

const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const errors = [];
const network = [];
page.on("pageerror", (error) => errors.push(`page: ${error.message}`));
page.on("console", (message) => {
  if (message.type() === "error") errors.push(`console: ${message.text()}`);
});
page.on("request", (request) => {
  const url = new URL(request.url());
  if (url.protocol === "http:" || url.protocol === "https:")
    network.push(request.url());
});

const text = async (selector) =>
  (await page.locator(selector).textContent())?.trim();
const creditRows = () =>
  page.locator("#wallet-entries tr").evaluateAll((rows) =>
    rows.map((row) => Array.from(row.cells, (cell) => cell.textContent)),
  );
const adStatus = () =>
  page.evaluate(() =>
    document.querySelector("matinee-card")?.getAttribute("data-status"),
  );
const adAction = (action) =>
  page.evaluate((name) => {
    document
      .querySelector("matinee-card")
      ?.shadowRoot?.querySelector(`[data-action=${name}]`)
      ?.click();
  }, action);
const waitForControls = (tab, visible) => tab.waitForFunction((shown) => {
  const root = document.querySelector("#player").shadowRoot;
  const opacity = (node) => getComputedStyle(node).opacity;
  return [...root.querySelectorAll(".control, .tag")].every((node) =>
    opacity(node) === (shown ? "1" : "0")
  ) && [".sponsor", ".meter"].every((selector) =>
    root.querySelector(selector).checkVisibility({ checkOpacity: true })
  );
}, visible, { timeout: 5000 });
const videoState = () =>
  page.evaluate(() => {
    const video = document
      .querySelector("matinee-card")
      ?.shadowRoot?.querySelector("video");
    if (!video) return null;
    return {
      currentTime: video.currentTime,
      paused: video.paused,
      readyState: video.readyState,
      poster: video.getAttribute("poster"),
      src: video.getAttribute("src"),
    };
  });

try {
  await page.goto(server.url, { waitUntil: "domcontentloaded" });
  await page.locator(".mt-app").waitFor({ timeout: 20_000 });
  await page.waitForFunction(
    () => document.querySelector("#balance")?.textContent?.trim() === "10",
  );
  await page.waitForFunction(
    () => {
      const video = document
        .querySelector("matinee-card")
        ?.shadowRoot?.querySelector("video");
      return video && video.readyState >= 1;
    },
    null,
    { timeout: 15_000 },
  );

  assert.equal(await text("#balance"), "10");
  assert.equal(await page.locator("#send").isDisabled(), true);
  assert.equal(await page.locator("#replay").isDisabled(), true);
  assert.equal(await page.locator("#copy").isDisabled(), true);
  assert.equal(await text("#credits .mt-model"), "Sage Mini");
  assert.match(
    await page.locator("#credits").getAttribute("aria-label"),
    /Sage Mini · 10 credits/,
  );
  assert.equal(await text("#price"), "10 credits per reply");
  const adChrome = await page.evaluate(() => {
    const player = document.querySelector("matinee-card");
    return {
      sponsor: player?.getAttribute("sponsor"),
      duration: player?.shadowRoot?.querySelector(".tag")?.textContent,
      playLabel: player?.shadowRoot
        ?.querySelector("[data-action='start']")
        ?.getAttribute("aria-label"),
    };
  });
  assert.equal(adChrome.sponsor, "Still");
  assert.equal(await text("#player .sponsor"), "Sponsored · Still");
  assert.equal(await text("#player .caption"), "+40 credits · 4 replies");
  assert.equal(await text("#player .reward"), "+40 credits · 4 replies");
  assert.equal(adChrome.duration, "0:08");
  assert.match(adChrome.playLabel, /Earn 40 credits · 4 replies/);

  const visibleText = await page.evaluate(() => {
    const clone = document.querySelector("main")?.cloneNode(true);
    if (!clone) return "";
    clone
      .querySelectorAll(".mt-sr-only, [hidden], #format option")
      .forEach((node) => node.remove());
    return clone.textContent?.replace(/\s+/g, "") ?? "";
  });
  assert.equal(visibleText, "matineeSageMini10creditsDismiss10creditsperreply");

  const firstView = await page.evaluate(() => ({
    title: document.title,
    appTop: document.querySelector("#app")?.getBoundingClientRect().top,
    appVisible:
      (document.querySelector("#app")?.getBoundingClientRect().top ??
        Infinity) < innerHeight,
    inlineAd: !!document.querySelector("matinee-card")?.closest(".mt-ad"),
    rail: !!document.querySelector(".mt-rail"),
    sidebar: getComputedStyle(document.querySelector(".mt-sidebar")).display,
    thread: document.querySelector("#thread")?.children.length,
    player: !!document.querySelector("matinee-card"),
    video: !!document
      .querySelector("matinee-card")
      ?.shadowRoot?.querySelector("video"),
  }));
  assert.equal(firstView.title, "Matinee");
  assert.ok(firstView.appTop < 500);
  assert.equal(firstView.appVisible, true);
  assert.equal(firstView.inlineAd, true);
  assert.equal(firstView.rail, false);
  assert.notEqual(firstView.sidebar, "none");
  assert.equal(firstView.thread, 0);
  assert.equal(firstView.player, true);
  assert.equal(firstView.video, true);

  const film = await videoState();
  assert.match(film.poster, /still-matinee\.jpg/);
  assert.match(film.src, /still-matinee\.mp4/);
  await page.screenshot({ path: `${output}/desktop-inline.png` });

  await page.keyboard.press("Tab");
  const skip = await page.evaluate(() => {
    const active = document.activeElement;
    const style = getComputedStyle(active);
    return {
      text: active?.textContent?.trim(),
      outline: `${style.outlineStyle} ${style.outlineWidth}`,
    };
  });
  assert.equal(skip.text, "Skip to the demo");
  assert.equal(skip.outline, "solid 2px");

  const smallTargets = await page.evaluate(() => {
    const controls = [
      ...document.querySelectorAll("button, a, summary, input, select"),
    ];
    const player = document.querySelector("matinee-card");
    if (player?.shadowRoot)
      controls.push(...player.shadowRoot.querySelectorAll("button"));
    return controls
      .filter((element) => {
        const rect = element.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) return false;
        if (rect.right < 0 || rect.bottom < 0) return false;
        return rect.width < 32 || rect.height < 32;
      })
      .map((element) => ({
        label:
          element.textContent?.trim() || element.getAttribute("aria-label"),
        width: Math.round(element.getBoundingClientRect().width),
        height: Math.round(element.getBoundingClientRect().height),
      }));
  });
  assert.deepEqual(smallTargets, []);

  // Spend the starting credit with a real question, then start the film.
  await page.locator("#message").fill("What does a reply cost?");
  assert.ok(await page.locator("#price").isVisible());
  await page.locator("#send").click();
  await page.waitForFunction(
    () => document.querySelector("#balance")?.textContent?.trim() === "0",
  );
  assert.ok(await page.locator("#send").isHidden());
  assert.ok(await page.locator("#restore").isHidden());
  assert.equal(
    await page.locator("#message").getAttribute("placeholder"),
    "10 credits needed for a reply",
  );
  assert.equal(await page.locator("#message").isDisabled(), true);
  assert.equal(
    await page.evaluate(
      () => document.querySelector("#thread")?.children.length,
    ),
    2,
  );
  assert.match(await text("#thread"), /10 credits per reply/);

  await page.locator("#dismiss").click();
  assert.equal(await text("#restore"), "Show offer");
  assert.equal(await page.locator("#composer button:visible").count(), 1);
  await page.locator("#restore").click();
  assert.equal(await adStatus(), "idle");
  assert.ok(await page.locator("#restore").isHidden());
  assert.equal(await page.locator("#player").isVisible(), true);
  assert.equal(await text("#balance"), "0");

  await page.locator("#player .play").click();
  await page.waitForFunction(
    () =>
      document.querySelector("matinee-card")?.getAttribute("data-status") ===
      "playing",
  );
  await page.waitForFunction(
    () =>
      (document
        .querySelector("matinee-card")
        ?.shadowRoot?.querySelector("video")?.currentTime ?? 0) > 0.6,
    null,
    { timeout: 10_000 },
  );
  assert.equal((await videoState()).paused, false);
  assert.ok(await page.locator("#player .caption").isHidden());

  assert.equal(
    await page.locator("#player video").evaluate((v) => v.muted),
    true,
  );
  await waitForControls(page, false);
  const countdown = await text("#player .tag");
  assert.match(countdown, /^0:0[1-7]$/);
  await page.screenshot({ path: `${output}/desktop-playing.png` });
  await page.locator("#player").hover();
  await waitForControls(page, true);
  await page.locator("#player [data-action=pause]").click();
  await page.waitForFunction(
    () =>
      document.querySelector("matinee-card")?.getAttribute("data-status") ===
      "paused",
  );
  assert.equal((await videoState()).paused, true);
  assert.ok(await page.getByRole("button", { name: /^Resume sponsored placement/ }).isVisible());
  assert.ok(await page.locator("#player .sponsor").isVisible());
  assert.ok(await page.locator("#discard").isVisible());
  await page.screenshot({ path: `${output}/desktop-paused.png` });
  const pausedClock = await text("#player .tag");
  await page.waitForTimeout(1100);
  assert.equal(await text("#player .tag"), pausedClock);
  await page.locator("#player .paused-play").click();
  await page.waitForFunction(
    () =>
      document.querySelector("matinee-card")?.getAttribute("data-status") ===
      "playing",
  );
  assert.equal((await videoState()).paused, false);

  await page.waitForFunction(
    () => document.querySelector("#balance")?.textContent?.trim() === "40",
    null,
    { timeout: 30_000 },
  );
  assert.equal(await text("#balance"), "40");
  const credited = await page.evaluate(() =>
    Array.from(document.querySelectorAll(".mt-system")).some((node) =>
      (node.getAttribute("aria-label") ?? "").includes("Receipt verified"),
    ),
  );
  assert.equal(credited, true);
  assert.equal(await text("#thread .mt-system"), "+40 Sage Mini credits");
  assert.match(await text("#announcer"), /Receipt verified/);
  assert.ok(await page.locator("#announcer").evaluate((node) =>
    node.offsetWidth <= 1 && node.offsetHeight <= 1
  ), "The receipt announcement should not occupy space over the creative");
  assert.equal(await adStatus(), "completed");
  assert.equal((await videoState()).paused, true);
  assert.equal(await page.locator("#replay").isEnabled(), true);
  await page.locator("#app").scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${output}/desktop-completed.png` });

  await page.locator("#credits").click();
  assert.equal(await text("#wallet-total"), "40");
  assert.equal(await text("#wallet-start"), "10");
  assert.equal(await text("#wallet-earned"), "+40");
  assert.equal(await text("#wallet-spent"), "−10");
  assert.match(await text("#wallet-replies"), /4 replies available/);
  assert.match(await text("#wallet-remaining"), /2 of 3/);
  assert.doesNotMatch(await text("#credits-dialog"), /What does a reply cost/);
  await page.screenshot({ path: `${output}/credit-activity.png` });
  const historyToggle = page.locator("#wallet-history summary");
  await historyToggle.press("Enter");
  assert.ok(await page.locator("#wallet-history table").isVisible());
  assert.deepEqual(await creditRows(), [
    ["Reply", "−10", "0"],
    ["Sponsored · Still", "+40", "40"],
  ]);
  await page.keyboard.press("Escape");
  assert.equal(await page.evaluate(() => document.activeElement.id), "credits");

  await page.locator("#dismiss").click();
  assert.equal(await text("#balance"), "40");
  assert.equal(await page.locator("#player").isVisible(), false);

  // The receipt and trace are optional detail behind Developer.
  await page.locator("#developer").scrollIntoViewIfNeeded();
  await page.locator("#developer").click();
  await page.locator("#developer-dialog[open]").waitFor();
  assert.match(await text("#receipt"), /"receiptId": "rcpt_/);
  assert.match(await text("#trace"), /matinee:completed/);
  assert.ok(await page.locator(".mt-snippets").isHidden());
  assert.ok(await page.locator(".mt-examples").isHidden());
  await page.screenshot({ path: `${output}/desktop-developer.png` });

  // A replayed receipt must be visible as a rejection, not a second credit.
  await page.locator("#replay").click();
  assert.equal(await text("#balance"), "40");
  assert.match(await text("#replay-note"), /receipt_used/);
  const replayRejected = await page.evaluate(() =>
    Array.from(document.querySelectorAll(".mt-system")).some((node) =>
      (node.getAttribute("aria-label") ?? "").includes("Replay rejected"),
    ),
  );
  assert.equal(replayRejected, true);
  await page.locator(".mt-integration summary").first().press("Space");
  await page.keyboard.press("Tab");
  assert.ok(await page.locator(".mt-snippets pre:focus").count());
  assert.match(await text(".mt-snippets"), /signing secret is public/);
  assert.equal(await text("#snippet-cap"), "3");
  await page.locator(".mt-integration summary").last().press("Enter");
  await page.keyboard.press("Tab");
  assert.equal(await page.locator(".mt-examples a:focus").getAttribute("href"), "hosts.html");
  assert.ok(await page.locator('.mt-examples [href^="https://github.com/"]').isVisible());

  await page.locator("#reset").click();
  assert.equal(await page.locator("#player").isVisible(), true);
  assert.equal(await text("#balance"), "10");
  assert.equal(
    await page.evaluate(
      () => document.querySelector("#thread")?.children.length,
    ),
    0,
  );
  assert.equal(await adStatus(), "idle");
  assert.match(await text("#receipt"), /Complete a watch/);
  await page.locator("#developer-dialog [data-close]").click();
  await page
    .locator("#developer-dialog")
    .waitFor({ state: "hidden", timeout: 5_000 });
  assert.equal(
    await page.evaluate(() => document.activeElement?.id),
    "developer",
  );

  // The explanation is available on demand, not required to use the demo.
  await page.locator("#how").scrollIntoViewIfNeeded();
  await page.locator("#how").click();
  await page.locator("#how-dialog[open]").waitFor();
  assert.match(await text("#how-dialog"), /single\s+use/);
  await page.locator("#how-dialog [data-close]").click();
  await page
    .locator("#how-dialog")
    .waitFor({ state: "hidden", timeout: 5_000 });
  assert.equal(await page.evaluate(() => document.activeElement?.id), "how");

  // Narrow layout: no horizontal overflow, the app stays usable.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.locator(".mt-app").waitFor({ timeout: 20_000 });
  const mobile = await page.evaluate(() => ({
    width: document.documentElement.scrollWidth,
    viewport: innerWidth,
    app: document.querySelector("#app")?.getBoundingClientRect().width,
    sidebar: getComputedStyle(document.querySelector(".mt-sidebar")).display,
    controls: Array.from(document.querySelectorAll(".mt-head-actions > *"))
      .filter((node) => node.checkVisibility())
      .map((node) => node.id),
  }));
  assert.equal(mobile.width, mobile.viewport);
  assert.ok(mobile.app <= mobile.viewport);
  assert.equal(mobile.sidebar, "none");
  assert.deepEqual(mobile.controls, ["credits", "how", "developer"]);
  await page.locator("#app").scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${output}/mobile-demo.png` });

  // Dismiss an active watch with the keyboard and recover without autoplay.
  await page.locator("#player .play").click();
  await page.waitForFunction(
    () => document.querySelector("#player").elapsedMs > 250,
  );
  // Exercise live sound on a separate watch. A browser media interruption
  // after unmuting must never be treated as a completed watch.
  const sound = page.locator("#player .sound");
  await sound.click();
  assert.equal(
    await page.locator("#player video").evaluate((v) => v.muted),
    false,
  );
  assert.equal(await sound.getAttribute("aria-label"), "Turn sound off");
  await sound.click();
  assert.equal(
    await page.locator("#player video").evaluate((v) => v.muted),
    true,
  );
  await page.locator("#dismiss").press("Enter");
  assert.equal(await page.evaluate(() => document.activeElement.id), "restore");
  assert.equal(await page.locator("#player").isVisible(), false);
  assert.equal((await videoState()).paused, true);
  assert.equal(
    await page.locator("#player").evaluate((card) => card.elapsedMs),
    0,
  );
  assert.equal(await page.locator("#replay").isDisabled(), true);
  assert.equal(await page.locator("#message").isEnabled(), true);
  assert.equal(await text("#placement-state"), "Watch progress cleared");
  await page.screenshot({ path: `${output}/mobile-dismissed.png` });
  await page.keyboard.press("Tab");
  assert.equal(await page.evaluate(() => document.activeElement.id), "message");
  await page.keyboard.type("How much is a reply?");
  await page.keyboard.press("Enter");
  assert.equal(await text("#balance"), "0");
  assert.ok(await page.locator("#player").isHidden());
  assert.equal(await page.evaluate(() => document.activeElement.id), "restore");
  await page.keyboard.press("Enter");
  assert.equal(await page.locator(".mt-ad:focus").count(), 1);
  assert.equal(await adStatus(), "idle");
  assert.equal(await text("#balance"), "0");
  assert.equal(await page.locator("#earlier .mt-msg").count(), 2);
  await page.reload();

  // Leaving the viewport pauses the clock. It does not auto resume.
  // The secondary controls now follow the film. Use a short viewport
  // and verify that scrolling actually takes the film below 35 percent.
  await page.setViewportSize({ width: 390, height: 250 });
  await page.locator("matinee-card").scrollIntoViewIfNeeded();
  await adAction("start");
  await page.waitForFunction(
    () =>
      document.querySelector("matinee-card")?.getAttribute("data-status") ===
      "playing",
  );
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  assert.ok(await page.locator("#player").evaluate((card) => {
    const { top, height } = card.getBoundingClientRect();
    return innerHeight - top < height * 0.35;
  }), "The film must leave the visible area");
  await page.waitForFunction(
    () =>
      document.querySelector("matinee-card")?.getAttribute("data-status") ===
      "paused",
    null,
    { timeout: 5_000 },
  );
  assert.equal(await adStatus(), "paused");

  // Component switcher: the same contract in four formats.
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.locator("#app").scrollIntoViewIfNeeded();
  const formatPicker = page.locator("#format");
  const waitForFormat = (name) => page.waitForFunction(
    (value) => document.querySelector("#player").dataset.format === value, name,
  );
  async function chooseFormat(name) {
    await formatPicker.selectOption(name);
    await waitForFormat(name);
  }
  assert.match(await text('#format [value="logo"]'), /clears watch progress/);
  await formatPicker.press("l");
  await waitForFormat("logo");
  assert.equal(await formatPicker.inputValue(), "logo");
  assert.ok(await page.locator(".mt-format-logo").isVisible());
  assert.equal(
    await page.locator("matinee-card").getAttribute("data-format"),
    "logo",
  );
  assert.equal(await page.locator("matinee-card").getAttribute("src"), null);
  assert.equal(await page.locator(".mt-creative-logo").count(), 1);
  await page.screenshot({ path: `${output}/desktop-logo.png` });

  await chooseFormat("text");
  assert.equal(await page.locator(".mt-creative-text").count(), 1);
  await chooseFormat("film");
  assert.equal(
    await page.locator("matinee-card").getAttribute("src"),
    "assets/still-matinee.mp4",
  );
  assert.equal(await page.locator(".mt-creative-logo").count(), 0);
  await page.locator("#app").scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${output}/desktop-formats.png` });

  // Every disclosure pauses playback and returns keyboard focus.
  for (const id of ["credits", "why", "transcript", "how", "developer"]) {
    await adAction("start");
    await page.waitForFunction(
      () => document.querySelector("#player").elapsedMs > 100,
    );
    await page.locator(`#${id}`).click();
    assert.equal(await adStatus(), "paused");
    if (id === "why") assert.match(await text("#why-dialog"), /no targeting/);
    if (id === "transcript")
      assert.match(await text("#film-lines"), /desk in the morning light[.].*No dialogue/s);
    await page.keyboard.press("Escape");
    assert.equal(await page.evaluate(() => document.activeElement.id), id);
    assert.equal(await adStatus(), "paused");
  }
  await page.locator("#player").evaluate((card) => card.reset());
  await page.locator("#player .play").focus();
  await page.keyboard.press("Enter");
  await page.waitForFunction(
    () => document.querySelector("#player").elapsedMs > 200,
  );
  await page.keyboard.press("Space");
  assert.equal(await adStatus(), "paused");
  await page.keyboard.press("Enter");
  assert.equal(await adStatus(), "playing");
  await page.locator("#player").evaluate((card) => {
    card.disabled = true;
  });
  assert.equal(await adStatus(), "paused");
  await page.locator("#player").evaluate((card) => {
    card.disabled = false;
    card.reset();
  });

  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const [width, height] of [
    [1366, 768],
    [1280, 720],
    [1280, 800],
    [1024, 675],
    [768, 720],
    [640, 480],
    [768, 1024],
    [390, 844],
    [366, 640],
    [320, 640],
  ]) {
    await page.setViewportSize({ width, height });
    const geometry = await page.evaluate(() => {
      const box = (selector) =>
        document.querySelector(selector).getBoundingClientRect();
      const card = document.querySelector("#player").shadowRoot;
      const reward = card.querySelector(".reward").getBoundingClientRect();
      const play = card.querySelector(".play").getBoundingClientRect();
      const input = document.querySelector("#message");
      const context = document.createElement("canvas").getContext("2d");
      context.font = getComputedStyle(input).font;
      return (
        document.documentElement.scrollWidth <= innerWidth &&
        reward.right + 4 <= play.left &&
        context.measureText(input.placeholder).width <= input.clientWidth &&
        box(".mt-toolbar").top >= box("#player").bottom &&
        box("#dismiss").right <= box("#composer").right + 1 &&
        box("#dismiss").width >= 32 &&
        box("#how").width >= 32 &&
        box("#developer").right <= box("#app").right &&
        box(".mt-head-actions").right <= box("#app").right &&
        box("#credits").right <= box("#how").left &&
        box("#credits").right >= box("#balance").right &&
        document.querySelector("#credits").scrollWidth <=
          document.querySelector("#credits").clientWidth + 1 &&
        box("#composer").bottom <= innerHeight &&
        box("#player").bottom <= box("#messages").bottom &&
        box("#player").top >= box("#messages").top &&
        Math.abs(box("#player").width - box("#composer").width) < 2 &&
        Math.abs(box("#player").width / box("#player").height - 16 / 9) <
          0.02 &&
        getComputedStyle(document.documentElement).scrollBehavior === "auto"
      );
    });
    assert.ok(geometry, `Demo must fit at ${width}px`);
    await page.screenshot({ path: `${output}/demo-${width}x${height}.png` });
  }
  // Increasing text size must leave the price, balance and whole offer in view.
  for (const [width, height] of [[320, 640], [390, 844], [1360, 890]]) {
    await page.setViewportSize({ width, height });
    const legible = await page.evaluate(() => {
      const box = (selector) => document.querySelector(selector).getBoundingClientRect();
      const size = (selector) => parseFloat(getComputedStyle(document.querySelector(selector)).fontSize);
      const price = size("#price");
      const balance = size("#balance");
      document.documentElement.style.fontSize = "200%";
      try {
        return (
          size("#price") >= 2 * price &&
          size("#balance") >= 2 * balance &&
          document.documentElement.scrollWidth <= innerWidth &&
          box("#player").bottom <= box("#messages").bottom + 1 &&
          box("#price").bottom <= box("#composer").bottom &&
          box("#price").right <= box("#composer").right &&
          box("#credits").right <= box("#how").left &&
          box("#credits").bottom <= box(".mt-chat-head").bottom
        );
      } finally {
        document.documentElement.style.removeProperty("font-size");
      }
    });
    assert.ok(legible, `Keep the exchange visible with larger text at ${width}px`);
  }
  // Wide aspect ratios with a minimum height used to push controls past
  // the clipped edge. Exercise the real pointer targets on narrow screens.
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    for (const format of ["logo", "image", "text"]) {
      await chooseFormat(format);
      assert.ok(await page.locator(".mt-format-" + format).isVisible());
      const card = page.locator("#player");
      const withinFrame = (element) => {
        const box = element.getBoundingClientRect();
        const frame = element.getRootNode().host.getBoundingClientRect();
        return (
          box.width > 0 && box.left >= frame.left && box.right <= frame.right
        );
      };
      assert.ok(await card.locator(".tag").evaluate(withinFrame));
      assert.ok(await card.locator(".play").evaluate(withinFrame));
      await card.locator(".play").click();
      assert.equal(await card.locator(".mt-creative").evaluate(
        (art) => art.getAnimations({ subtree: true }).length,
      ), 0, "Reduced motion should hold a single composed frame");
      await card.locator('[data-action="pause"]').click();
      assert.ok(await card.locator(".paused-play").evaluate(withinFrame));
      await card.locator(".paused-play").click();
      assert.equal(await adStatus(), "playing");
      await card.locator('[data-action="pause"]').click();
    }
  }
  await page.emulateMedia({ reducedMotion: "no-preference" });

  // Walk all twelve directed changes with the player and controls anchored.
  for (const width of [320, 390, 1360]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto(server.url);
    const geometry = () => page.locator("#player").evaluate((card) => {
      const box = (node) => {
        const { x, y, width, height } = node.getBoundingClientRect();
        return [x, y, width, height];
      };
      const play = card.shadowRoot.querySelector(".play");
      return [box(card), play.offsetLeft, play.offsetTop, box(document.querySelector("#format"))];
    });
    const mounted = await page.locator("#player").elementHandle();
    const before = await geometry();
    for (const name of ["logo", "image", "text", "film", "image", "logo",
                        "text", "image", "film", "text", "logo", "film"]) {
      await chooseFormat(name);
      await page.locator("#player .play").waitFor();
      assert.equal(await mounted.evaluate((card) => document.querySelector("#player") === card), true);
      assert.deepEqual(await geometry(), before, name + " moved the controls at " + width);
      assert.equal(await adStatus(), "idle");
      assert.equal(await text("#balance"), "10");
    }
    // A quick second choice may arrive before the first snapshot is ready.
    await formatPicker.evaluate((picker) => {
      for (const value of ["logo", "image", "text"]) {
        picker.value = value;
        picker.dispatchEvent(new Event("change", { bubbles: true }));
      }
    });
    await waitForFormat("text");
    assert.equal(await formatPicker.inputValue(), "text");
    assert.equal(await page.locator("#player .mt-line").count(), 1);
    assert.deepEqual(await geometry(), before);
    await mounted.dispose();
  }

  // The host art follows the mounted player through keyboard pause and resume.
  for (const width of [320, 390, 1360]) {
    await page.setViewportSize({ width, height: 844 });
    for (const format of ["logo", "image", "text"]) {
      await page.goto(server.url + "?format=" + format);
      assert.equal(await formatPicker.inputValue(), format);
      const card = page.locator("#player");
      const art = card.locator(".mt-creative");
      if (format === "image") await art.locator("img").waitFor();
      const clear = (button) => {
        const player = button.getRootNode().host;
        const control = button.getBoundingClientRect();
        return [...player.querySelectorAll(".mt-still-mark, .mt-line")].every((item) => {
          const box = item.getBoundingClientRect();
          return box.width && (box.right + 4 <= control.left || box.bottom + 4 <= control.top);
        });
      };
      assert.ok(await card.locator(".play").evaluate(clear), format + " poster " + width);
      await card.locator(".play").press("Enter");
      await page.waitForFunction(() => document.querySelector("#player").elapsedMs > 550);
      await page.keyboard.press("Space");
      assert.equal(await adStatus(), "paused");
      assert.ok(await card.locator(".paused-play:focus").evaluate(clear), format + " pause " + width);
      const times = async (node) => {
        // Chrome applies a requested pause on the next compositor frame.
        const shots = node.getAnimations({ subtree: true });
        await Promise.all(shots.map((animation) => animation.ready));
        return shots.map((animation) => [animation.playState, animation.currentTime]);
      };
      const paused = await art.evaluate(times);
      assert.ok(paused.length && paused.every(([state, ms]) => state === "paused" && ms > 0));
      if (format === "text") {
        assert.equal(await art.locator(".mt-line").count(), 1);
        assert.equal(await art.innerText().then((value) => value.replace(/\s+/g, " ")), "A quieter way to start.");
      }
      await page.waitForTimeout(100);
      assert.deepEqual(await art.evaluate(times), paused);
      await page.keyboard.press("Enter");
      assert.equal(await adStatus(), "playing");
      await page.waitForTimeout(150);
      assert.ok((await art.evaluate(times)).every(([state, ms], i) =>
        state === "running" && ms > paused[i][1]
      ));
      assert.equal(await text("#balance"), "10");
    }
  }

  // A tap on the picture pauses immediately, even over the former sound
  // target. Keyboard playback keeps the controls visible through inactivity.
  const phone = await browser.newPage({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
  });
  phone.on("pageerror", (error) => errors.push(`phone: ${error.message}`));
  await phone.goto(server.url);
  const phoneCard = phone.locator("#player");
  const phoneSound = phoneCard.locator(".sound");
  const frameBefore = await phoneCard.boundingBox();
  await phoneCard.locator(".play").tap();
  await waitForControls(phone, false);
  const speaker = await phoneSound.boundingBox();
  await phone.touchscreen.tap(speaker.x + speaker.width / 2, speaker.y + speaker.height / 2);
  assert.equal(await phoneCard.getAttribute("data-status"), "paused");
  await waitForControls(phone, true);
  assert.equal(await phoneSound.getAttribute("aria-pressed"), "false");
  await phoneSound.tap();
  assert.equal(await phoneSound.getAttribute("aria-pressed"), "true");
  assert.equal(await phoneCard.getAttribute("data-status"), "paused");
  await phone.keyboard.press("Shift+Tab");
  assert.equal(await phoneCard.locator(".paused-play:focus").count(), 1);
  await phone.keyboard.press("Enter");
  await phone.waitForFunction(() => document.querySelector("#player").elapsedMs > 4300);
  assert.equal(await phoneCard.locator("[data-action=pause]:focus-visible").count(), 1);
  await waitForControls(phone, true);
  await phone.waitForFunction(() => document.querySelector("#balance").textContent === "50");
  await phone.waitForTimeout(500);
  assert.deepEqual(await phoneCard.boundingBox(), frameBefore);
  assert.equal(await phone.locator("#message:focus").count(), 1);
  await phone.close();

  // Headless Chrome keeps its tab visible. Exercise the browser event handler
  // explicitly and check that returning to the page never resumes playback.
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(server.url);
  await page.locator("#player .play").click();
  await page.waitForFunction(
    () => document.querySelector("#player").elapsedMs > 250,
  );
  const frozen = await page.evaluate(() => {
    Object.defineProperty(document, "hidden", {
      configurable: true,
      value: true,
    });
    document.dispatchEvent(new Event("visibilitychange"));
    const card = document.querySelector("#player");
    card.resume();
    return card.elapsedMs;
  });
  assert.equal(await adStatus(), "paused");
  await page.evaluate(() => {
    delete document.hidden;
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await page.waitForTimeout(300);
  assert.equal(await adStatus(), "paused");
  assert.equal(
    await page.locator("#player").evaluate((card) => card.elapsedMs),
    frozen,
  );
  await adAction("resume");
  await page.waitForFunction(
    () => document.querySelector("#player").elapsedMs > 500,
  );
  const buffered = await page.locator("#player").evaluate((card) => {
    card.shadowRoot.querySelector("video").dispatchEvent(new Event("waiting"));
    return card.elapsedMs;
  });
  await page.waitForTimeout(350);
  assert.equal(
    await page.locator("#player").evaluate((card) => card.elapsedMs),
    buffered,
  );
  await chooseFormat("logo");
  assert.equal(await adStatus(), "idle");
  assert.equal(await text("#balance"), "10");
  assert.equal(
    await page.locator("#player").evaluate((card) => card.elapsedMs),
    0,
  );

  // A broken local film must never produce a timed fallback grant.
  const broken = await browser.newPage();
  await broken.goto(server.url);
  await broken.locator("#player").evaluate((card) => {
    card.setAttribute("src", "missing-film.mp4");
    card.start();
  });
  await broken.locator("#player .notice").waitFor();
  assert.match(await broken.locator("#player .notice").innerText(), /retry/);
  assert.equal(
    await broken.locator("#player").evaluate((card) => card.status),
    "idle",
  );
  assert.equal(await broken.locator("#balance").innerText(), "10");
  await broken.waitForTimeout(8200);
  assert.equal(await broken.locator("#balance").innerText(), "10");
  assert.equal(
    await broken.locator("#player").evaluate((card) => card.claim),
    null,
  );
  await broken.locator("#player").evaluate((card) => {
    card.setAttribute("src", "assets/still-matinee.mp4");
    card.start();
  });
  await broken.waitForFunction(
    () => document.querySelector("#player").elapsedMs > 250,
  );
  await broken.locator("#player").evaluate((card) => {
    card.reset();
    const video = card.shadowRoot.querySelector("video");
    video.play = () => Promise.reject(new Error("Playback denied"));
    card.start();
  });
  await broken.locator("#player .notice").waitFor();
  assert.equal(
    await broken.locator("#player").evaluate((card) => card.claim),
    null,
  );
  assert.equal(await broken.locator("#balance").innerText(), "10");
  await broken.close();

  // A real film plus two explicit creative watches use the whole session.
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.reload();
  for (const [format, balance] of [
    ["film", "50"],
    ["image", "90"],
    ["text", "130"],
  ]) {
    await chooseFormat(format);
    assert.ok(await page.locator(".mt-format-" + format).isVisible());
    await page.locator("#player .play").click();
    await page.waitForFunction(
      (expected) => document.querySelector("#balance").textContent === expected,
      balance,
      { timeout: 15000 },
    );
  }
  assert.equal(
    await page.locator("#player").evaluate((card) => card.disabled),
    true,
  );
  assert.match(await text("#thread"), /Session limit reached/);
  await adAction("replay");
  assert.equal(await adStatus(), "completed");
  assert.equal(await text("#balance"), "130");
  for (let reply = 0; reply < 13; reply++) {
    await page.locator("#message").fill("Reply");
    await page.locator("#message").press("Enter");
  }
  assert.equal(await text("#balance"), "0");
  assert.equal(await page.locator("#send").isDisabled(), true);
  assert.equal(
    await page.locator("#message").getAttribute("placeholder"),
    "Session limit reached",
  );

  await page.setViewportSize({ width: 320, height: 640 });
  await page.locator("#credits").click();
  assert.equal(await text("#wallet-total"), "0");
  assert.equal(await text("#wallet-earned"), "+120");
  assert.equal(await text("#wallet-spent"), "−130");
  assert.match(await text("#wallet-remaining"), /0 of 3/);
  assert.ok(await page.locator("#wallet-history table").isHidden());
  await historyToggle.press("Space");
  const fullHistory = await creditRows();
  assert.equal(fullHistory.length, 16);
  assert.deepEqual(fullHistory.at(-1), ["Reply", "−10", "0"]);
  await page.locator("#wallet-entries tr").last().scrollIntoViewIfNeeded();
  assert.ok(
    await page.locator("#credits-dialog").evaluate((dialog) => {
      const box = (selector) => dialog.querySelector(selector).getBoundingClientRect();
      const labels = box("th");
      return (
        labels.top >= box(".mt-dialog-head").bottom - 1 &&
        labels.bottom < box("#wallet-entries tr:last-child").top
      );
    }),
  );
  assert.ok(
    await page
      .locator("#credits-dialog")
      .evaluate((dialog) => dialog.scrollWidth === dialog.clientWidth),
  );
  await page.keyboard.press("Escape");
  await page.screenshot({ path: `${output}/exhausted.png` });
  await page.locator("#restart").click();
  assert.equal(await text("#balance"), "10");
  assert.equal(await page.locator("#restart").isVisible(), false);
  assert.equal(await page.evaluate(() => document.activeElement.id), "message");
  assert.equal(await adStatus(), "idle");
  assert.equal(
    await page.locator("#player").getAttribute("data-format"),
    "film",
  );
  assert.equal(await page.locator("#replay").isDisabled(), true);

  // The comparison changes only when the first offer appears.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(server.url + "index.html?placement=limit");
  assert.equal(await text("#balance"), "10");
  assert.ok(await page.locator("#player").isHidden());
  assert.ok(await page.locator(".mt-toolbar").isHidden());
  assert.ok(await page.locator("#restore").isHidden());
  await page.locator("#message").fill("   ");
  await page.locator("#message").press("Enter");
  assert.ok(await page.locator("#player").isHidden());
  await page.locator("#message").fill("How many credits?");
  await page.locator("#message").press("Enter");
  assert.equal(await text("#balance"), "0");
  assert.ok(await page.locator("#player .play").isVisible());
  assert.equal(await page.locator("#earlier .mt-msg").count(), 2);
  assert.equal(await page.locator(".mt-ad:focus").count(), 1);
  assert.equal(await adStatus(), "idle");
  assert.equal((await videoState()).paused, true);
  await page.locator("#dismiss").click();
  await page.locator("#restore").press("Enter");
  assert.equal(await adStatus(), "idle");
  await page.locator("#developer").click();
  await page.locator("#reset").click();
  assert.equal(await text("#balance"), "10");
  assert.equal(await page.locator("#earlier .mt-msg").count(), 0);
  assert.ok(await page.locator("#player").isHidden());
  assert.ok(await page.locator("#restore").isHidden());

  // Host previews: the same film in Claude, ChatGPT and Gemini style shells.
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(`${server.url}hosts.html`, {
    waitUntil: "domcontentloaded",
  });
  await page.locator(".host-window").waitFor();
  assert.equal(
    await page
      .locator('.host-rail [data-host="claude"]')
      .getAttribute("aria-pressed"),
    "true",
  );
  assert.equal(
    await page.locator(".host-window").getAttribute("data-host"),
    "claude",
  );
  assert.match(await text("#host-caption"), /Claude native film/);
  assert.equal(await page.locator(".host-native").count(), 1);
  assert.equal(await page.locator(".host-generic").count(), 0);
  assert.match(await text(".host-illustrative"), /Illustrative/i);
  await page.screenshot({ path: `${output}/hosts-desktop.png` });
  await page.locator(".host-window").scrollIntoViewIfNeeded();
  await page
    .locator(".host-window")
    .screenshot({ path: `${output}/hosts-window.png` });

  await page.locator('.host-rail [data-host="claude"]').focus();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  assert.equal(
    await page.locator(".host-window").getAttribute("data-host"),
    "chatgpt",
  );
  assert.match(await text("#host-caption"), /ChatGPT native film/);
  assert.equal(
    await page
      .locator('.host-rail [data-host="chatgpt"]')
      .getAttribute("aria-pressed"),
    "true",
  );
  assert.equal(
    await page
      .locator('.host-rail [data-host="claude"]')
      .getAttribute("aria-pressed"),
    "false",
  );

  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Space");
  assert.match(await text("#host-caption"), /Before/);
  assert.equal(
    await page
      .locator('.host-compare [data-view="before"]')
      .getAttribute("aria-pressed"),
    "true",
  );
  assert.equal(await page.locator(".host-generic").count(), 1);
  assert.equal(await page.locator(".host-native").count(), 0);
  await page.screenshot({ path: `${output}/hosts-before.png` });

  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  assert.equal(await page.locator(".host-native").count(), 1);
  assert.equal(await page.locator(".host-generic").count(), 0);

  await page.locator('.host-rail [data-host="gemini"]').click();
  assert.equal(
    await page.locator(".host-window").getAttribute("data-host"),
    "gemini",
  );
  assert.match(await text("#host-caption"), /Gemini native film/);
  assert.equal(
    await page
      .locator('.host-rail [data-host="gemini"]')
      .getAttribute("aria-pressed"),
    "true",
  );

  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.locator(".host-window").waitFor();
  const hostMobile = await page.evaluate(() => ({
    width: document.documentElement.scrollWidth,
    viewport: innerWidth,
    window: document.querySelector(".host-window")?.getBoundingClientRect()
      .width,
  }));
  assert.equal(hostMobile.width, hostMobile.viewport);
  assert.ok(hostMobile.window <= hostMobile.viewport);
  assert.ok(
    await page.evaluate(
      () =>
        document.querySelector(".host-composer").getBoundingClientRect()
          .right <=
        document.querySelector(".host-window").getBoundingClientRect().right,
    ),
  );
  await page.screenshot({ path: `${output}/hosts-mobile.png` });

  await page.setViewportSize({ width: 1360, height: 870 });
  await page.goto(server.url + "studio.html");
  await page.locator("#slot .play").waitFor();
  await page.screenshot({ path: `${output}/studio.png` });
  await page.locator("#new").click();
  await page.locator("#name").fill("Morning test");
  await page.locator("#amount").fill("60");
  await page.locator("#target").fill("1");
  await page.locator("#form .primary").click();
  assert.equal(await text("#status"), "Paused");
  assert.equal(await page.locator("matinee-card").count(), 1);
  await page.locator("#toggle").click();
  assert.equal(await text("#slot .reward"), "+60 credits");
  await page.locator("#slot .play").click();
  await page.waitForFunction(
    () => document.querySelector("matinee-card").elapsedMs > 250,
  );
  await page.locator("#toggle").click();
  assert.equal(await adStatus(), "paused");
  await page.locator("#toggle").click();
  assert.equal(await adStatus(), "paused");
  await page.locator("#slot .paused-play").press("Enter");
  await page.waitForFunction(
    () => document.querySelector("#status").textContent === "Complete",
    null,
    { timeout: 15000 },
  );
  assert.equal(await text("#count"), "1");
  assert.equal(await text("#issued"), "60");
  assert.equal(await page.evaluate(() => document.activeElement.id), "report");
  assert.equal(await page.locator("#slot .complete-replay").isVisible(), false);
  await page.locator("#receipt").click();
  assert.match(await text("#detail-body"), /rcpt_/);
  await page.keyboard.press("Escape");
  await page.locator("#report").click();
  assert.equal(await text("#proceeds"), "$0.016");
  assert.equal(await text("#fee"), "$0.004");
  assert.equal(await text("#total-credits"), "60");
  await page.locator("#cohorts summary").click();
  for (const [name, value] of Object.entries({
    offerUsers: "2",
    controlUsers: "1",
    offerSubs: "2",
    controlSubs: "1",
    offerCosts: "0.010",
    controlCosts: "0",
  }))
    await page.locator(`[name="${name}"]`).fill(value);
  assert.match(await text("#lift"), /^\$0\.003 per eligible user/);
  await page.screenshot({ path: `${output}/studio-report.png` });
  await page.locator("#billing-tab").click();
  assert.equal(await text("#unbilled"), "$0.02");
  await page.locator("#issue").click();
  assert.equal(await text("#unbilled"), "$0.00");
  assert.equal(await page.locator("#issue").isDisabled(), true);
  assert.match(await text("#invoices"), /demo-001/);
  await page.screenshot({ path: `${output}/studio-billing.png` });
  await page.keyboard.press("Escape");
  const download = page.waitForEvent("download");
  await page.locator("#export").click();
  const file = await (await download).path();
  await page.locator("#campaign").selectOption("still-pilot");
  assert.equal(await text("#issued"), "0");
  assert.equal(await page.locator("matinee-card").count(), 1);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await page.locator("#slot .play").waitFor();
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth),
    390,
  );
  await page.screenshot({
    path: `${output}/studio-mobile.png`,
    fullPage: true,
  });
  await page.locator("#report").click();
  assert.equal(await text("#proceeds"), "$0.00");
  await page.locator("#forecast").click();
  assert.equal(await text("#proceeds"), "$0.048");
  assert.equal(await page.locator("#cohorts").isVisible(), false);
  assert.ok(
    await page
      .locator("#pilot")
      .evaluate((el) => el.scrollWidth === el.clientWidth),
  );
  await page.screenshot({ path: `${output}/studio-report-mobile.png` });
  await page.locator("#billing-tab").click();
  assert.equal(await text("#inventory"), "3");
  assert.equal(await page.locator("#issue").isDisabled(), true);
  assert.ok(
    await page
      .locator("#pilot")
      .evaluate((el) => el.scrollWidth === el.clientWidth),
  );
  await page.screenshot({ path: `${output}/studio-billing-mobile.png` });
  await page.keyboard.press("Escape");
  await page.locator("#file").setInputFiles(file);
  await page.waitForFunction(
    () => document.querySelector("#title").textContent === "Morning test",
  );
  assert.equal(await text("#status"), "Paused");
  assert.equal(await text("#issued"), "0");
  assert.equal(await text("#reward"), "60 credits");

  await page.setViewportSize({ width: 1440, height: 960 });
  await page.goto(server.url + "studio.html?beta");
  await page.locator("#slot .play").waitFor();
  await page.screenshot({ path: output + "/cinema.png" });
  await page.locator("#slot .play").click();
  await page.waitForFunction(
    () => document.getElementById("count").textContent === "1",
    null,
    { timeout: 16000 },
  );
  assert.equal(await text("#counter"), "00:08");
  assert.equal(await text("#cinema"), "Review delivery");
  assert.equal(await text(".slate-wallet"), "Sage Mini · 40 credits");
  await page.locator("#cinema").click();
  const sponsor = page.locator(".sponsor-report[open]");
  const next = page.locator(".sr-next");
  const checkSponsor = async (state) => {
    await page
      .locator('.sponsor-report[open][data-state="' + state + '"]')
      .waitFor();
    assert.ok(
      await sponsor.evaluate((el) => el.scrollWidth === el.clientWidth),
    );
    assert.equal(await next.isVisible(), true);
    assert.ok(
      await sponsor.evaluate((el) =>
        el.querySelector(".sr-balance strong").offsetHeight <
        el.querySelector("#sponsor-title").offsetHeight,
      ),
      "The campaign count style must stay out of the sponsor report.",
    );
    assert.match(await text(".sr-foot"), /No money moves/);
  };
  await checkSponsor("hold");
  assert.equal(await text(".sr-observed"), "6.2 s");
  assert.equal(await text("#sponsor-title"), "Payment on hold");
  assert.equal(await text(".sr-balance strong"), "40 credits");
  const inspectFrame = async (second) => {
    await page.waitForFunction((time) => {
      const video = document.querySelector(".sr-screen video");
      return video.readyState >= 2 && video.paused && !video.seeking && !video.hidden &&
        Math.abs(video.currentTime - time) < 0.02;
    }, second, {timeout: 8000});
  };
  await inspectFrame(6.2);
  assert.ok(await page.locator(".sr-receipt").isHidden());
  await page.waitForTimeout(320);
  await page.screenshot({ path: output + "/measurement-hold.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  await checkSponsor("hold");
  await page.screenshot({ path: output + "/measurement-mobile.png" });
  const scrub = page.locator(".sr-scrub");
  await scrub.press("ArrowRight");
  await inspectFrame(6.3);
  assert.equal(await text(".sr-position"), "Outside reported time");
  await scrub.press("Home");
  await inspectFrame(0);
  assert.equal(await text(".sr-position"), "Within reported time");
  assert.equal(await text(".sr-observed"), "6.2 s");
  assert.equal(await text("#count"), "1");
  await next.click();
  await checkSponsor("closing");
  assert.equal(await text(".sr-observed"), "8.0 s");
  assert.equal(await text("#sponsor-title"), "Watch times match");
  await inspectFrame(8);
  assert.equal(await text("#issued"), "40");
  assert.ok(await page.locator(".sr-receipt").isHidden());
  await page.keyboard.press("Escape");
  await page.locator("#report").click();
  await page.locator("#billing-tab").click();
  await checkSponsor("closing");
  await next.click();
  await checkSponsor("ready");
  assert.match(await text("#sponsor-note"), /fictional \$1\.00 price/);
  await page.setViewportSize({ width: 1440, height: 960 });
  assert.equal(await text(".sr-next"), "Simulate payment · $1.00");
  await next.click();
  await checkSponsor("paid");
  assert.equal(await text(".sr-next"), "Simulate payout · $0.80");
  assert.equal(await text(".sr-fee"), "$0.20");
  await page.screenshot({ path: output + "/studio-payment.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  await next.click();
  await checkSponsor("sent");
  assert.equal(await text("#sponsor-title"), "Sage received $0.80");
  assert.equal(await text(".sr-next"), "Done");
  await page.screenshot({ path: output + "/studio-payout-mobile.png" });
  await page.setViewportSize({ width: 320, height: 640 });
  await checkSponsor("sent");
  assert.ok(
    await sponsor.evaluate((el) =>
      el.querySelector(".sr-foot span").getBoundingClientRect().bottom <=
      el.getBoundingClientRect().bottom,
    ),
    "Keep the simulation disclosure visible with the payout on small phones.",
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator(".sr-cases summary").click();
  await page.locator(".sr-refund").click();
  assert.match(await text(".sr-cases p"), /reverse .0.80/);
  await page.locator(".sr-dispute").click();
  assert.match(await text(".sr-cases p"), /evidence deadline/);
  await page.keyboard.press("Escape");
  await page.reload();
  await page.locator("#slot .play").waitFor();
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth),
    390,
  );
  assert.equal(
    await page.evaluate(
      () => getComputedStyle(document.documentElement).backgroundColor,
    ),
    "rgb(17, 18, 15)",
  );
  await page.screenshot({ path: output + "/cinema-mobile.png" });
  await page.keyboard.press("Escape");
  assert.ok(await page.locator("#report").isVisible());
  // The partner walkthrough follows the same receipt without a second watch.
  await page.goto(server.url + "index.html?partner");
  await page.locator("#player .play").waitFor();
  assert.equal(await text("#balance"), "0");
  assert.ok(await page.locator("#message").isDisabled());
  assert.equal(await page.locator(".mt-grant").count(), 0);
  assert.equal(await text("#player .reward"), "+40 credits · 4 replies");
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth),
    390,
  );
  await page.screenshot({ path: output + "/walkthrough-mobile.png" });
  await page.setViewportSize({ width: 1360, height: 890 });
  await page.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
  await page.screenshot({ path: output + "/walkthrough.png" });
  const play = page.locator("#player .play");
  await play.focus();
  await page.keyboard.press("Enter");
  const openReport = page.locator(".mt-grant button");
  await openReport.waitFor({ timeout: 18000 });
  assert.equal(await text("#balance"), "40");
  assert.equal(await text("#available"), "4 replies");
  assert.ok(await page.locator("#message").isEnabled());
  assert.equal(await openReport.count(), 1);
  const proof = JSON.parse(await text("#receipt"));
  await page.waitForTimeout(700);
  await page.screenshot({ path: output + "/walkthrough-earned.png" });
  const checkEarnedLayout = async () => {
    const fits = await page.evaluate(() => {
      const box = (selector) =>
        document.querySelector(selector).getBoundingClientRect();
      const chip = box("#credits");
      const grant = box(".mt-grant");
      return (
        chip.right <= box("#how").left &&
        chip.bottom <= box(".mt-chat-head").bottom &&
        box(document.body.classList.contains("writing") ? "#rewrite-price" : "#available").width > 0 &&
        grant.bottom <= box("#messages").bottom + 1 &&
        grant.right <= box("#messages").right &&
        box(".mt-grant button").right <= grant.right + 1
      );
    });
    assert.ok(fits, "The grant, uses and report must be visible together");
  };
  for (const [width, height] of [[320, 640], [390, 844], [1360, 890]]) {
    await page.setViewportSize({ width, height });
    await checkEarnedLayout();
  }
  // The grant belongs to the watch even after some credits have been spent.
  await page.locator("#message").fill("What did that cost?");
  await page.locator("#send").click();
  assert.equal(await text("#balance"), "30");
  assert.equal(await text("#available"), "3 replies");
  await openReport.focus();
  await page.keyboard.press("Enter");
  await checkSponsor("hold");
  assert.equal(await text(".sr-watch"), "8.0 s");
  assert.match(await text(".sr-readings"), /Simulated visibility/);
  assert.equal(await text(".sr-balance strong"), "30 credits");
  assert.match(await text("#sponsor-note"), /credit grant/);
  assert.doesNotMatch(await text("#sponsor-note"), /40 credits/);
  assert.ok(!(await sponsor.innerText()).includes("$"));
  await page.keyboard.press("Enter");
  await checkSponsor("closing");
  await page.keyboard.press("Escape");
  assert.ok(await openReport.evaluate((el) => el === document.activeElement));
  await openReport.click();
  await checkSponsor("closing");
  await next.click();
  await checkSponsor("ready");
  await next.click();
  await checkSponsor("paid");
  await next.click();
  await checkSponsor("sent");
  const invoiceReady = page.waitForEvent("download");
  await page.locator(".sr-invoice").click();
  const invoice = JSON.parse(
    await readFile(await (await invoiceReady).path(), "utf8"),
  );
  assert.equal(invoice.id, "demo-" + proof.receiptId.slice(-8));
  assert.equal(invoice.completed, 1);
  assert.equal(invoice.credits, 40);
  assert.equal(invoice.grossMicros, 1000000);
  assert.equal(invoice.publisherMicros, 800000);
  assert.equal(invoice.feeMicros, 200000);
  assert.ok(!JSON.stringify(invoice).includes(proof.sessionId));
  await next.click();
  assert.equal(await text("#balance"), "30");
  await openReport.click();
  await checkSponsor("sent");
  await page.keyboard.press("Escape");
  await page.locator("#developer").click();
  await page.locator("#replay").click();
  assert.match(await text("#replay-note"), /receipt_used/);
  assert.equal(await text("#balance"), "30");
  assert.equal(await openReport.count(), 1);
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 390, height: 844 });
  for (let reply = 0; reply < 3; reply++) {
    await page.locator("#message").fill("Reply");
    await page.locator("#message").press("Enter");
  }
  await page.locator("#restore").waitFor();
  assert.equal(await text("#balance"), "0");
  await page.locator("#restore").click();
  assert.equal(await adStatus(), "idle");
  assert.ok(await page.locator("#player .reward").isVisible());
  assert.equal(await openReport.count(), 1);
  assert.equal(JSON.parse(await text("#receipt")).receiptId, proof.receiptId);
  await page.locator("#developer").click();
  await page.locator("#reset").click();
  assert.equal(await text("#balance"), "0");
  assert.equal(await openReport.count(), 0);
  assert.equal(await adStatus(), "idle");
  // The writing example uses the same watch, wallet and report as the chat.
  await page.goto(server.url + "index.html?partner&task=rewrite");
  const action = page.locator("#rewrite");
  const picker = page.locator("#example");
  assert.equal(await text("#balance"), "0");
  await page.locator("#credits").click();
  assert.ok(await page.locator(".mt-statement").isHidden());
  assert.ok(await page.locator("#wallet-history").isHidden());
  await page.keyboard.press("Escape");
  assert.ok(await action.isDisabled());
  assert.equal(await text("#before"), rewrites[0].before);
  assert.equal(await text("#after"), "");
  assert.equal(await text("#player .reward"), "+40 credits · 4 rewrites");
  assert.equal(await picker.locator("option").count(), 4);
  assert.equal(await text("#before-count"), "20 words");
  assert.equal(await text("#rewrite-price"), "10 credits needed");
  await page.locator("#dismiss").click();
  assert.ok(await page.locator("#placement").isHidden());
  await page.locator("#restore").click();
  assert.equal(await adStatus(), "idle");
  await page.screenshot({ path: output + "/writing-phone.png" });
  const frame = await page.locator("#player").boundingBox();
  await play.press("Enter");
  await page.waitForFunction(() => document.querySelector("#player").elapsedMs > 700);
  assert.deepEqual(await page.locator("#player").boundingBox(), frame);
  assert.ok(await page.locator("#player").evaluate((card) => {
    const box = (selector) => card.shadowRoot.querySelector(selector).getBoundingClientRect();
    const stage = box(".stage");
    return box("[data-action=pause]").left > stage.left + stage.width * 0.6 &&
      box(".meter").top >= box(".sound").bottom;
  }), "The phone controls must clear the progress bar");
  await openReport.waitFor({ timeout: 18000 });
  assert.equal(await text("#balance"), "40");
  assert.ok(await action.isEnabled());
  assert.ok(await page.locator("#placement").isHidden());
  assert.ok(await page.locator(".mt-toolbar").isHidden());
  assert.ok(await page.locator("#available").isHidden());
  await checkEarnedLayout();
  assert.equal(await text("#rewrite-price"), "4 rewrites left · 10 credits each");
  await action.press("Enter");
  assert.equal(await text("#balance"), "30");
  assert.equal(await text("#after"), rewrites[0].after);
  assert.equal(await text("#after-count"), "8 words");
  assert.equal(await text("#rewrite-price"), "3 rewrites left · 10 credits each");
  assert.equal(await text(".mt-grant span"), "Still");
  assert.equal(await text("#snippet-cap"), "1");
  await page.screenshot({ path: output + "/writing-result-phone.png", animations: "disabled" });
  // Keep the system clipboard untouched. Exercise success and denial locally.
  await page.evaluate(() => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { async writeText(line) { this.line = line; } },
    });
  });
  await page.locator("#copy-edit").press("Enter");
  assert.equal(await page.evaluate(() => navigator.clipboard.line), rewrites[0].after);
  assert.equal(await text("#copy-edit span"), "Copied");
  await page.evaluate(() => {
    navigator.clipboard.writeText = async () => { throw new Error("Denied"); };
  });
  await page.locator("#copy-edit").click();
  assert.ok(await page.locator("#copy-help").isVisible());
  assert.equal(await page.evaluate(() => window.getSelection().toString()), rewrites[0].after);
  await page.evaluate(() => { delete navigator.clipboard; });
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth),
    390,
  );
  await picker.selectOption({ index: 1 });
  assert.equal(await text("#after"), "");
  assert.equal(await text("#copy-edit span"), "Copy");
  assert.ok(await page.locator("#copy-help").isHidden());
  assert.ok(await page.locator("#copy-edit").isHidden());
  await picker.selectOption({ index: 0 });
  assert.equal(await text("#after"), rewrites[0].after);
  assert.equal(await text("#balance"), "30");
  await openReport.click();
  await checkSponsor("hold");
  assert.equal(await text(".sr-observed"), "6.2 s");
  await page.locator(".sr-early").click();
  await checkSponsor("early");
  assert.equal(await text(".sr-observed"), "6.2 s");
  assert.match(await text("#sponsor-note"), /paid \$1\.00/);
  await next.click();
  await checkSponsor("review");
  assert.equal(await text(".sr-next"), "Simulate operator approval");
  assert.equal(await text(".sr-observed"), "8.0 s");
  await page.keyboard.press("Escape");
  await openReport.click();
  await checkSponsor("review");
  await next.click();
  await checkSponsor("paid");
  assert.equal(await text(".sr-next"), "Simulate payout · $0.80");
  assert.equal(await text(".sr-balance strong"), "30 credits");
  await page.keyboard.press("Escape");
  await page.locator("#developer").click();
  await page.locator("#replay").click();
  assert.match(await text("#replay-note"), /receipt_used/);
  assert.equal(await text("#balance"), "30");
  assert.ok(!(await text("#receipt")).includes(rewrites[0].before));
  await page.keyboard.press("Escape");
  // Neither revisiting a draft nor replaying a receipt creates a movement.
  await page.locator("#credits").press("Enter");
  assert.match(await text("#wallet-replies"), /3 rewrites available/);
  assert.equal(await text("#wallet-total"), "30");
  assert.equal(await text("#wallet-watches"), "1 × 40");
  assert.equal(await text("#wallet-uses"), "1 × 10");
  await historyToggle.click();
  assert.deepEqual(await creditRows(), [
    ["Sponsored · Still", "+40", "40"],
    ["Rewrite", "−10", "30"],
  ]);
  const statement = await text("#credits-dialog");
  assert.ok(!statement.includes(rewrites[0].before));
  assert.ok(!statement.includes(rewrites[0].after));
  await page.screenshot({ path: output + "/writing-credits.png" });
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 1360, height: 890 });
  for (let i = 1; i < rewrites.length; i++) {
    assert.equal(await text("#rewrite"), "Next example");
    await action.click();
    assert.equal(await text("#before"), rewrites[i].before);
    await action.click();
    assert.equal(await text("#after"), rewrites[i].after);
    assert.equal(await text("#balance"), String(30 - 10 * i));
    const remaining = rewrites.length - i - 1;
    assert.equal(await text("#rewrite-price"), remaining
      ? remaining + (remaining === 1 ? " rewrite" : " rewrites") + " left · 10 credits each"
      : "All four rewrites complete");
  }
  assert.equal(await text("#rewrite"), "Start over");
  assert.ok(await page.locator("#available").isHidden());
  await action.click();
  assert.equal(await text("#rewrite-price"), "10 credits needed");
  await page.locator("#credits").click();
  assert.equal(await text("#wallet-total"), "0");
  assert.deepEqual(await creditRows(), []);
  assert.ok(await historyToggle.isHidden());
  await page.keyboard.press("Escape");
  assert.ok(await action.isDisabled());
  assert.equal(await text("#before"), rewrites[0].before);
  assert.equal(await text("#after"), "");
  assert.equal(await openReport.count(), 0);
  assert.equal(await adStatus(), "idle");

  await page.goto(server.url + "publisher.html");
  await page.keyboard.press("Tab");
  assert.ok(await page.locator("#slot .play:focus").count());
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => document.querySelector("matinee-card").elapsedMs > 250);
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  assert.ok(await page.locator("summary:focus").count());
  await page.keyboard.press("Space");
  await page.waitForFunction(() => document.querySelector("matinee-card").status === "paused");
  assert.equal(await text("#dismiss"), "Dismiss & clear");
  await page.keyboard.press("Space");
  assert.equal(await adStatus(), "paused");
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Shift+Tab");
  assert.ok(await page.locator(".paused-play:focus").count());
  await page.keyboard.press("Enter");
  await page
    .getByText("Sage Mini · 40 credits earned")
    .waitFor({ timeout: 18000 });
  assert.equal(await page.evaluate(() => document.activeElement.id), "balance");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  assert.equal(await page.evaluate(() => document.activeElement.id), "dismiss");
  await page.keyboard.press("Enter");
  assert.equal(await page.evaluate(() => document.activeElement.id), "balance");
  assert.equal(await page.locator("matinee-card").count(), 0);
  assert.match(await text("#balance"), /40 credits/);
  assert.deepEqual(errors, []);
  assert.ok(network.length >= 1);
  assert.ok(network.every((url) => url.startsWith(server.url)));

  await reviewPlacements(browser, server.url);
  const summary = {
    checks: [
      "placement review at 1360, 390 and 320 pixels with visible dismissal cost, keyboard recovery, stopped poster and reconciled balance",
      "inline sponsored film sits in the conversation",
      "one format picker with four creatives and a progress warning",
      "all twelve format changes keep the player mounted and the controls in place at three widths",
      "idle controls clear the picture, pointer movement restores them, one tap pauses and keyboard focus stays visible",
      "logo, image and text pause in place, resume from the keyboard and respect reduced motion",
      "double size balance and price with the full offer in view at 320, 390 and 1360 pixels",
      "keyboard access to integration code, host comparisons and publisher transcript",
      "visible replay result and unchanged model balance in every placement review",
      "model scoped credit chip",
      "credit activity reconciles the wallet without showing messages",
      "balance history contains only model grants and spends, and clears on reset",
      "exhausted session can restart from the composer",
      "no side rail",
      "real video player with poster and playback",
      "usable object leads the page",
      "skip link and focus outline",
      "visible controls meet the 32 pixel review floor",
      "initial balance and locked composer",
      "dismissal clears partial time, preserves receipts and restores without autoplay",
      "first offer at the free limit follows the reply and resets to hidden",
      "four replies leave a fresh offer reachable without replacing the receipt",
      "scripted reply spends ten credits",
      "keyboard playback, sound, disable and dialog pause",
      "missing film and denied playback give no credit",
      "simulated visibility and buffering events suspend the clock",
      "film, image and text share the session cap",
      "reduced motion, compact screens and aligned composer",
      "countdown follows playback and stops on pause",
      "pause and resume pause the film",
      "completion credits 40 once",
      "developer detail behind Developer",
      "receipt replay is refused",
      "reset restores the session",
      "explanation behind How it works",
      "leaving the viewport pauses the film",
      "390 pixel layout has no horizontal overflow",
      "host previews for Claude, ChatGPT and Gemini",
      "Before and After film comparison",
      "host previews at 390 pixels",
      "campaign creation, pause, verified receipt and goal enforcement",
      "publisher SDK teardown, campaign export and mobile import",
      "pilot delivery, cohort contribution and mobile goal projection",
      "test invoice issuance and empty mobile billing state",
      "cinema and chat share the corrected report, link expiry, payment and payout simulation",
      "frame inspection preserves the grant and an early payment goes through review exactly once",
      "one partner film funds four replies and one invoice with a stable receipt",
      "one watch covers four scripted rewrites, revisits, a payment hold, replay and reset",
      "minimal publisher grants once and releases the placement",
    ],
    requests: network,
    errors,
  };
  await writeFile(
    `${output}/summary.json`,
    `${JSON.stringify(summary, null, 2)}\n`,
  );
  process.stdout.write(`Browser checks passed. Screenshots: ${output}/\n`);
} finally {
  await browser.close();
  await server.close();
}
