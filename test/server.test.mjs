import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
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
