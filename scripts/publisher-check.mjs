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
import Stripe from "stripe";
import { stripeSandbox } from "../server/stripe.mjs";
import { film, pilotCampaign as original } from "../examples/campaign.mjs";
import { openCampaignStore } from "../server/campaigns.mjs";
import { createMarketServer } from "../server/index.mjs";
import { createServer } from "node:net";
import { createPilotFixture } from "../server/provider.mjs";
import { startServer } from "./serve.mjs";

const { version } = JSON.parse(await readFile("package.json", "utf8"));
const root = await mkdtemp(join(tmpdir(), "matinee-publisher-"));
const provider = createPilotFixture();
const pilotCampaign = {
  ...original,
  pilot: { ...original.pilot, priceMicros: 1000000 },
};
const stripe = new Stripe(randomUUID());
const webhookSecret = randomUUID(),
  connectSecret = randomUUID();
const payments = stripeSandbox({
  stripe,
  origin: "https://example.org",
  webhookSecret,
  connectSecret,
});
// No network transport is used. Real Stripe signatures protect the raw HTTP fixtures.
let checkout, refund;
const account = "acct_sage";
stripe.v2.core.accounts.create = async () => ({ id: account, livemode: false });
stripe.v2.core.accountLinks.create = async () => ({
  url: "https://connect.stripe.com/test",
});
stripe.v2.core.accounts.retrieve = async () => ({
  livemode: false,
  configuration: {
    recipient: {
      capabilities: {
        stripe_balance: { stripe_transfers: { status: "active" } },
      },
    },
  },
});
stripe.checkout.sessions.create = async (data) => {
  checkout = {
    id: "cs_" + data.client_reference_id,
    url: "https://checkout.stripe.com/test",
    livemode: false,
    mode: data.mode,
    metadata: data.metadata,
    client_reference_id: data.client_reference_id,
    amount_total: data.line_items[0].price_data.unit_amount,
    currency: "usd",
    status: "open",
    payment_intent: null,
    payment_status: "unpaid",
  };
  return checkout;
};
stripe.checkout.sessions.retrieve = async (id) => {
  assert.equal(id, checkout.id);
  return checkout;
};
stripe.checkout.sessions.expire = async (id) => {
  assert.equal(id, checkout.id);
  return { ...checkout, status: "expired", url: null };
};
stripe.refunds.create = async (data) => {
  refund = {
    ...data,
    id: "re_test",
    livemode: false,
    currency: "usd",
    status: "succeeded",
  };
  return refund;
};
const store = openCampaignStore({
  path: ":memory:",
  secret: randomUUID(),
  independent: true,
  payments,
  verifyAudit: provider.verifyAudit,
  verifyCompletion: provider.verifyCompletion,
});
let server;
let browser, portal;
try {
  await mkdir("output/browser", { recursive: true });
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
  let providerEvent;
  await page.exposeFunction("releaseWatch", (reservationId) =>
    market.request(publisher.token, "release", { hostSession, reservationId }),
  );
  await page.exposeFunction("submitWatch", async (claim, reservationId) => {
    // Sample the native media element separately from the component claim.
    const observed = await page.evaluate(() => window.finishObservation());
    assert.ok(
      observed.playedMs >= film.durationMs &&
        observed.visibleMs >= film.durationMs,
      JSON.stringify(observed),
    );
    const context = {
      publisherId: publisher.id,
      hostSession,
      reservationId,
      measurement: observed,
    };
    submitted = {
      ...context,
      claim,
      proof: provider.signCompletion(claim, context),
    };
    providerEvent = { eventId: submitted.proof.eventId, ...observed };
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
  // The test observer has no access to credits, the SDK clock or the signing key.
  await page.evaluate(async () => {
    const card = document.querySelector("matinee-card");
    const video = card.shadowRoot.querySelector("video");
    let inFrame = false,
      hiddenFrom = 0,
      outside = 0;
    function update(visible) {
      if (inFrame === visible) return;
      if (visible) outside += Math.max(0, video.currentTime - hiddenFrom);
      else hiddenFrom = video.currentTime;
      inFrame = visible;
    }
    let ratio = 0;
    const visibility = () => update(!document.hidden && ratio >= 0.5);
    await new Promise((resolve) => {
      const observer = new IntersectionObserver(
        ([entry]) => {
          ratio = entry.intersectionRatio;
          visibility();
          if (inFrame) resolve();
        },
        { threshold: [0.5] },
      );
      observer.observe(card);
      document.addEventListener("visibilitychange", visibility);
      window.finishObservation = () => {
        visibility();
        const ranges = video.played;
        let seconds = 0;
        for (let i = 0; i < ranges.length; i++)
          seconds += ranges.end(i) - ranges.start(i);
        const lost = outside + (inFrame ? 0 : video.currentTime - hiddenFrom);
        observer.disconnect();
        document.removeEventListener("visibilitychange", visibility);
        return {
          playedMs: Math.round(seconds * 1000),
          visibleMs: Math.round(Math.max(0, seconds - lost) * 1000),
        };
      };
    });
  });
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
  assert.equal(invoice.grossMicros, 1000000);
  assert.equal(invoice.completed, 1);
  assert.equal(store.report(pilotCampaign.id).credits, pilotCampaign.reward);
  assert.equal(store.statement(pilotCampaign.id).publisherMicros, 800000);
  assert.equal(
    store.reconcile(pilotCampaign.id, [submitted.proof.eventId]).matched,
    1,
  );
  const audit = provider.signAudit({
    invoiceId: invoice.id,
    campaignId,
    issuedAt: invoice.issuedAt + 1,
    events: [providerEvent],
  });

  const probe = createServer();
  await new Promise((r) => probe.listen(0, "127.0.0.1", r));
  const port = probe.address().port;
  await new Promise((r) => probe.close(r));
  const origin = "http://127.0.0.1:" + port;
  portal = createMarketServer(market, { origin });
  await new Promise((r) => portal.listen(port, "127.0.0.1", r));
  const partner = await browser.newPage({
    viewport: { width: 1280, height: 820 },
  });
  const login = async (token, partnerPage = partner) => {
    const response = await partnerPage.request.post(origin + "/v1/portal", {
      headers: { authorization: "Bearer " + token },
    });
    const { code } = await response.json();
    await partnerPage.goto(origin + "/partner");
    await partnerPage.getByLabel("Access code").fill(code);
    await partnerPage.getByText("Sign in", { exact: true }).click();
    await partnerPage.getByText("Sign out", { exact: true }).waitFor();
    assert.ok(!(await partnerPage.content()).includes(token));
  };
  partner.setDefaultTimeout(7000);
  const send = async (type, object, connected = false) => {
    const payload = JSON.stringify({
      id: randomUUID(),
      type,
      created: Math.floor(Date.now() / 1000),
      livemode: false,
      account: connected ? account : undefined,
      data: { object },
    });
    const signature = stripe.webhooks.generateTestHeaderString({
      payload,
      secret: connected ? connectSecret : webhookSecret,
    });
    const response = await partner.request.post(
      origin + (connected ? "/v1/connect" : "/v1/stripe"),
      {
        headers: {
          "stripe-signature": signature,
          "content-type": "application/json",
        },
        data: payload,
      },
    );
    assert.deepEqual(await response.json(), { ok: true });
  };
  await market.request(publisher.token, "onboard", {
    country: "US",
    email: "sage@example.org",
  });
  const discrepancy = provider.signAudit({
    ...audit,
    issuedAt: invoice.issuedAt,
    events: [{ ...providerEvent, visibleMs: 6200 }],
  });
  assert.ok(
    (
      await partner.request.post(origin + "/v1/audit", { data: discrepancy })
    ).ok(),
  );
  await login(advertiser.token);
  await partner.getByText(/Review required/).waitFor();
  assert.equal(await partner.getByText("Open Checkout").count(), 0);
  assert.equal(
    (await market.request(advertiser.token, "checkout", { campaignId })).code,
    "measurement_mismatch",
  );
  await partner.screenshot({ path: "output/browser/partner-hold.png" });
  const inspectMeasurements = () =>
    partner.getByRole("link", { name: "Inspect measurements" }).click();
  const backToCampaigns = () =>
    partner.getByRole("link", { name: "Back to campaigns" }).click();
  await inspectMeasurements();
  const difference = partner.locator("tr.difference");
  await difference.getByText("6.2 s", { exact: true }).waitFor();
  await partner.getByText(/Visibility .* shorter in report/).waitFor();
  const recorded = await difference.locator("td").first().innerText();
  assert.equal(
    Math.round(parseFloat(recorded) * 1000),
    providerEvent.visibleMs,
  );
  assert.ok(!(await partner.content()).includes(advertiser.token));
  assert.ok(!(await partner.content()).includes(discrepancy.signature));
  const reportURL = partner.url();
  assert.equal(
    (await partner.request.get(reportURL + "&issued=0")).status(),
    404,
  );
  await partner.screenshot({ path: "output/browser/measurements.png" });
  await backToCampaigns();
  assert.ok(
    (await partner.request.post(origin + "/v1/audit", { data: audit })).ok(),
  );
  await partner.reload();
  await partner.getByText("Open Checkout").waitFor();
  const first = await market.request(advertiser.token, "checkout", {
    campaignId,
  });
  const revise = async (n, events) => {
    const report = provider.signAudit({
      ...audit,
      issuedAt: invoice.issuedAt + n,
      events,
    });
    const result = await partner.request.post(origin + "/v1/audit", {
      data: report,
    });
    assert.ok(result.ok());
    await partner.reload();
    assert.equal(await partner.getByText("Open Checkout").count(), 0);
  };
  await revise(2, [{ ...providerEvent, eventId: randomUUID() }]);
  await partner.getByText(/Closing the previous/).waitFor();
  await partner.screenshot({
    path: "output/browser/partner-retiring.png",
    fullPage: true,
  });
  await inspectMeasurements();
  await partner.getByText("Missing from report", { exact: true }).waitFor();
  await partner.getByText("Extra in report", { exact: true }).waitFor();
  assert.equal(await partner.getByText("Absent", { exact: true }).count(), 4);
  await backToCampaigns();
  await revise(3, audit.events);
  assert.ok((await market.retireCheckouts()).ok);
  await partner.reload();
  await partner.getByText("Open Checkout").waitFor();
  const batch = await market.request(advertiser.token, "checkout", {
    campaignId,
  });
  assert.notEqual(batch.id, first.id);
  assert.equal(batch.amount, 100);
  await revise(4, discrepancy.events);
  checkout = { ...checkout, status: "complete", payment_intent: "pi_test" };
  await send("checkout.session.completed", checkout);
  await partner.reload();
  await partner.getByText(/already processing/).waitFor();
  await send("checkout.session.async_payment_succeeded", {
    ...checkout,
    payment_status: "paid",
  });
  await revise(5, audit.events);
  await partner.getByText(/Operator review required/).waitFor();
  const finding = market
    .reviewQueue()
    .find((row) => row.kind === "measurement");
  assert.equal(
    market.reviewMeasurement(
      batch.id,
      finding.revision,
      "Local test report matched",
    ).outcome,
    "evidence_confirmed",
  );
  await partner.reload();
  await partner.getByText(/Review closed · Evidence confirmed/).waitFor();
  await inspectMeasurements();
  await partner.getByText("All times match").waitFor();
  await partner.setViewportSize({ width: 390, height: 844 });
  await partner.getByRole("link", { name: "Previous report" }).click();
  await partner.getByText("Earlier report · 5 of 6").waitFor();
  await difference.getByText("6.2 s", { exact: true }).waitFor();
  assert.equal(
    await partner.evaluate(() => document.documentElement.scrollWidth),
    390,
  );
  await partner.screenshot({ path: "output/browser/measurements-mobile.png" });
  await partner.getByRole("link", { name: "Next report" }).click();
  await partner.getByText("Latest report · 6 of 6").waitFor();
  await partner.setViewportSize({ width: 1280, height: 820 });
  await backToCampaigns();
  await send(
    "payout.paid",
    { id: "po_sage", status: "paid", amount: 80, currency: "usd" },
    true,
  );
  await partner.reload();
  await partner.getByText(/1 matched/).waitFor();
  await partner.getByText("Pause delivery").click();
  await partner.getByText("Activate delivery").waitFor();
  await partner.getByText("Request full refund · $1.00").click();
  await partner
    .getByText("Refund request · requested", { exact: true })
    .waitFor();
  assert.equal((await market.reviewRefund(batch.id, true)).refund, "submitted");
  await send("refund.updated", refund);
  const settlement = market.reconcileFinance([
    {
      kind: "payment",
      id: checkout.payment_intent,
      amount: 100,
      currency: "usd",
      status: "paid",
      destination: account,
      publisherAmount: 80,
    },
    {
      kind: "refund",
      id: refund.id,
      amount: 100,
      currency: "usd",
      status: "succeeded",
      paymentIntent: checkout.payment_intent,
    },
    {
      kind: "payout",
      id: "po_sage",
      amount: 80,
      currency: "usd",
      status: "paid",
      destination: account,
    },
  ]);
  assert.ok(settlement.ok, JSON.stringify(settlement));
  await partner.reload();
  await partner
    .getByText("Refund · $1.00 · succeeded", { exact: true })
    .waitFor();
  await partner.screenshot({
    path: "output/browser/partner.png",
    fullPage: true,
  });
  await partner.getByText("Sign out").click();
  const other = market.provision({
    id: "another",
    role: "advertiser",
    name: "Another advertiser",
  });
  await login(other.token);
  const denied = await partner.request.get(reportURL);
  assert.equal(denied.status(), 404);
  assert.ok(!(await denied.text()).includes(providerEvent.eventId));
  await partner.getByText("Sign out").click();
  await partner.setViewportSize({ width: 390, height: 844 });
  await login(publisher.token);
  assert.equal((await partner.request.get(reportURL)).status(), 404);
  await partner.getByText("Bank payouts").waitFor();
  await partner.getByText("$0.80 · paid", { exact: true }).waitFor();
  assert.equal(
    await partner.evaluate(() => document.documentElement.scrollWidth),
    390,
  );
  await partner.screenshot({ path: "output/browser/partner-mobile.png" });
  if (process.argv.includes("--preview")) {
    // Only the isolated in memory rehearsal can open these two fictional roles.
    const smoke = process.argv.includes("--smoke");
    const preview = await chromium.launch({
      headless: smoke,
      ...(process.env.CHROME_PATH
        ? { executablePath: process.env.CHROME_PATH }
        : { channel: "chrome" }),
    });
    try {
      const pages = [];
      for (const actor of [publisher, advertiser]) {
        const view = await preview.newPage({ viewport: null });
        pages.push(view);
        await login(actor.token, view);
      }
      console.log(
        "Opened Sage and Still in separate Chrome windows. Close both windows to finish.",
      );
      if (!smoke)
        await Promise.all(
          pages.map((p) =>
            p.isClosed() ? undefined : p.waitForEvent("close", { timeout: 0 }),
          ),
        );
    } finally {
      await preview.close();
    }
  }
  console.log(
    "Publisher SDK passed authenticated reservation, Chrome playback, synthetic proof, invoicing, provider reconciliation, portal access, signed refunds and payouts.",
  );
} finally {
  await browser?.close();
  portal?.close();
  await server?.close();
  store.close();
  await rm(root, { recursive: true, force: true });
}
