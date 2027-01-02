// Drive the same keyboard journey across the two study links and the writer.
// Use real Chrome playback. Only the scripted demo is captured.
import assert from "node:assert/strict";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright-core";
import { startDemo } from "./serve.mjs";

const output = "output/placements";
const sizes = [
  [1360, 890],
  [390, 844],
  [320, 640],
];
const routes = {
  arrival: "",
  limit: "?placement=limit",
  writing: "?partner&task=rewrite",
};

async function journey(browser, url, route, [width, height]) {
  const page = await browser.newPage({
    viewport: { width, height },
    reducedMotion: "reduce",
  });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (request) => {
    if (/^https?:/.test(request.url()) && !request.url().startsWith(url))
      errors.push(request.url());
  });
  const writing = route === "writing";
  const card = page.locator("#player");
  const press = (key) => page.keyboard.press(key);
  const focused = async (selector) =>
    assert.equal(
      await page.locator(selector + ":focus").count(),
      1,
      selector + " must have focus",
    );
  const balance = async (expected) =>
    assert.equal(await page.locator("#balance").innerText(), String(expected));
  let state = "load";
  const capture = async (name, ...controls) => {
    state = name;
    // Allow scrollChat and the intersection observers to settle before measuring.
    await page.evaluate(
      () =>
        new Promise((done) =>
          requestAnimationFrame(() => requestAnimationFrame(() => done())),
        ),
    );
    await page.screenshot({ path: `${output}/${route}-${name}-${width}.png` });
    const clipped = await page.evaluate(
      (selectors) => {
        const area = document.querySelector("#messages");
        const chat = area.getBoundingClientRect();
        const bounds = {
          top: 0,
          bottom: innerHeight,
          left: 0,
          right: innerWidth,
        };
        const failures = [];
        if (
          document.documentElement.scrollWidth > innerWidth ||
          area.scrollWidth > area.clientWidth
        )
          failures.push("horizontal overflow");
        for (const selector of selectors) {
          const node = document.querySelector(selector);
          const box = node.getBoundingClientRect();
          const edge = area.contains(node) ? chat : bounds;
          if (
            !node.checkVisibility() ||
            !box.width ||
            !box.height ||
            box.top < edge.top - 1 ||
            box.bottom > edge.bottom + 1 ||
            box.left < edge.left - 1 ||
            box.right > edge.right + 1
          )
            failures.push(selector);
        }
        return failures;
      },
      ["#credits", "#composer", ...controls],
    );
    assert.deepEqual(
      clipped,
      [],
      "Keep decision controls in view: " + clipped.join(", "),
    );
  };

  try {
    await page.goto(url + routes[route]);
    await page.waitForFunction(
      () => document.querySelector("#player")?.status === "idle",
    );
    await balance(writing ? 0 : 10);
    assert.equal(await card.isVisible(), route !== "limit");
    await capture(
      "first",
      ...(route === "limit" ? ["#price"] : ["#player", "#dismiss"]),
    );

    if (!writing) {
      if (route === "arrival") {
        await page.locator("#dismiss").press("Enter");
        await focused("#restore");
        await press("Tab");
        await focused("#message");
      } else {
        await page.locator("#message").focus();
      }
      await page.keyboard.type("What does a reply cost?");
      await press("Enter");
      await balance(0);
      assert.equal(await card.isVisible(), route === "limit");
      if (route === "arrival") await focused("#restore");
      await capture(
        "reply",
        ...(route === "arrival" ? ["#restore"] : ["#player", "#dismiss"]),
      );
      if (route === "arrival") await press("Enter");
      await focused("#placement");
    } else {
      await page.locator("#example").focus();
    }
    await press("Tab");
    await focused("#player .play");
    await press("Enter");
    await page.waitForFunction(
      () => document.querySelector("#player").elapsedMs >= 1250,
    );
    await focused("#player [data-action=pause]");
    await press("Space");
    await focused("#player .paused-play");
    const held = await card.evaluate((player) => player.elapsedMs);
    assert.equal(await card.getAttribute("data-status"), "paused");
    assert.match(
      await page.locator("#player .meter").getAttribute("aria-valuetext"),
      /seconds? remaining/,
    );
    await capture("paused", "#player", "#dismiss", "#discard");
    assert.equal(await card.evaluate((player) => player.elapsedMs), held);
    // The film comes first, then its secondary controls in reading order.
    await press("Tab");
    await focused("#player .sound");
    if (!writing) {
      await press("Tab");
      await focused("#format");
    }
    await press("Tab");
    await focused("#transcript");
    await press("Tab");
    await focused("#why");
    await press("Tab");
    await focused("#dismiss");
    await press("Shift+Tab");
    await focused("#why");
    await press("Tab");
    await focused("#dismiss");
    await press("Enter");
    await focused("#restore");
    assert.ok(await card.isHidden());
    assert.equal(
      await page.locator("#placement-state").innerText(),
      "Watch progress cleared",
    );
    await capture("cleared", "#restore", "#placement-state");
    await press("Enter");
    await focused("#placement");
    await capture("restored", "#player", "#dismiss");
    await balance(0);
    assert.deepEqual(
      await card.evaluate((player) => {
        const video = player.shadowRoot.querySelector("video");
        return [
          player.status,
          player.elapsedMs,
          player.claim,
          video.currentTime,
          video.paused,
          video.muted,
        ];
      }),
      ["idle", 0, null, 0, true, true],
    );
    await press("Tab");
    await focused("#player .play");
    await press("Enter");
    await page.waitForFunction(
      () => document.querySelector("#balance").textContent === "40",
      null,
      { timeout: 18000 },
    );
    await capture(
      "earned",
      "#thread .mt-system",
      writing ? "#rewrite" : "#price",
    );
    if (writing) {
      assert.ok(await card.isHidden());
      assert.ok(await page.locator(".mt-toolbar").isHidden());
      await focused("#rewrite");
      await press("Enter");
      assert.equal(await page.locator("#after-count").innerText(), "8 words");
    } else {
      await focused("#message");
      await page.keyboard.type("One more reply");
      await press("Enter");
    }
    await balance(30);
    await capture("spent", ...(writing ? ["#after", "#rewrite"] : ["#price"]));
    await page.locator("#credits").press("Enter");
    await page.locator("#wallet-history summary").press("Enter");
    assert.deepEqual(
      await page.locator("#wallet-entries td:last-child").allTextContents(),
      writing ? ["40", "30"] : ["0", "40", "30"],
    );
    await capture("history", "#wallet-total", "#wallet-entries");
    await press("Escape");
    await focused("#credits");
    await press("Tab");
    await focused("#how");
    await press("Tab");
    await focused("#developer");
    await press("Enter");
    await focused("#developer-dialog [data-close]");
    await press("Tab");
    await focused("#replay");
    await press("Enter");
    assert.match(
      await page.locator('#replay-note[role="status"]').innerText(),
      /receipt_used.*Balance unchanged/,
    );
    await balance(30);
    assert.equal(
      await page.locator("#developer-balance").innerText(),
      "Sage Mini · 30 credits",
    );
    await capture("replay", "#replay", "#replay-note", "#developer-balance");
    await press("Escape");
    await focused("#developer");
    assert.deepEqual(errors, []);
  } catch (error) {
    throw new Error(
      `${route} at ${width} × ${height} after ${state}: ${error.message}`,
      { cause: error },
    );
  } finally {
    await page.close();
  }
}

