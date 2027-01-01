// A single local placement. A real host submits to its own backend and
// refreshes the authoritative balance instead of signing in the browser.
import { mountPublisher, placementFor } from "../src/publisher.mjs";
import { issueReceipt, verifyReceipt } from "../src/issuer.mjs";
import { createWallet, creditWallet, modelBalance } from "../src/protocol.mjs";
import { film, sampleCampaign as campaign } from "./campaign.mjs";

const { publisherId, model } = campaign;
const placement = placementFor(campaign, film);
const balance = document.querySelector("#balance");
const dismiss = document.querySelector("#dismiss");
document.querySelector("#transcript").textContent = film.transcript.join("\n");
let wallet = createWallet({ [model]: 0 });

const player = mountPublisher(document.querySelector("#slot"), {
  campaign,
  creative: film,
  publisherId,
  model,
  rewardDetail: "4 replies",
  async submit(claim, { signal }) {
    const receipt = await issueReceipt(claim);
    await verifyReceipt(receipt);
    signal.throwIfAborted();
    wallet = creditWallet(wallet, receipt, placement, { maxAds: 1 }).state;
    return { ok: true, model, receipt };
  },
  onResult() {
    player.setEnabled(false);
    balance.textContent = `${model} · ${modelBalance(wallet, model)} credits earned`;
    if ([player.card, document.body].includes(document.activeElement))
      balance.focus();
  },
  onError(error) {
    balance.textContent = error.message + " Reload to restart this example.";
    if ([player.card, document.body].includes(document.activeElement))
      balance.focus();
  },
});
document.querySelector("details").ontoggle = (event) => {
  if (event.target.open && player.card.status === "playing")
    player.card.pause("user");
};
player.card.addEventListener("matinee:started", () => {
  dismiss.textContent = "Dismiss & clear";
});
player.card.addEventListener("matinee:completed", () => {
  dismiss.textContent = "Dismiss";
});
dismiss.onclick = () => {
  player.destroy();
  dismiss.hidden = true;
  balance.textContent = `${model} · ${modelBalance(wallet, model)} credits. Placement closed.`;
  balance.focus();
};
