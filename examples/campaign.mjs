import { defineCampaign } from "../src/campaign.mjs";
import { stillAd } from "./still-ad.mjs";

export const film = {
  ...stillAd,
  src: "assets/still-matinee.mp4",
  poster: "assets/still-matinee.jpg",
};

export const sampleCampaign = defineCampaign({
  version: 1,
  id: "still-morning",
  name: "A quieter morning",
  creativeId: film.id,
  publisherId: "sage",
  model: "Sage Mini",
  reward: 40,
  goal: 3,
});

export const pilotCampaign = defineCampaign({
  ...sampleCampaign,
  id: "still-pilot",
  pilot: { providerId: "synthetic", priceMicros: 20000, feeBps: 2000 },
});

// One fictional dollar makes the entire collection visible in one screening.
export const screeningCampaign = defineCampaign({
  ...pilotCampaign,
  id: "still-beta",
  goal: 1,
  pilot: { ...pilotCampaign.pilot, priceMicros: 1000000 },
});
