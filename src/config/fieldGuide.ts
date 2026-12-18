import { site, journalGoals } from './discoveries.ts';

export const groups = [
  { name: 'Field notes', items: [site.first, site.second, site.relay, site.sampleA, site.sampleB] },
  { name: 'Wonders & secrets', items: [site.station, site.secret, site.wonder, site.wildlife] },
  { name: 'Achievements', items: [site.circuit, site.homecoming] },
] as const;
export const milestones = [
  [journalGoals.explorer, 'Explorer rover paint'],
  [journalGoals.scanner, 'Long-range scanner'],
  [journalGoals.recording, 'Kestrel recording'],
  [journalGoals.dawn, 'Dawn ship paint'],
  [journalGoals.navigation, 'Ancient guidance · reveal the terrain'],
  [journalGoals.coordinates, 'Solenne coordinates'],
  [journalGoals.lastFragment, 'The missing day'],
] as const;

export const encounters = {
  curious: 'Stop and let the flock come to you.',
  timid: 'Brake and give the flock a moment to settle.',
  musical: 'Hold the action button to sing back to the flock.',
  playful: 'Match their dash with a short boost.',
  protective: 'Stop beside the young and wait for the parent.',
  nocturnal: 'Stop beside the flock at night.',
  migratory: 'Glide beside the flock with thrust released.',
  ancient: 'Hold the action button to answer their call.',
};

export const hints = {
  study: ' Hold the action button on the road to call a guide.',
  roadside: ' on the main road. Your crew records the story as you go.',
  minerals: 'Hold the action button to see veins in the rock. ',
  east: 'Travel east from the first landing.',
  weather: ' to quiet the weather and open a hidden pass.',
  ride: 'Ride an echo · Two moves reveal a secret',
  secret: ' Ride an echo from landing or coast beyond the remote landing.',
  lap: 'Circle the planet in either direction in one visit. A pass skips part of the road. Cross your landing to start a fresh lap after a shortcut.',
  returned: 'You returned to the landing site under your own power.',
  home: 'Travel over 50 m away, then return to your landing site and choose ',
  restart: 'Cross your landing to restart the circuit.',
  camera: 'Change the light or hide the controls to frame a photo. Tap the view or press Esc to return.',
  steerTouch: 'Hold the arrows to move and Boost for speed.',
  steer: 'A / D or arrows to move · Space to boost · S to brake',
  interactTouch: 'Tap the action to interact. Hold to sweep. Tap the clock to change time.',
  interact: 'Tap E to interact · Hold E to sweep · T for time · P for photo · J for Journal',
  pass: 'Follow the lights or turn back with Exit.',
  keys: 'Hold E to sweep · J closes the Journal.',
  oriole: 'Oriole · Record every memory and find every hidden wonder.',
  fragment: 'Experience the crew memory, wildlife, hidden wonder, restoration and homecoming to recover a fragment.',
  solenne: 'Signal traced to Solenne. Finish the last world to open The missing day in the Atlas.',
  sight: 'Follow the light on the main route. You can change the time at the sight.',
  films: ' circuits for The long way home · Find every landmark and sample for The first lamp.',
  aurora: 'Record a memory on every world for Aurora hull paint.',
  unlock: 'Record every memory and find every hidden wonder for Oriole.',
  paint:
    'Chart all three landings on one world for Horizon. Remember one world for Explorer. Collect every field record for Zenith.',
  finish: 'Complete the campaign to visit Solenne.',
  memory: 'Take the main road or linger at your landing site to hear the crew.',
  charted: 'One continuous world. Explore either way to chart two more landings.',
  remote: 'Explore the last region to chart its landing.',
  restored: 'Restored · The change lasts between visits.',
  shortcut: 'Travel to your landing site. This shortcut restarts an unfinished circuit.',
  action: 'Tap to interact · Hold to scan the landscape',
  arrival: 'Follow the road either way. Pin a hidden wonder in your Journal for directions.',
  coast: ' · Release thrust or brake at the light',
  depart: 'Travel more than 50 m away, then return to ',
};
