import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { defineCampaign, placementFor } from "@automatron/matinee/campaign";
import { mountPublisher } from "@automatron/matinee/publisher";
import { openCampaignStore } from "@automatron/matinee/server/campaigns";
import { createPilotFixture } from "../server/provider.mjs";
import { compareCohorts, deliveryStatement } from "../src/pilot.mjs";
import { film, sampleCampaign, pilotCampaign } from "../examples/campaign.mjs";
import { createSyntheticProvider } from "../server/completion-proof.mjs";
import { verifyReceipt, DEMO_ISSUER_SECRET } from "../src/issuer.mjs";

function fixture(t, options = {}) {
  const provider = createSyntheticProvider();
  const secret = randomUUID();
  const folder = mkdtempSync(join(tmpdir(), "matinee-campaign-"));
  const handles = new Set();
  t.after(() => {
    for (const store of handles) store.close();
    rmSync(folder, { recursive: true, force: true });
  });
  function open() {
    const store = openCampaignStore({
      path: join(folder, "campaigns.sqlite"),
      secret,
      verifyCompletion: provider.verifyCompletion,
      ...options,
    });
    handles.add(store);
    return store;
  }
  const store = open();
  const campaign = sampleCampaign;
  const { id, publisherId } = campaign;
  function request(overrides = {}) {
    const now = Date.now();
    const claim = {
      version: 1,
      adId: id,
      nonce: randomUUID(),
      sessionId: randomUUID(),
      startedAt: now - film.durationMs,
      completedAt: now,
      elapsedMs: film.durationMs,
      reward: campaign.reward,
      ...overrides,
    };
    return {
      publisherId,
      hostSession: "host_session",
      claim,
      proof: provider.signCompletion(claim),
    };
  }
  return {
    store,
    request,
    open,
    secret,
    id,
    close() {
      store.close();
      handles.delete(store);
    },
  };
}

test("campaign terms are portable and publisher scope is checked before mounting", () => {
  const terms = defineCampaign(JSON.parse(JSON.stringify(sampleCampaign)));
  assert.deepEqual(terms, sampleCampaign);
  assert.ok(Object.isFrozen(terms));
  for (const patch of [
    { goal: 0 },
    { goal: 1.1 },
    { reward: 1001 },
    { id: "../" },
    { model: "" },
    { version: 2 },
    { creativeId: null },
  ])
    assert.throws(() => defineCampaign({ ...terms, ...patch }));
  assert.throws(() => placementFor(terms, { ...film, id: "other" }));
  assert.throws(
    () =>
      mountPublisher(null, {
        campaign: terms,
        creative: film,
        publisherId: "other",
        model: terms.model,
      }),
    /different publisher/,
  );
});

test("proof, scope and active terms are required before any grant", async (t) => {
  assert.throws(() =>
    openCampaignStore({ path: ":memory:", secret: randomUUID() }),
  );
  assert.throws(() =>
    openCampaignStore({
      path: ":memory:",
      secret: DEMO_ISSUER_SECRET,
      verifyCompletion: () => true,
    }),
  );
  const { store, request, id } = fixture(t);
  assert.equal(store.register(sampleCampaign, film).status, "paused");
  assert.equal((await store.complete(request())).code, "campaign_paused");
  const before = store.setActive(id, true);
  assert.throws(() =>
    store.register({ ...sampleCampaign, model: "other" }, film),
  );
  const input = request();
  for (const [args, code] of [
    [{ ...input, publisherId: "another" }, "ad_mismatch"],
    [{ ...input, proof: undefined }, "proof_invalid"],
    [{ ...input, proof: request().proof }, "proof_invalid"],
    [request({ reward: 1 }), "reward_mismatch"],
    [request({ elapsedMs: 10 }), "claim_invalid"],
  ])
    assert.equal((await store.complete(args)).code, code);
  assert.deepEqual(store.report(id), before);
});

test("one grant survives restart and can be reconciled by the original host", async (t) => {
  const { store, id, request, secret, open, close } = fixture(t);
  store.register(sampleCampaign, film);
  store.setActive(id, true);
  const input = request();
  const result = await store.complete(input);
  assert.equal(result.ok, true);
  assert.equal(await verifyReceipt(result.receipt, secret), true);
  assert.equal(result.earned, 40);
  close();
  const reopened = open();
  assert.equal(reopened.register(sampleCampaign, film).completed, 1);
  const { publisherId, hostSession, claim } = input;
  assert.deepEqual(reopened.findGrant(publisherId, hostSession, claim.nonce), {
    model: sampleCampaign.model,
    receipt: result.receipt,
  });
  assert.equal(
    reopened.findGrant(publisherId, "other_session", claim.nonce),
    undefined,
  );
  assert.equal((await reopened.complete(input)).code, "receipt_used");
  assert.equal(
    (await reopened.complete(request({ nonce: claim.nonce }))).code,
    "receipt_used",
  );
  assert.equal(reopened.report(id).credits, 40);
});

test("concurrent connections share one campaign goal across host sessions", async (t) => {
  const { store, id, request, open } = fixture(t);
  store.register({ ...sampleCampaign, goal: 1 }, film);
  store.setActive(id, true);
  const second = open();
  const results = await Promise.all(
    [store, second, store, second].map((db) =>
      db.complete({ ...request(), hostSession: randomUUID() }),
    ),
  );
  assert.equal(results.filter((r) => r.ok).length, 1);
  assert.equal(results.filter((r) => r.code === "campaign_complete").length, 3);
  assert.equal(second.report(id).remaining, 0);
  assert.equal(store.report(id).credits, 40);
});

