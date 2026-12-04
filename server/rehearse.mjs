// Local synthetic exercise only. Each run uses a fresh database and an ephemeral key.
import { randomUUID } from "node:crypto";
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
  if (!grant.ok || replay.code !== "receipt_used")
    throw new Error("Rehearsal failed.");
  console.log(
    JSON.stringify(
      {
        evidence: "Synthetic proof only",
        receiptId: grant.receipt.receiptId,
        replay: replay.code,
        delivery: store.report(terms.id),
        statement: terms.pilot ? store.statement(terms.id) : undefined,
        reconciliation: terms.pilot
          ? store.reconcile(terms.id, [proof.eventId])
          : undefined,
      },
      null,
      2,
    ),
  );
} finally {
  store.close();
}
