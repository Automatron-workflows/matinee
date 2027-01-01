// Local synthetic exercise only. Each run uses a fresh database and an ephemeral key.
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createSyntheticProvider } from "./completion-proof.mjs";
import { createPilotFixture } from "./provider.mjs";
import { openCampaignStore } from "./campaigns.mjs";
import { film, pilotCampaign } from "../examples/campaign.mjs";

const file = process.argv[2];
const campaign = file
  ? JSON.parse(await readFile(file, "utf8"))
  : pilotCampaign;
const provider = campaign.pilot
  ? createPilotFixture()
  : createSyntheticProvider();
const store = openCampaignStore({
  path: ":memory:",
  secret: randomUUID(),
  verifyCompletion: provider.verifyCompletion,
});
try {
  const { campaign: terms } = store.register(campaign, film);
  store.setActive(terms.id, true);
  const now = Date.now();
  const claim = {
    version: 1,
    adId: terms.id,
    sessionId: randomUUID(),
    nonce: randomUUID(),
    startedAt: now - film.durationMs,
    completedAt: now,
    elapsedMs: film.durationMs,
    reward: terms.reward,
  };
  const context = { publisherId: terms.publisherId, hostSession: randomUUID() };
  const proof = provider.signCompletion(claim, context);
  const request = { ...context, claim, proof };
  const grant = await store.complete(request);
  const replay = await store.complete(request);
  assert.equal(grant.ok, true, grant.message);
  assert.equal(replay.code, "receipt_used");
  const delivery = store.report(terms.id);
  assert.equal(delivery.completed, 1);
  assert.equal(delivery.credits, terms.reward);
  const statement = terms.pilot ? store.statement(terms.id) : undefined;
  const reconciliation = terms.pilot
    ? store.reconcile(terms.id, [proof.eventId])
    : undefined;
  if (terms.pilot) {
    assert.equal(statement.grossMicros, terms.pilot.priceMicros);
    assert.equal(
      statement.publisherMicros + statement.feeMicros,
      statement.grossMicros,
    );
    assert.deepEqual(reconciliation, {
      matched: 1,
      missingAtProvider: [],
      missingAtPublisher: [],
    });
  }
  console.log(
    JSON.stringify(
      {
        evidence: "Synthetic proof only",
        receiptId: grant.receipt.receiptId,
        replay: replay.code,
        delivery,
        statement,
        reconciliation,
      },
      null,
      2,
    ),
  );
} finally {
  store.close();
}
