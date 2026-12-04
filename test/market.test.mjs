import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openCampaignStore } from "@automatron/matinee/server/campaigns";
import { createMarketServer } from "@automatron/matinee/server/http";
import { createPilotFixture } from "../server/provider.mjs";
import { film, pilotCampaign } from "../examples/campaign.mjs";

async function setup(
  t,
  { goal = 3, gate, startsIn = 0, endsIn = 600000 } = {},
) {
  const folder = mkdtempSync(join(tmpdir(), "matinee-market-"));
  const path = join(folder, "db.sqlite");
  const provider = createPilotFixture();
  const secret = randomUUID();
  let time = Date.now();
  const stores = [];
  function open() {
    const store = openCampaignStore({
      path,
      secret,
      now: () => time,
      async verifyCompletion(...args) {
        if (gate) await gate.promise;
        return provider.verifyCompletion(...args);
      },
    });
    stores.push(store);
    return store;
  }
  t.after(() => {
    for (const store of stores) store.close();
    rmSync(folder, { recursive: true, force: true });
  });
  const store = open();
  const { market } = store;
  const campaign = { ...pilotCampaign, goal };
  const campaignId = campaign.id;
  const publisher = market.provision({
    id: "sage",
    role: "publisher",
    name: "Sage",
  });
  const advertiser = market.provision({
    id: "still",
    role: "advertiser",
    name: "Still",
  });
  const terms = {
    advertiserId: "still",
    campaign,
    creative: film,
    starts: time + startsIn,
    ends: time + endsIn,
  };
  market.approve(terms);
  const publish = (action, body) =>
    market.request(publisher.token, action, body);
  const manage = (action, body = {}) =>
    market.request(advertiser.token, action, { campaignId, ...body });
  await manage("delivery", { active: true });
  const input = {
    hostSession: randomUUID(),
    model: campaign.model,
    requestId: randomUUID(),
  };
  function watch(reservation, hostSession = input.hostSession) {
    time += film.durationMs;
    const claim = {
      version: 1,
      adId: campaignId,
      sessionId: randomUUID(),
      nonce: randomUUID(),
      startedAt: time - film.durationMs,
      completedAt: time,
      elapsedMs: film.durationMs,
      reward: campaign.reward,
    };
    const context = {
      publisherId: publisher.id,
      hostSession,
      reservationId: reservation.reservationId,
    };
    return {
      ...context,
      claim,
      proof: provider.signCompletion(claim, context),
    };
  }
  return {
    market,
    store,
    publisher,
    advertiser,
    publish,
    manage,
    input,
    terms,
    open,
    watch,
    advance(ms) {
      time += ms;
    },
  };
}

test("market HTTP uses server credentials, roles and account scoped access", async (t) => {
  const { market, publisher, advertiser, terms, input } = await setup(t);
  const other = market.provision({
    id: "outside",
    role: "advertiser",
    name: "Other",
  });
  const server = createMarketServer(market);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  async function post(action, token, body = {}) {
    const response = await fetch(
      "http://127.0.0.1:" + server.address().port + "/v1/" + action,
      {
        method: "POST",
        headers: {
          authorization: "Bearer " + token,
          "content-type": "application/json",
        },
        body: JSON.stringify(body),
      },
    );
    return { status: response.status, data: await response.json() };
  }
  const target = { campaignId: terms.campaign.id };
  assert.equal((await post("report", other.token, target)).status, 404);
  assert.equal((await post("invoice", publisher.token, target)).status, 403);
  assert.equal((await post("reserve", advertiser.token, input)).status, 403);
  const next = market.rotate(publisher.id);
  assert.equal((await post("account", publisher.token)).status, 401);
  const account = await post("account", next);
  assert.deepEqual(account.data.account, {
    id: "sage",
    role: "publisher",
    name: "Sage",
  });
  const held = await post("reserve", next, { ...input, publisherId: "other" });
  assert.equal(held.data.campaign.publisherId, "sage");
  market.suspend("sage");
  assert.equal((await post("account", next)).status, 401);
});

