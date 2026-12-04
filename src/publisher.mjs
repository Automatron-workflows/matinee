import { registerMatinee } from "./element.mjs";
import { defineCampaign, placementFor } from "./campaign.mjs";
import { assertValidClaim } from "./protocol.mjs";

export { defineCampaign, placementFor };

const mounted = new WeakSet();

function localAsset(path) {
  if (typeof path !== "string" || !path.trim())
    throw new TypeError("A local media path is required.");
  const url = new URL(path, document.baseURI);
  if (
    url.origin !== location.origin ||
    !["https:", "http:"].includes(url.protocol)
  )
    throw new TypeError("Use local media from this host.");
  return url.href;
}

/** Mount once between turns. The host supplies the verification transport. */
export function mountPublisher(
  container,
  {
    campaign: input,
    creative,
    publisherId,
    model,
    submit,
    onResult,
    onError,
    enabled = true,
    rewardDetail = "",
  },
) {
  const campaign = defineCampaign(input);
  const placement = placementFor(campaign, creative);
  if (campaign.publisherId !== publisherId || campaign.model !== model)
    throw new TypeError(
      "The campaign belongs to a different publisher or model.",
    );
  if (![submit, onResult, onError].every((fn) => typeof fn === "function"))
    throw new TypeError("Supply submit, onResult and onError callbacks.");
  if (mounted.has(container) || container.childElementCount)
    throw new Error("Use an empty placement container.");

  registerMatinee();
  const card = document.createElement("matinee-card");
  card.adId = placement.id;
  card.sponsor = placement.sponsor;
  card.title = placement.title;
  card.reward = placement.reward;
  card.setAttribute("duration", String(placement.durationMs / 1000));
  card.setAttribute("poster", localAsset(creative.poster));
  card.setAttribute("src", localAsset(creative.src));
  card.setAttribute("reward-detail", rewardDetail);
  const lifetime = new AbortController();
  const { signal } = lifetime;
  let pending = false;
  function setEnabled(value) {
    enabled = Boolean(value);
    card.disabled = !enabled || pending || signal.aborted;
  }

  async function complete(event) {
    const claim = card.claim;
    if (
      event.target !== card ||
      !enabled ||
      pending ||
      !claim ||
      event.detail?.claim !== claim ||
      card.status !== "completed"
    )
      return;
    pending = true;
    setEnabled(enabled);
    try {
      assertValidClaim(claim, placement);
      const result = await submit(Object.freeze({ ...claim }), {
        campaign,
        signal,
      });
      if (signal.aborted) return;
      if (
        result?.ok !== true ||
        result.receipt?.adId !== placement.id ||
        result.receipt?.nonce !== claim.nonce ||
        result.receipt?.sessionId !== claim.sessionId ||
        result.receipt?.reward !== placement.reward ||
        !result.receipt.receiptId
      ) {
        const error = new Error(
          result?.message || "The host refused this completion.",
        );
        error.code = result?.code ?? "receipt_invalid";
        throw error;
      }
      onResult(result);
    } catch (error) {
      if (!signal.aborted) onError(error);
    } finally {
      pending = false;
      setEnabled(enabled);
    }
  }

  setEnabled(enabled);
  card.addEventListener("matinee:completed", complete, { signal });
  container.append(card);
  mounted.add(container);
  return {
    card,
    setEnabled,
    get pending() {
      return pending;
    },
    destroy() {
      if (signal.aborted) return;
      lifetime.abort();
      card.reset();
      card.remove();
      mounted.delete(container);
    },
  };
}
