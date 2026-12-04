// Node owns the synthetic provider, verifier and database. Chrome gets only
// the compiled SDK, local creative and a host callback wired by Playwright.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import {
  copyFile,
  mkdir,
  mkdtemp,
  readFile,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
import { film, pilotCampaign } from "../examples/campaign.mjs";
import { openCampaignStore } from "../server/campaigns.mjs";
import { createPilotFixture } from "../server/provider.mjs";
import { startServer } from "./serve.mjs";

const { version } = JSON.parse(await readFile("package.json", "utf8"));
const root = await mkdtemp(join(tmpdir(), "matinee-publisher-"));
const provider = createPilotFixture();
const store = openCampaignStore({
  path: ":memory:",
  secret: randomUUID(),
  verifyCompletion: provider.verifyCompletion,
});
let server;
let browser;
try {
  await mkdir(join(root, "assets"));
  await writeFile(
    join(root, "index.html"),
    "<!doctype html><main></main><output></output>",
  );
  await copyFile(
    `output/sdk/matinee-publisher-${version}.mjs`,
    join(root, "publisher.mjs"),
  );
  for (const path of [film.src, film.poster])
    await copyFile(path, join(root, path));
  server = await startServer({ root });
  browser = await chromium.launch({
    ...(process.env.CHROME_PATH
      ? { executablePath: process.env.CHROME_PATH }
      : { channel: "chrome" }),
  });
  const page = await browser.newPage({ viewport: { width: 820, height: 640 } });
  store.register(pilotCampaign, film);
  store.setActive(pilotCampaign.id, true);
  const hostSession = randomUUID();
  let submitted;
  await page.exposeFunction("submitWatch", async (claim) => {
    submitted = {
      publisherId: pilotCampaign.publisherId,
      hostSession,
      claim,
      proof: provider.signCompletion(claim, {
        publisherId: pilotCampaign.publisherId,
        hostSession,
      }),
    };
    return store.complete(submitted);
  });
  await page.goto(server.url);
  await page.evaluate(
    async ({ campaign, creative }) => {
      const { mountPublisher } = await import("./publisher.mjs");
      const output = document.querySelector("output");
      const player = mountPublisher(document.querySelector("main"), {
        campaign,
        creative,
        publisherId: campaign.publisherId,
        model: campaign.model,
        submit: (claim) => window.submitWatch(claim),
        onError: (error) => {
          output.value = error.message;
        },
        onResult: (grant) => {
          output.value = grant.receipt.receiptId;
          player.destroy();
        },
      });
    },
    { campaign: pilotCampaign, creative: film },
  );
  await page.locator("matinee-card .play").click();
  await page.waitForFunction(
    () => document.querySelector("output").value,
    null,
    { timeout: 15000 },
  );
  const grant = store.findGrant(
    submitted.publisherId,
    hostSession,
    submitted.claim.nonce,
  );
  assert.equal(
    await page.locator("output").textContent(),
    grant.receipt.receiptId,
  );
  assert.equal(await page.locator("matinee-card").count(), 0);
  assert.equal((await store.complete(submitted)).code, "receipt_used");
  assert.equal(store.report(pilotCampaign.id).credits, pilotCampaign.reward);
  assert.equal(store.statement(pilotCampaign.id).publisherMicros, 16000);
  assert.equal(
    store.reconcile(pilotCampaign.id, [submitted.proof.eventId]).matched,
    1,
  );
  console.log(
    "Standalone publisher SDK passed Chrome playback, synthetic proof and SQLite redemption.",
  );
} finally {
  await browser?.close();
  await server?.close();
  store.close();
  await rm(root, { recursive: true, force: true });
}
