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
  independent: true,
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
  const { market } = store;
  const invitation = market.invite({
    id: pilotCampaign.publisherId,
    role: "publisher",
  });
  const publisher = await market.request(invitation.token, "join", {
    name: "Sage",
  });
  const advertiser = market.provision({
    id: "still",
    role: "advertiser",
    name: "Still",
  });
  const campaignId = pilotCampaign.id;
  market.approve({
    advertiserId: advertiser.id,
    campaign: pilotCampaign,
    creative: film,
    starts: Date.now(),
    ends: Date.now() + 600000,
  });
  await market.request(advertiser.token, "delivery", {
    campaignId,
    active: true,
  });
  const hostSession = randomUUID();
  const reservation = await market.request(publisher.token, "reserve", {
    model: pilotCampaign.model,
    hostSession,
    requestId: randomUUID(),
  });
  assert.equal(reservation.ok, true);
  let submitted;
  await page.exposeFunction("releaseWatch", (reservationId) =>
    market.request(publisher.token, "release", { hostSession, reservationId }),
  );
  await page.exposeFunction("submitWatch", async (claim, reservationId) => {
    const context = {
      publisherId: publisher.id,
      hostSession,
      reservationId,
      measurement: { visibleMs: film.durationMs, playedMs: film.durationMs },
    };
    submitted = {
      ...context,
      claim,
      proof: provider.signCompletion(claim, context),
    };
    const measured = await market.measure(submitted);
    if (!measured.ok) return measured;
    return market.request(publisher.token, "recover", {
      hostSession,
      reservationId,
    });
  });
  await page.goto(server.url);
  await page.evaluate(
    async ({ reservation, creative }) => {
      const { mountReserved } = await import("./publisher.mjs");
      const output = document.querySelector("output");
      const player = mountReserved(document.querySelector("main"), {
        reservation,
        creative,
        publisherId: "sage",
        model: "Sage Mini",
        release: window.releaseWatch,
        submit: (claim, { reservationId }) =>
          window.submitWatch(claim, reservationId),
        onError: (error) => {
          output.value = error.message;
        },
        onResult: (grant) => {
          output.value = grant.receipt.receiptId;
          player.destroy();
        },
      });
    },
    { reservation, creative: film },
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
  assert.equal(
    (await market.request(publisher.token, "complete", submitted)).code,
    "measurement_required",
  );
  assert.deepEqual(await market.measure(submitted), { ok: true });
  const { invoice } = await market.request(advertiser.token, "invoice", {
    campaignId,
    requestId: randomUUID(),
  });
  assert.equal(invoice.grossMicros, 20000);
  assert.equal(invoice.completed, 1);
  assert.equal(store.report(pilotCampaign.id).credits, pilotCampaign.reward);
  assert.equal(store.statement(pilotCampaign.id).publisherMicros, 16000);
  assert.equal(
    store.reconcile(pilotCampaign.id, [submitted.proof.eventId]).matched,
    1,
  );
  console.log(
    "Publisher SDK passed authenticated reservation, Chrome playback, synthetic proof, redemption and invoicing.",
  );
} finally {
  await browser?.close();
  await server?.close();
  store.close();
  await rm(root, { recursive: true, force: true });
}
