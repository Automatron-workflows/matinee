// A campaign ID is also its v1 placement ID. Published terms are immutable.
const identifier = /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,79}$/;

function label(value, field, max = 80) {
  if (
    typeof value !== "string" ||
    !value.trim() ||
    value.length > max ||
    /[\u0000-\u001f]/.test(value)
  )
    throw new TypeError(`Invalid ${field}.`);
  return value.trim();
}

function id(value, field) {
  if (typeof value !== "string" || !identifier.test(value))
    throw new TypeError(`Invalid ${field}.`);
  return value;
}

function limit(value, max, field) {
  if (!Number.isSafeInteger(value) || value < 1 || value > max)
    throw new RangeError(`${field} must be a whole number from 1 to ${max}.`);
  return value;
}

function pilotTerms(input) {
  if (
    !Number.isInteger(input?.feeBps) ||
    input.feeBps < 0 ||
    input.feeBps > 10000
  )
    throw new RangeError(
      "The platform share must be between 0 and 100 percent.",
    );
  return Object.freeze({
    providerId: id(input.providerId, "provider ID"),
    priceMicros: limit(
      input.priceMicros,
      100000000,
      "Price per watch in USD millionths",
    ),
    feeBps: input.feeBps,
  });
}

export function defineCampaign(input) {
  if (input?.version !== 1)
    throw new TypeError("Unsupported campaign version.");
  return Object.freeze({
    version: 1,
    id: id(input.id, "campaign ID"),
    name: label(input.name, "campaign name"),
    creativeId: id(input.creativeId, "creative ID"),
    publisherId: id(input.publisherId, "publisher ID"),
    model: label(input.model, "model"),
    reward: limit(input.reward, 1000, "Reward"),
    goal: limit(input.goal, 10000000, "Completion goal"),
    ...(input.pilot === undefined ? {} : { pilot: pilotTerms(input.pilot) }),
  });
}

// Only the host's approved creative supplies the sponsor and running time.
export function placementFor(input, creative) {
  const campaign = defineCampaign(input);
  if (creative?.id !== campaign.creativeId)
    throw new TypeError("Choose the approved creative for this campaign.");
  const seconds = creative.durationMs / 1000;
  if (
    !Number.isInteger(creative.durationMs) ||
    !Number.isInteger(seconds) ||
    seconds < 5 ||
    seconds > 120
  )
    throw new RangeError("The film must last 5 to 120 whole seconds.");
  return Object.freeze({
    id: campaign.id,
    sponsor: label(creative.sponsor, "sponsor"),
    title: label(creative.title, "film title", 160),
    durationMs: creative.durationMs,
    reward: campaign.reward,
    model: campaign.model,
  });
}
