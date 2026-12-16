import type { Surface } from './surfaces';

// Positions are relative to the weather station. Progress stays local until
// the last observation earns the original station claim.
export type Observation =
  'listen' | 'stop' | 'climb' | 'descend' | 'dawn' | 'dusk' | 'night' | 'day' | 'glide' | 'boost';
type Step = [offset: number, action: Observation, clue: string];
export interface FieldTrip {
  name: string;
  steps: Step[];
  result: string;
}
export const trips: Record<Surface['event'], FieldTrip> = {
  shoal: {
    name: 'The drowned lamp',
    steps: [
      [-420, 'dawn', 'Set the clock to dawn where the spray catches the sun.'],
      [-186, 'stop', 'Brake under the second reflection. Listen for a bell.'],
      [0, 'listen', 'Answer the bell from the submerged light.'],
    ],
    result: 'The lighthouse shines up through the shallows. Every ferry on the coast turns towards it.',
  },
  leviathan: {
    name: 'Below the white ice',
    steps: [
      [-336, 'glide', 'Coast over the warm seam without boost.'],
      [130, 'listen', 'Listen for the delayed crack under the blue shelf.'],
      [0, 'stop', 'Hold still above the second heartbeat.'],
    ],
    result: 'A rescue lane opens in the ice. There are lights moving underneath us.',
  },
  embers: {
    name: 'The glass tunnel',
    steps: [
      [-360, 'stop', 'Stop at the steam plume and vent the west pipe.'],
      [250, 'stop', 'Close the second vent beyond the tower.'],
      [0, 'boost', 'Boost through the cooling arch and scan the exposed seam.'],
    ],
    result: 'The lava sets into a black glass tunnel. Above you, a foundry lights its first furnace.',
  },
  clock: {
    name: 'Borrowed noon',
    steps: [
      [180, 'day', 'Set the dock clock to day at the upper gear.'],
      [-246, 'stop', 'Brake in the shadow of the counterweight.'],
      [0, 'listen', 'Synchronise the last clock at the generator.'],
    ],
    result: 'For the first time in six days the docks strike together. A berth opens.',
  },
  nursery: {
    name: 'The slowest light',
    steps: [
      [-365, 'glide', 'Follow the small ray at a gentle pace.'],
      [-160, 'stop', 'Wait beside the dim lantern for the last hatchling.'],
      [0, 'glide', 'Coast into the coral gate with the family.'],
    ],
    result: 'A little light winds back through the reef. The slowest hatchling leads the way.',
  },
  beacon: {
    name: 'The school frequency',
    steps: [
      [-280, 'listen', 'Listen beside the half-buried mast.'],
      [260, 'night', 'Set the clock to night to find the amber mooring light.'],
      [0, 'stop', 'Park at the shelter and connect both radios.'],
    ],
    result: 'A child has drawn a star for every bunk in the shelter.',
  },
  choir: {
    name: 'A fifteenth voice',
    steps: [
      [0, 'listen', 'Sound the first crystal.'],
      [290, 'listen', 'Answer the higher note to the east.'],
      [-210, 'listen', 'Follow the low reply into the western cave.'],
    ],
    result: 'The two ridges sing together. A hidden observatory answers in the rest between notes.',
  },
  windows: {
    name: 'The night shift',
    steps: [
      [-300, 'night', 'Switch to night and find the harbour watch.'],
      [0, 'listen', 'Relay the first window signal.'],
      [285, 'listen', 'Carry the reply to the dark cathedral.'],
    ],
    result: 'Windows light up street by street. A ferry crosses the harbour.',
  },
  sails: {
    name: 'A sail for the fleet',
    steps: [
      [-380, 'dawn', 'Aim the first mirror into the rising sun.'],
      [165, 'dusk', 'Catch the last light in the eastern mirror at dusk.'],
      [0, 'listen', 'Transfer the stored heat to the loom.'],
    ],
    result: 'A gold sail unfolds over the factory. One more ship will make the crossing.',
  },
  gravity: {
    name: 'The loose arch',
    steps: [
      [-340, 'stop', 'Brake by the loose stone to reverse its pull.'],
      [210, 'listen', 'Catch the floating keystone in the far field.'],
      [0, 'listen', 'Return the fragment to the arch.'],
    ],
    result: 'The arch hangs together. A second shadow passes through it six days early.',
  },
  garden: {
    name: 'Behind the falls',
    steps: [
      [-320, 'climb', 'Climb above the mist under the aqueduct.'],
      [-110, 'descend', 'Descend into the gap behind the water.'],
      [0, 'listen', 'Signal the hidden settlement.'],
    ],
    result: 'The curtain parts. Houses cling to the back of the waterfall, their shutters opening to the sun.',
  },
  suns: {
    name: 'Reflected voices',
    steps: [
      [-235, 'dusk', 'Catch the red reflection at dusk.'],
      [235, 'dawn', 'Find its twin in the first light of dawn.'],
      [0, 'stop', 'Let the water settle between them.'],
    ],
    result: 'Two voices finish the same sentence. Only the one beside you remembers the journey.',
  },
  migration: {
    name: 'Slipstream',
    steps: [
      [-390, 'climb', 'Rise into the sheltered air above the calf.'],
      [-180, 'glide', 'Match its pace without boost.'],
      [0, 'descend', 'Glide down to the nursery.'],
    ],
    result: 'The adult rolls to reveal a sheltered route through the clouds.',
  },
  dawn: {
    name: 'The first answer',
    steps: [
      [-260, 'night', 'Switch to night to read the returning signals.'],
      [200, 'climb', 'Rise above the last ridge and listen.'],
      [0, 'dawn', 'Answer the network at dawn.'],
    ],
    result: 'Light runs all the way back to Lumen Gate.',
  },
};
