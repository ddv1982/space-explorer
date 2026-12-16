// Stable indices shared by old journals, campaign saves and the landing map.
// Append only. A charted landing is navigation metadata, never a score claim.
export const site = {
  first: 0,
  second: 1,
  relay: 2,
  sampleA: 3,
  sampleB: 4,
  station: 5,
  secret: 6,
  wonder: 7,
  wildlife: 8,
  circuit: 9,
  homecoming: 10,
} as const;
export type Site = (typeof site)[keyof typeof site];
export const flags = Object.fromEntries(Object.entries(site).map(([key, index]) => [key, 1 << index])) as Record<
  keyof typeof site,
  number
>;
export const links = flags.first | flags.second;
export const network = flags.relay | flags.station;
export const original = flags.station - 1;
export const fullSurvey = flags.wonder - 1;
export const discoveryCount = Object.keys(site).length;
export const allDiscoveries = (1 << discoveryCount) - 1;

export const worlds = 14;
// The Atlas and fleet read these thresholds before the optional surfaces load.
export const journalGoals = {
  explorer: 1,
  scanner: 3,
  recording: 5,
  dawn: 7,
  navigation: 10,
  coordinates: 13,
  oriole: worlds,
} as const;