test("inventory respects windows, session, model, pause, release and the final slot across stores", async (t) => {
  const { publisher, publish, manage, input, open, advance } = await setup(t, {
    goal: 1,
    startsIn: 1000,
  });
  assert.equal((await publish("reserve", input)).code, "no_inventory");
  advance(1000);
  assert.equal(
    (await publish("reserve", { ...input, model: "Other" })).code,
    "no_inventory",
  );
  const second = open().market;
  const [held, other] = await Promise.all([
    publish("reserve", input),
    second.request(publisher.token, "reserve", {
      ...input,
      requestId: randomUUID(),
    }),
  ]);
  assert.equal(held.ok, true);
  assert.equal(other.code, "no_inventory");
  assert.deepEqual(await publish("reserve", input), held);
  assert.equal((await manage("report")).reserved, 1);
  const release = { ...input, reservationId: held.reservationId };
  assert.equal(
    (await publish("release", { ...release, hostSession: randomUUID() })).code,
    "unknown_reservation",
  );
  assert.ok((await publish("release", release)).ok);
  await manage("delivery", { active: false });
  const next = { ...input, requestId: randomUUID() };
  assert.equal((await publish("reserve", next)).code, "no_inventory");
  await manage("delivery", { active: true });
  assert.ok((await publish("reserve", next)).ok);
  advance(300000);
  assert.equal((await manage("report")).reserved, 0);
  assert.ok(
    (await publish("reserve", { ...input, requestId: randomUUID() })).ok,
  );
  advance(300000);
  assert.equal(
    (await publish("reserve", { ...input, requestId: randomUUID() })).code,
    "no_inventory",
  );
});

test("a signed reservation grants once and invoice retries survive reopening", async (t) => {
  const { store, open, manage, publish, input, watch, advertiser, terms } =
    await setup(t);
  const first = await publish("reserve", input);
  const second = await publish("reserve", {
    ...input,
    requestId: randomUUID(),
  });
  const body = watch(first);
  assert.equal(
    (
      await publish("complete", {
        ...body,
        reservationId: second.reservationId,
      })
    ).code,
    "proof_invalid",
  );
  const grant = await publish("complete", body);
  assert.ok(grant.ok);
  assert.equal(
    (await publish("recover", body)).receipt.receiptId,
    grant.receipt.receiptId,
  );
  assert.equal((await publish("complete", body)).code, "receipt_used");
  assert.equal(
    (await publish("complete", watch(first))).code,
    "reservation_closed",
  );
  assert.equal(store.report(terms.campaign.id).completed, 1);
  const args = { requestId: randomUUID(), campaignId: terms.campaign.id };
  const bill = await manage("invoice", args);
  assert.equal(bill.invoice.grossMicros, 20000);
  assert.equal(bill.invoice.publisherMicros, 16000);
  const details = await manage("lines", { invoiceId: bill.invoice.id });
  assert.equal(details.lines[0].eventId, body.proof.eventId);
  assert.equal(details.lines[0].unitMicros, bill.invoice.grossMicros);
  assert.equal(details.next, null);
  assert.doesNotMatch(JSON.stringify(details), /hostSession|nonce|signature/);
  assert.equal(
    (await publish("lines", { invoiceId: bill.invoice.id })).code,
    "forbidden",
  );
  assert.ok((await publish("complete", watch(second))).ok);
  assert.deepEqual(
    await open().market.request(advertiser.token, "invoice", args),
    bill,
  );
  const next = await manage("invoice", { requestId: randomUUID() });
  assert.equal(next.invoice.completed, 1);
  assert.equal(
    (await manage("invoice", { requestId: randomUUID() })).code,
    "nothing_to_invoice",
  );
  assert.equal((await manage("report")).invoices.length, 2);
});

test("revocation during verification rolls back the event, grant and charge", async (t) => {
  const gate = Promise.withResolvers();
  const { market, manage, publish, input, watch } = await setup(t, { gate });
  const held = await publish("reserve", input);
  const request = watch(held);
  const result = publish("complete", request);
  market.suspend("sage");
  gate.resolve();
  assert.equal((await result).code, "unauthorized");
  assert.equal((await manage("report")).uninvoiced.completed, 0);
  const token = market.rotate("sage");
  assert.ok((await market.request(token, "complete", request)).ok);
});

test("expired holds and direct redemption cannot bypass booking or create a charge", async (t) => {
  const { store, advance, publish, input, watch, manage } = await setup(t);
  const held = await publish("reserve", input);
  advance(300001);
  assert.equal(
    (await publish("complete", watch(held))).code,
    "reservation_closed",
  );
  const raw = watch({});
  assert.equal((await store.complete(raw)).code, "reservation_required");
  assert.equal((await manage("report")).completed, 0);
});
