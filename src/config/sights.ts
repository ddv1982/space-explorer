import type { Surface } from './surfaces';

// Eastbound survey positions. The three roles are a photograph, a working
// instrument and a sound from the landscape. Phases follow the local clock.
export type Sight = [longitude: number, phase: 0 | 1 | 2 | 3, title: string, detail: string];
export const sights: Record<Surface['event'], [Sight, Sight, Sight]> = {
  shoal: [
    [1250, 3, 'Curtain of rain', 'Catch the green curtains trailing into the white water.'],
    [9000, 0, 'The sluice', 'Turn the old floodgates. Clear water feeds the harbour lamps.'],
    [
      13650,
      2,
      'The tide bell',
      'The surf falls silent between waves. A ferry bell rings three times from the empty harbour.',
    ],
  ],
  leviathan: [
    [1700, 0, 'Below the floes', 'Watch a leviathan break the blue light beneath the ice.'],
    [7800, 1, 'Warm spring', 'Free the trapped heat. The nursery thaws under a quieter sky.'],
    [14100, 3, 'Ice choir', 'The shelf groans beneath the ice. A calf answers in a voice an octave higher.'],
  ],
  embers: [
    [2250, 2, 'Crater fire', 'Frame the falling embers against the ash plume.'],
    [10400, 3, 'Basalt veins', 'Release the coolant. The brightest channels crust over.'],
    [12700, 0, 'Kiln song', 'Air whistles across a cooled lava tube. The foundry tuned its shift horn to that note.'],
  ],
  clock: [
    [2340, 1, 'The noon train', 'Frame the train on the high rail above the bridge.'],
    [7900, 2, 'Lost minute', 'Restart the escapement. The docks light up one by one.'],
    [
      12950,
      3,
      'Night freight',
      'Two rails hum in the dark. A loose coupling taps out the last beat long after the train has gone.',
    ],
  ],
  nursery: [
    [1600, 3, 'First bloom', 'Frame the lantern trees above their reflections.'],
    [7950, 0, 'The seed bed', 'Direct warm water to the roots. The canopy wakes.'],
    [12700, 1, 'Coral doorway', 'The coral amplifies a tiny clicking sound. A thousand hatchlings have begun to feed.'],
  ],
  beacon: [
    [1300, 2, 'A hull in the sand', 'Wait for the dust to slip past the buried hull.'],
    [7700, 0, 'Deep well', 'Clear the intake. The dust subsides and shelter lights return.'],
    [
      13450,
      3,
      'Caravan trail',
      'The wind picks out hollow stones. Travellers used their voices to navigate in the dark.',
    ],
  ],
  choir: [
    [2200, 3, 'Falling stars', 'Catch a meteor passing the crystal spires.'],
    [7550, 2, 'Resonance chamber', 'Tune the chamber. Light travels from crystal to crystal.'],
    [
      13000,
      0,
      'Silent fissure',
      'A low note rises from the fissure. The far ridge answers before the first note ends.',
    ],
  ],
  windows: [
    [1600, 3, 'City of shade', 'Frame the eclipse above the bridge.'],
    [7450, 2, 'Night ferries', 'Wake the ferries. Lanterns signal across the harbour.'],
    [12700, 0, 'Pilgrim steps', 'The stones still carry the rhythm of feet climbing the steps in pairs.'],
  ],
  sails: [
    [2450, 1, 'Sails of gold', 'Watch sunlight move along the collectors.'],
    [7600, 0, 'First current', 'Align the collectors. Lines of power cross the valley.'],
    [13250, 2, 'The cableway', 'The cold cables sing as they contract. One high string is still warm from the day.'],
  ],
  gravity: [
    [1350, 3, 'The suspended sea', 'Catch the debris moving against the stars.'],
    [8040, 1, 'Keel stone', 'Balance the field. The floating rocks settle into orbit.'],
    [
      12700,
      2,
      'Inverted arch',
      'Dust ticks against the arch from below. For a moment it sounds like rain on the roof.',
    ],
  ],
  garden: [
    [2350, 0, 'Garden mist', 'Catch dawn breaking through the falling water.'],
    [7450, 1, 'The aqueduct', 'Redirect the springs. Mist and pollen return to the canopy.'],
    [12850, 2, 'Sunken arcade', 'Water drips from leaf to leaf. Each hollow stem holds a different note.'],
  ],
  suns: [
    [1300, 2, 'Parallel sunsets', 'Frame both suns at the edge of the mirror ocean.'],
    [8050, 1, 'Split light', 'Align the mirrors. The reflections meet in one bright path.'],
    [14350, 0, 'Prism lake', 'As the suns rise, the ice sings twice. The second note shimmers against the first.'],
  ],
  migration: [
    [2450, 0, 'First wing', 'Watch young rays lift above the clouds.'],
    [7650, 2, 'Sky crossing', 'Clear the migration channel. The flock returns.'],
    [14000, 3, 'Sleeping current', 'The nursery falls quiet. A single heartbeat travels up through the deep current.'],
  ],
  dawn: [
    [1450, 0, 'The answering light', 'Catch the moment dawn reaches the lighthouse.'],
    [7650, 1, 'Last mirror', 'Focus the final beam. The keeper sends it on from harbour to harbour.'],
    [
      12800,
      2,
      'Path of the keepers',
      'A chime sounds at each change of watch. The final note is the one Kestrel sent home.',
    ],
  ],
};