// Exercise the offline viewer itself, including every image link, without
// exposing the review or its screenshots through the demo server.
async function checkViewer(browser, index) {
  const page = await browser.newPage();
  try {
    await page.goto(pathToFileURL(index).href);
    const viewed = await page.evaluate(async () => {
      const images = new Set();
      for (const route of document.querySelectorAll("[name=route]")) {
        route.click();
        for (const state of document.querySelectorAll("[name=state]:enabled")) {
          state.click();
          for (const size of document.querySelectorAll("[name=size]")) {
            size.click();
            for (const image of document.images) {
              await image.decode();
              const width = image.closest(".small") ? size.value : "1360";
              const name = [route.value, state.value, width].join("-") + ".png";
              if (
                image.getAttribute("src") !== name ||
                image.parentElement.href !== image.src ||
                image.naturalWidth !== Number(width)
              )
                throw new Error("Incorrect frame for " + name);
              images.add(name);
            }
          }
        }
      }
      return images.size;
    });
    assert.equal(viewed, (9 + 9 + 8) * sizes.length);
    await page.setViewportSize({ width: 320, height: 640 });
    await page.locator("[name=route]:checked").press("ArrowLeft");
    assert.equal(
      await page.locator("[name=route]:checked").inputValue(),
      "limit",
    );
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
  } finally {
    await page.close();
  }
}

export async function reviewPlacements(browser, url) {
  await mkdir(output, { recursive: true });
  const index = output + "/index.html";
  await rm(index, { force: true });
  for (const route of Object.keys(routes)) {
    await Promise.all(sizes.map((size) => journey(browser, url, route, size)));
  }
  const template = await readFile(
    new URL("./placements.html", import.meta.url),
    "utf8",
  );
  await writeFile(
    index,
    template.replace(
      "{{captured}}",
      new Date().toISOString().slice(0, 16).replace("T", " "),
    ),
  );
  try {
    await checkViewer(browser, index);
  } catch (error) {
    await rm(index, { force: true });
    throw error;
  }
  console.log("Placement review passed. Open " + resolve(index));
}

if (process.argv[1] && import.meta.filename === resolve(process.argv[1])) {
  const browser = await chromium.launch(
    process.env.CHROME_PATH
      ? { executablePath: process.env.CHROME_PATH }
      : { channel: "chrome" },
  );
  try {
    const server = await startDemo();
    try {
      await reviewPlacements(browser, server.url);
    } finally {
      await server.close();
    }
  } finally {
    await browser.close();
  }
}
