// Local synthetic exercise only. Each run uses a fresh database and an ephemeral key.
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createSyntheticProvider } from "./completion-proof.mjs";
import { openCampaignStore } from "./campaigns.mjs";
import { film, sampleCampaign } from "../examples/campaign.mjs";

const file = process.argv[2];
const campaign = file
  ? JSON.parse(await readFile(file, "utf8"))
  : sampleCampaign;
const provider = createSyntheticProvider();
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
  const request = {
    publisherId: terms.publisherId,
    hostSession: randomUUID(),
    claim,
    proof: provider.signCompletion(claim),
  };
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
      },
      null,
      2,
    ),
  );
} finally {
  store.close();
}