test("publisher session cap spans card resets and model balances stay separate", async (t) => {
  const { store, request } = fixture(t, { maxAds: 2 });
  for (const id of ["first", "second"]) {
    store.register({ ...sampleCampaign, id, model: id }, film);
    store.setActive(id, true);
    const result = await store.complete(request({ adId: id }));
    assert.equal(result.earned, 40);
    assert.equal(result.model, id);
  }
  const before = store.report("first");
  assert.equal(
    (await store.complete(request({ adId: "first" }))).code,
    "session_cap",
  );
  assert.deepEqual(store.report("first"), before);
});

test("pausing while proof verification is pending prevents delivery", async (t) => {
  const gate = Promise.withResolvers();
  const { store, id, request } = fixture(t, {
    verifyCompletion: () => gate.promise,
  });
  store.register(sampleCampaign, film);
  store.setActive(id, true);
  const pending = store.complete(request());
  store.setActive(id, false);
  gate.resolve(true);
  assert.equal((await pending).code, "campaign_paused");
  assert.equal(store.report(id).completed, 0);
});

test("a pilot binds the provider event to one publisher session and refuses a second grant", async (t) => {
  const provider = createPilotFixture();
  const { store, request, open } = fixture(t, {
    verifyCompletion: provider.verifyCompletion,
  });
  const { id } = pilotCampaign;
  store.register(pilotCampaign, film);
  store.setActive(id, true);
  const first = request({ adId: id });
  first.proof = provider.signCompletion(first.claim, first, "event_1");
  const moved = { ...first, hostSession: randomUUID() };
  assert.equal((await store.complete(moved)).code, "proof_invalid");
  assert.equal(
    (
      await store.complete({
        ...first,
        proof: { ...first.proof, eventId: "event_2" },
      })
    ).code,
    "proof_invalid",
  );
  assert.equal(store.statement(id).completed, 0);
  const second = request({ adId: id });
  second.proof = provider.signCompletion(second.claim, second, "event_1");
  const results = await Promise.all([
    store.complete(first),
    open().complete(second),
  ]);
  assert.equal(results.filter((r) => r.ok).length, 1);
  assert.equal(results.filter((r) => r.code === "event_used").length, 1);
  assert.equal(store.report(id).credits, 40);
  assert.equal(store.statement(id).publisherMicros, 16000);
});

test("pilot reporting survives restart and reconciles adjacent windows without exposing sessions", async (t) => {
  const provider = createPilotFixture();
  let time = Date.now();
  const { store, request, open, close } = fixture(t, {
    verifyCompletion: provider.verifyCompletion,
    now: () => time,
    maxAds: 1,
  });
  const { id } = pilotCampaign;
  store.register(pilotCampaign, film);
  store.setActive(id, true);
  async function submit(eventId, session) {
    const input = request({ adId: id });
    input.hostSession = session;
    input.proof = provider.signCompletion(input.claim, input, eventId);
    return store.complete(input);
  }
  assert.ok((await submit("first", "publisher_session_one")).ok);
  assert.equal(
    (await submit("second", "publisher_session_one")).code,
    "session_cap",
  );
  time += 1000;
  assert.ok((await submit("second", "publisher_session_two")).ok);
  close();
  const reopened = open();
  assert.equal(reopened.statement(id, { to: time }).completed, 1);
  assert.equal(reopened.statement(id, { from: time }).completed, 1);
  assert.equal(reopened.statement(id).grossMicros, 40000);
  assert.doesNotMatch(
    JSON.stringify(reopened.statement(id)),
    /publisher_session|nonce|signature/,
  );
  assert.deepEqual(reopened.reconcile(id, ["first", "other"]), {
    matched: 1,
    missingAtProvider: ["second"],
    missingAtPublisher: ["other"],
  });
  assert.throws(() => reopened.reconcile(id, ["first", "first"]));
  assert.throws(() => reopened.statement(id, { from: time, to: time }));
  assert.throws(() =>
    reopened.register(
      { ...pilotCampaign, pilot: { ...pilotCampaign.pilot, feeBps: 0 } },
      film,
    ),
  );
});

test("legacy grants stay outside pilot reporting and boolean proofs cannot authorize pilot delivery", async (t) => {
  const { store, request } = fixture(t);
  store.register(sampleCampaign, film);
  assert.throws(() => store.statement(sampleCampaign.id));
  store.register(pilotCampaign, film);
  store.setActive(pilotCampaign.id, true);
  assert.equal(
    (await store.complete(request({ adId: pilotCampaign.id }))).code,
    "proof_invalid",
  );
  assert.equal(store.report(pilotCampaign.id).completed, 0);
});

test("fees round per completion and publisher lift includes all eligible users", () => {
  const campaign = defineCampaign({
    ...pilotCampaign,
    pilot: { providerId: "fixture", priceMicros: 5, feeBps: 5000 },
  });
  const statement = deliveryStatement(campaign, 3);
  assert.equal(statement.feeMicros, 9);
  assert.equal(statement.publisherMicros, 6);
  assert.equal(statement.grossMicros, 15);
  const offer = { eligible: 2, subscriptionMicros: 40, costMicros: 12 };
  const control = { eligible: 1, subscriptionMicros: 20, costMicros: 1 };
  assert.deepEqual(compareCohorts(statement, offer, control), {
    offerPerUser: 17,
    controlPerUser: 19,
    liftPerUser: -2,
  });
  assert.throws(() =>
    compareCohorts(statement, { ...offer, eligible: 0 }, control),
  );
  assert.throws(() =>
    compareCohorts(statement, offer, { ...control, costMicros: -1 }),
  );
  assert.throws(() => deliveryStatement(campaign, 4));
  assert.throws(() =>
    defineCampaign({
      ...campaign,
      pilot: { ...campaign.pilot, feeBps: 10001 },
    }),
  );
});
