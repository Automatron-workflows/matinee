// Node only. A synthetic watch, fresh keys and an isolated session per run.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { createSyntheticProvider } from "../server/completion-proof.mjs";
import { createMatineeServer } from "../server/index.mjs";
import { stillAd } from "./still-ad.mjs";

const provider = createSyntheticProvider();
const { server, verifier } = await createMatineeServer({
  secret: randomUUID(),
  verifyCompletion: provider.verifyCompletion,
});
server.listen(0, "127.0.0.1");
await once(server, "listening");

async function post(route, body, expectedStatus) {
  const response = await fetch(
    `http://127.0.0.1:${server.address().port}/matinee/${route}`,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    },
  );
  const result = await response.json();
  console.log(
    `POST /matinee/${route}   ${response.status}   ${result.code ?? "ok"}`,
  );
  assert.equal(response.status, expectedStatus, result.message);
  return result;
}

try {
  console.log("Synthetic proof only. No film or provider is connected.");
  const now = Date.now();
  const claim = {
    version: 1,
    adId: stillAd.id,
    sessionId: randomUUID(),
    nonce: randomUUID(),
    startedAt: now - stillAd.durationMs,
    completedAt: now,
    elapsedMs: stillAd.durationMs,
    reward: stillAd.reward,
  };
  const refused = await post("verify", { claim }, 422);
  assert.equal(refused.code, "proof_invalid");
  assert.equal(verifier.store.has(claim.sessionId), false);

  const proof = provider.signCompletion(claim);
  const { receipt } = await post("verify", { claim, proof }, 200);
  const grant = await post("redeem", { receipt }, 200);
  assert.equal(grant.balance, stillAd.reward);
  assert.equal(grant.adsWatched, 1);
  const before = verifier.store.read(claim.sessionId);
  const replay = await post("redeem", { receipt }, 409);
  assert.equal(replay.code, "receipt_used");
  const after = verifier.store.read(claim.sessionId);
  assert.deepEqual(after, before);
  console.log(`One grant. Balance after replay: ${after.ledger.balance} credits.`);
} finally {
  server.close();
}
