import test from "node:test";
import { createSyntheticProvider } from "../server/completion-proof.mjs";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  createMatineeVerifier,
  createSessionStore,
  SESSION_IDLE_MS,
} from "../server/verifier.mjs";
import { createMatineeServer } from "../server/index.mjs";
import { DEMO_ISSUER_SECRET, issueReceipt } from "../src/issuer.mjs";

const ad = JSON.parse(
  await readFile(new URL("../examples/ad.json", import.meta.url), "utf8"),
);

const claim = (overrides = {}) => {
  const now = Date.now();
  return {
    version: 1,
    adId: ad.id,
    sessionId: "ses_test_session_01",
    startedAt: now - ad.durationMs,
    completedAt: now,
    elapsedMs: ad.durationMs,
    reward: ad.reward,
    nonce: "nonce_abcdefghijklmnop",
    ...overrides,
  };
};

async function startServer(options) {
  const created = await createMatineeServer({ ads: [ad], ...options });
  await new Promise((resolve) =>
    created.server.listen(0, "127.0.0.1", resolve),
  );
  const base = `http://127.0.0.1:${created.server.address().port}`;
  const verify = (body) =>
    fetch(`${base}/matinee/verify`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  const redeem = (body) =>
    fetch(`${base}/matinee/redeem`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  return {
    ...created,
    base,
    verify,
    redeem,
    close: () => created.server.close(),
  };
}

test("the verifier issues a receipt and credits a session once", async (t) => {
  const matinee = await startServer({ secret: "test-secret", maxAds: 2 });
  t.after(() => matinee.close());

  const issued = await (await matinee.verify({ claim: claim() })).json();
  assert.equal(issued.ok, true);
  assert.match(issued.receipt.receiptId, /^rcpt_/);

  const first = await (
    await matinee.redeem({ receipt: issued.receipt })
  ).json();
  assert.equal(first.ok, true);
  assert.equal(first.balance, 40);
  assert.equal(first.adsWatched, 1);

  const replay = await (
    await matinee.redeem({ receipt: issued.receipt })
  ).json();
  assert.equal(replay.ok, false);
  assert.equal(replay.code, "receipt_used");
  assert.equal(
    matinee.verifier.store.read("ses_test_session_01").ledger.balance,
    40,
  );
});

test("the verifier refuses a reused nonce", async (t) => {
  const matinee = await startServer({ secret: "test-secret" });
  t.after(() => matinee.close());

  const issued = await (await matinee.verify({ claim: claim() })).json();
  const first = await (
    await matinee.redeem({ receipt: issued.receipt })
  ).json();
  assert.equal(first.ok, true);

  const replayed = await (
    await matinee.verify({
      claim: claim({
        nonce: "nonce_abcdefghijklmnop",
        completedAt: Date.now(),
      }),
    })
  ).json();
  assert.equal(replayed.ok, true);

  const rejected = await (
    await matinee.redeem({ receipt: replayed.receipt })
  ).json();
  assert.equal(rejected.ok, false);
  assert.equal(rejected.code, "claim_invalid");
  assert.equal(
    matinee.verifier.store.read("ses_test_session_01").ledger.balance,
    40,
  );
});

test("the verifier enforces the session cap", async (t) => {
  const matinee = await startServer({ secret: "test-secret", maxAds: 2 });
  t.after(() => matinee.close());

  for (const index of [0, 1]) {
    const issued = await (
      await matinee.verify({
        claim: claim({ nonce: `nonce_${index}_abcdefghij` }),
      })
    ).json();
    const credited = await (
      await matinee.redeem({ receipt: issued.receipt })
    ).json();
    assert.equal(credited.ok, true);
  }

  const issued = await (
    await matinee.verify({ claim: claim({ nonce: "nonce_2_abcdefghijk" }) })
  ).json();
  const capped = await (
    await matinee.redeem({ receipt: issued.receipt })
  ).json();
  assert.equal(capped.ok, false);
  assert.equal(capped.code, "session_cap");
  assert.equal(
    matinee.verifier.store.read("ses_test_session_01").ledger.balance,
    80,
  );
});

test("the verifier refuses a short watch, an unknown ad and a tampered receipt", async (t) => {
  const matinee = await startServer({ secret: "test-secret" });
  t.after(() => matinee.close());

  const short = await (
    await matinee.verify({ claim: claim({ elapsedMs: 1_000 }) })
  ).json();
  assert.equal(short.ok, false);
  assert.equal(short.code, "claim_invalid");

  const unknown = await (
    await matinee.verify({ claim: claim({ adId: "another-film" }) })
  ).json();
  assert.equal(unknown.ok, false);
  assert.equal(unknown.code, "ad_mismatch");

  const issued = await (await matinee.verify({ claim: claim() })).json();
  const tampered = { ...issued.receipt, reward: 80 };
  const rejected = await (await matinee.redeem({ receipt: tampered })).json();
  assert.equal(rejected.ok, false);
  assert.equal(rejected.code, "signature_invalid");
  assert.equal(matinee.verifier.store.has("ses_test_session_01"), false);
});

test("the verifier does not accept a receipt from the demo issuer", async (t) => {
  const matinee = await startServer({ secret: "test-secret" });
  t.after(() => matinee.close());

  const receipt = await issueReceipt(claim(), DEMO_ISSUER_SECRET);
  const rejected = await (await matinee.redeem({ receipt })).json();
  assert.equal(rejected.ok, false);
  assert.equal(rejected.code, "signature_invalid");
});

test("the verifier rejects malformed requests", async (t) => {
  const matinee = await startServer({ secret: "test-secret" });
  t.after(() => matinee.close());

  const badJson = await fetch(`${matinee.base}/matinee/verify`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: "{",
  });
  assert.equal(badJson.status, 400);

  const wrongType = await fetch(`${matinee.base}/matinee/verify`, {
    method: "POST",
    headers: { "content-type": "text/plain" },
    body: "{}",
  });
  assert.equal(wrongType.status, 415);

  const method = await fetch(`${matinee.base}/matinee/verify`);
  assert.equal(method.status, 405);

  const missing = await fetch(`${matinee.base}/nope`);
  assert.equal(missing.status, 404);
});

test("simultaneous HTTP redemptions credit a receipt exactly once", async (t) => {
  const server = await startServer({ secret: "test-secret" });
  t.after(() => server.close());
  const { receipt } = await server.verifier.issue(claim());
  const responses = await Promise.all(
    Array.from({ length: 8 }, () => server.redeem({ receipt })),
  );
  assert.equal(responses.filter((r) => r.status === 200).length, 1);
  for (const r of responses.filter((r) => r.status !== 200)) {
    assert.equal(r.status, 409);
    assert.equal((await r.json()).code, "receipt_used");
  }
  const state = server.verifier.store.read(receipt.sessionId);
  assert.equal(state.ledger.balance, 40);
  assert.deepEqual(state.nonces, [receipt.nonce]);
});

test("independent verifiers sharing a store cannot exceed the cap", async () => {
  const memory = createSessionStore();
  const store = {
    async transact(id, update) {
      return memory.transact(id, update);
    },
  };
  const options = { ads: [ad], secret: "test-secret", maxAds: 2, store };
  const hosts = [
    createMatineeVerifier(options),
    createMatineeVerifier(options),
  ];
  const results = await Promise.all(
    Array.from({ length: 10 }, async (_, i) => {
      const { receipt } = await hosts[0].issue(
        claim({ nonce: `nonce_concurrent_${i}` }),
      );
      return hosts[i % 2].redeem(receipt);
    }),
  );
  assert.deepEqual(
    results
      .filter((r) => r.ok)
      .map((r) => r.balance)
      .sort(),
    [40, 80],
  );
  assert.equal(results.filter((r) => r.code === "session_cap").length, 8);
  const state = memory.read(claim().sessionId);
  assert.equal(state.ledger.adsWatched, 2);
  assert.equal(state.nonces.length, 2);
  assert.equal(state.ledger.usedReceipts.length, 2);
});

test("concurrent receipts using the same nonce share one grant", async () => {
  const host = createMatineeVerifier({ ads: [ad], secret: "test-secret" });
  const first = claim();
  const second = { ...first, startedAt: first.startedAt - 1000 };
  const grants = await Promise.all(
    [first, second].map(async (c) =>
      host.redeem((await host.issue(c)).receipt),
    ),
  );
  assert.equal(grants.filter((g) => g.ok).length, 1);
  assert.equal(grants.find((g) => !g.ok).code, "claim_invalid");
  assert.equal(host.store.read(first.sessionId).ledger.balance, 40);
});

test("only successful grants extend the idle deadline and expired receipts stay stale", async () => {
  let now = Date.now();
  const host = createMatineeVerifier({
    ads: [ad],
    secret: "test-secret",
    now: () => now,
  });
  const fresh = (nonce) =>
    host.issue(
      claim({ nonce, startedAt: now - ad.durationMs, completedAt: now }),
    );
  const { receipt } = await fresh("nonce_first_grant");
  const key = receipt.sessionId;
  const first = await host.redeem(receipt);
  first.state.entries[0].amount = 0;
  host.store.read(key).nonces.pop();
  const before = host.store.read(key);
  assert.equal(before.ledger.entries[0].amount, 40);
  assert.deepEqual(before.nonces, [receipt.nonce]);
  now += 1000;
  assert.equal((await host.redeem(receipt)).code, "receipt_used");
  assert.deepEqual(host.store.read(key), before);
  const second = (await fresh("nonce_second_grant")).receipt;
  assert.equal((await host.redeem(second)).balance, 80);
  now += SESSION_IDLE_MS - 1;
  assert.equal(host.store.has(key), true);
  now++;
  assert.equal(host.store.has(key), false);
  assert.equal((await host.redeem(second)).code, "claim_invalid");
  assert.equal(host.store.has(key), false);
  assert.equal(
    (await host.redeem((await fresh("nonce_next_session")).receipt)).balance,
    40,
  );
});

test("failed transactions discard changes to nested session state", async () => {
  const host = createMatineeVerifier({ ads: [ad], secret: "test-secret" });
  const { receipt } = await host.issue(claim());
  await host.redeem(receipt);
  const before = host.store.read(receipt.sessionId);
  assert.throws(
    () =>
      host.store.transact(receipt.sessionId, (draft) => {
        draft.ledger.entries.pop();
        draft.nonces.length = 0;
        throw new Error("Discard this update");
      }),
    /Discard this update/,
  );
  assert.deepEqual(host.store.read(receipt.sessionId), before);
});

test("a configured provider requires proof before issuing a redeemable receipt", async (t) => {
  const provider = createSyntheticProvider();
  const server = await startServer({
    secret: "test-secret",
    verifyCompletion: provider.verifyCompletion,
  });
  t.after(() => server.close());
  const watch = claim();
  const proof = provider.signCompletion(watch);
  for (const body of [
    { claim: watch },
    { claim: watch, proof: "invalid" },
    { claim: watch, proof: createSyntheticProvider().signCompletion(watch) },
    { claim: { ...watch, sessionId: "ses_other_session" }, proof },
    { claim: { ...watch, nonce: "nonce_another_watch" }, proof },
    { claim: { ...watch, startedAt: watch.startedAt - 1000 }, proof },
  ]) {
    const response = await server.verify(body);
    assert.equal(response.status, 422);
    assert.equal((await response.json()).code, "proof_invalid");
  }
  assert.equal(server.verifier.store.has(watch.sessionId), false);
  const issued = await (await server.verify({ claim: watch, proof })).json();
  assert.equal(issued.ok, true);
  assert.equal(Object.hasOwn(issued.receipt, "proof"), false);
  assert.equal((await server.redeem({ receipt: issued.receipt })).status, 200);
  assert.equal((await server.redeem({ receipt: issued.receipt })).status, 409);
});

test("a slow provider cannot extend claim freshness", async () => {
  const watch = claim();
  let time = watch.completedAt;
  const host = createMatineeVerifier({
    ads: [ad],
    secret: "test-secret",
    now: () => time,
    async verifyCompletion() {
      time += 301000;
      return true;
    },
  });
  assert.equal((await host.issue(watch, "test")).code, "claim_invalid");
  assert.equal(host.store.has(watch.sessionId), false);
});

test("an unavailable proof provider never falls back to claim only issuance", async (t) => {
  const host = await startServer({
    secret: "test-secret",
    async verifyCompletion() {
      throw new Error("Fixture unavailable");
    },
  });
  t.after(() => host.close());
  const watch = claim();
  const response = await host.verify({ claim: watch, proof: "test" });
  assert.equal(response.status, 500);
  const body = await response.json();
  assert.equal(body.code, "server_error");
  assert.equal(body.receipt, undefined);
  assert.equal(host.verifier.store.has(watch.sessionId), false);
});
