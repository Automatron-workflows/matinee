// All amounts are illustrative USD millionths. Round the platform fee once
// per event so separate reporting windows always add up to the same total.
export function deliveryStatement(campaign, completed) {
  const { pilot, goal, reward } = campaign;
  if (!pilot) throw new TypeError("This campaign has no pilot terms.");
  if (!Number.isSafeInteger(completed) || completed < 0 || completed > goal)
    throw new RangeError("Invalid completion count.");
  const fee = Math.round((pilot.priceMicros * pilot.feeBps) / 10000);
  const grossMicros = completed * pilot.priceMicros;
  const feeMicros = completed * fee;
  return {
    campaignId: campaign.id,
    publisherId: campaign.publisherId,
    providerId: pilot.providerId,
    completed,
    credits: completed * reward,
    grossMicros,
    feeMicros,
    publisherMicros: grossMicros - feeMicros,
  };
}

export function invoiceSummary(
  campaign,
  count,
  { id, advertiserId, issuedAt },
) {
  if (count === 0)
    throw new RangeError("An invoice needs at least one completed watch.");
  return {
    id,
    advertiserId,
    issuedAt,
    currency: "USD",
    unitMicros: campaign.pilot.priceMicros,
    ...deliveryStatement(campaign, count),
  };
}

export function compareCohorts(statement, offer, control) {
  function contribution(
    { eligible, subscriptionMicros, costMicros },
    proceeds,
  ) {
    if (!Number.isSafeInteger(eligible) || eligible < 1)
      throw new RangeError("Enter the eligible population of each group.");
    const total = proceeds + subscriptionMicros - costMicros;
    if (
      ![
        proceeds,
        subscriptionMicros,
        costMicros,
        proceeds + subscriptionMicros,
        total,
      ].every(Number.isSafeInteger) ||
      costMicros < 0 ||
      proceeds < 0
    )
      throw new RangeError("Invalid cohort amounts.");
    return total / eligible;
  }
  const offerPerUser = contribution(offer, statement.publisherMicros);
  const controlPerUser = contribution(control, 0);
  return {
    offerPerUser,
    controlPerUser,
    liftPerUser: offerPerUser - controlPerUser,
  };
}
