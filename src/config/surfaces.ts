import type { Line } from './story/chapters';

export const surfaceUrl: string = '';
export const vehicles = {
  Nomad: { speed: 144, lift: 0, acceleration: 330, perk: 'Lunar suspension' },
  Skimming: { speed: 184, lift: 19, acceleration: 245, perk: 'Low pass' },
  Flight: { speed: 168, lift: 50, acceleration: 285, perk: 'Variable altitude' },
  Atlas: { speed: 123, lift: 0, acceleration: 455, perk: 'Crawler tracks' },
};

export const minerals = {
  Cryonite: 'Coolant · stronger brakes',
  Solarite: 'Capacitors · faster boost',
  Titanium: 'Light chassis · better traction',
  Resonance: 'Optics · wider scan range',
  Circuits: 'Navigation · higher cruise speed',
};

export type Mineral = keyof typeof minerals;
export type Vehicle = keyof typeof vehicles;
type Phenomenon =
  | 'shoal'
  | 'leviathan'
  | 'embers'
  | 'clock'
  | 'nursery'
  | 'beacon'
  | 'choir'
  | 'windows'
  | 'sails'
  | 'gravity'
  | 'garden'
  | 'suns'
  | 'migration'
  | 'dawn';

export interface Surface {
  title: string;
  vehicle: Vehicle;
  colour: number;
  rock: number;
  gravity: number;
  relief: number;
  event: Phenomenon;
  line: Line;
  /** A three-note chord and the expedition's tuning order, from low to high. */
  chord: [number, number, number];
  names: [string, string, string];
  samples: [Mineral, Mineral];
  log: [string, string, string];
  task: string;
}

// The survey follows the first lighthouse crew. Each stop can be read independently.
export const surfaces: readonly Surface[] = [
  {
    title: 'The whistling shore',
    vehicle: 'Nomad',
    colour: 0x79ffdb,
    rock: 0x163948,
    gravity: 365,
    relief: 0.6,
    event: 'shoal',
    line: 'shore1',
    chord: [0, 7, 14],
    names: ['Salt antenna', 'Tidal station', 'North light'],
    samples: ['Circuits', 'Resonance'],
    task: 'Call the tide home',
    log: [
      'A shell is wired into the antenna. Even on a still day it hums.',
      'Survey One left fourteen empty spaces in its logbook. The first is full of sand.',
      'The first explorers lit the shallows so the night ferries could cross. The fish still remember.',
    ],
  },
  {
    title: 'Through the blue',
    vehicle: 'Skimming',
    colour: 0x89eaff,
    rock: 0x184477,
    gravity: 245,
    relief: 0.48,
    event: 'leviathan',
    line: 'shore2',
    chord: [-5, 2, 10],
    names: ['Listening hole', 'Frozen observatory', 'Glass organ'],
    samples: ['Cryonite', 'Resonance'],
    task: 'Thaw the receiver',
    log: [
      'A drill bit bends away from the water. Something below pushed back.',
      'Elara left a listening cup against the glass. It is still warm.',
      'The log calls this animal a city. Every light beneath the shelf is a passenger.',
    ],
  },
  {
    title: 'Kiln of stars',
    vehicle: 'Atlas',
    colour: 0xffae66,
    rock: 0x481e2a,
    gravity: 540,
    relief: 1.28,
    event: 'embers',
    line: 'shore3',
    chord: [-7, 0, 5],
    names: ['Ash gauge', 'Glassworks', 'Cooling tower'],
    samples: ['Titanium', 'Solarite'],
    task: 'Open the heat vents',
    log: [
      'The crew measured each eruption in loaves of bread baked.',
      'Every porthole on Survey One has been replaced with a blanket.',
      'Their ceramic heat shields came from these vents. A thumbprint survives in the glaze.',
    ],
  },
  {
    title: 'A minute early',
    vehicle: 'Atlas',
    colour: 0xffd77e,
    rock: 0x413143,
    gravity: 440,
    relief: 0.72,
    event: 'clock',
    line: 'shore4',
    chord: [-2, 5, 12],
    names: ['Counterweight', 'Dock nine', 'Tomorrow clock'],
    samples: ['Circuits', 'Titanium'],
    task: 'Synchronise the gears',
    log: [
      'A counterweight hangs above the clouds, heavier by exactly one passenger.',
      'A berth was booked here before its builder was born.',
      'Survey One recorded two arrivals for the same flight. One was only light.',
    ],
  },
  {
    title: 'A garden of wings',
    vehicle: 'Skimming',
    colour: 0x67ffe0,
    rock: 0x103554,
    gravity: 260,
    relief: 0.88,
    event: 'nursery',
    line: 'shore5',
    chord: [2, 9, 16],
    names: ['Spore well', 'Coral hatchery', 'Reef lantern'],
    samples: ['Cryonite', 'Solarite'],
    task: 'Guide the hatchlings',
    log: [
      'Each seed carries a tiny piece of sky in its shell.',
      'Someone threaded lights through the coral to teach the calves a safe route.',
      'One ray circled back for a weaker calf. The crew erased the straight line from their chart.',
    ],
  },
  {
    title: 'After the last shuttle',
    vehicle: 'Atlas',
    colour: 0xffbb86,
    rock: 0x553540,
    gravity: 455,
    relief: 1.05,
    event: 'beacon',
    line: 'shore6',
    chord: [-9, -2, 7],
    names: ['Torn airlock', 'Shelter six', 'Rescue mast'],
    samples: ['Titanium', 'Circuits'],
    task: 'Route a distress call',
    log: [
      'A row of small boots points towards the ridge.',
      'A paw print in the dust. Beside it, a fresh bowl of water.',
      'The oldest rule in the survey book reads “Count again.” A hidden shelter answers.',
    ],
  },
  {
    title: 'The singing moon',
    vehicle: 'Nomad',
    colour: 0xe9baff,
    rock: 0x352857,
    gravity: 105,
    relief: 1.24,
    event: 'choir',
    line: 'shore7',
    chord: [0, 7, 16],
    names: ['Tuning fork', 'Quiet chamber', 'Choir relay'],
    samples: ['Resonance', 'Cryonite'],
    task: 'Answer the choir',
    log: [
      'A vibration travels through the wheels. The next crystal answers a fifth above.',
      'The explorers turned their engines off here. In the silence, a third note.',
      'Fourteen voices in the stone. One of them is a child, singing out of tune.',
    ],
  },
  {
    title: 'Lights out',
    vehicle: 'Nomad',
    colour: 0xb8caff,
    rock: 0x252447,
    gravity: 315,
    relief: 1.1,
    event: 'windows',
    line: 'shore8',
    chord: [-4, 3, 8],
    names: ['Night gate', 'Shutter house', 'Secret quay'],
    samples: ['Solarite', 'Circuits'],
    task: 'Uncover the harbour',
    log: [
      'The gate has no sign. Its hinges are polished from use.',
      'A family has written the name of every ship on the shutters.',
      'The harbour lights are hooded from above. Only a pilot on the ground would know.',
    ],
  },
  {
    title: 'Loom of the sun',
    vehicle: 'Atlas',
    colour: 0xffcf72,
    rock: 0x493040,
    gravity: 490,
    relief: 0.66,
    event: 'sails',
    line: 'shore9',
    chord: [-2, 2, 9],
    names: ['Thread counter', 'Sail loft', 'Launch gantry'],
    samples: ['Titanium', 'Solarite'],
    task: 'Unfurl the sails',
    log: [
      'A spool holds a kilometre of sunlight-thin wire.',
      'The first sail pattern was drawn on the back of a passenger manifest.',
      'A hundred little sails open together. Each one can bring a family home.',
    ],
  },
  {
    title: 'The falling sky',
    vehicle: 'Nomad',
    colour: 0xbdb6ff,
    rock: 0x292041,
    gravity: 168,
    relief: 1.3,
    event: 'gravity',
    line: 'shore10',
    chord: [-12, -5, 2],
    names: ['Pendulum', 'Future track', 'Gravity engine'],
    samples: ['Circuits', 'Resonance'],
    task: 'Release the gravity locks',
    log: [
      'A plumb line points up. The surveyors used it to find the safest path.',
      'A projection of your trail arrives ahead of you. No dust has actually moved.',
      'For a moment, everything falls together. The log calls this weightlessness a gift.',
    ],
  },
  {
    title: 'Rain above the ruins',
    vehicle: 'Flight',
    colour: 0xffdf96,
    rock: 0x244444,
    gravity: 230,
    relief: 1.34,
    event: 'garden',
    line: 'shore11',
    chord: [4, 11, 18],
    names: ['Rain collector', 'Orchard vault', 'High aqueduct'],
    samples: ['Cryonite', 'Titanium'],
    task: 'Restore the orchard',
    log: [
      'A bronze bowl catches rain even as the city falls away beneath it.',
      'Fourteen packets of seeds. Each bears the same small handprint.',
      'The first gardeners left the water running for strangers. Today the branches flower again.',
    ],
  },
  {
    title: 'The second sunset',
    vehicle: 'Skimming',
    colour: 0xffc7e6,
    rock: 0x263967,
    gravity: 215,
    relief: 0.38,
    event: 'suns',
    line: 'shore12',
    chord: [0, 4, 11],
    names: ['Twin sundial', 'Silver laboratory', 'Memory prism'],
    samples: ['Resonance', 'Solarite'],
    task: 'Align the two reflections',
    log: [
      'The shadows on the dial belong to different days.',
      'Two computers signed the same log. One has crossed out the word “copy”.',
      'The second sun sinks into its own reflection. A voice in the prism says goodbye twice.',
    ],
  },
  {
    title: 'Cradle in the clouds',
    vehicle: 'Flight',
    colour: 0x89ffe6,
    rock: 0x144451,
    gravity: 152,
    relief: 1.46,
    event: 'migration',
    line: 'shore13',
    chord: [-5, 2, 11],
    names: ['Cloud anchor', 'Windbreak', 'Sanctuary'],
    samples: ['Cryonite', 'Resonance'],
    task: 'Open the migration path',
    log: [
      'A feather of shell, longer than the rover, floats on a column of warm air.',
      'Survey One spent a winter following a mother and her calf.',
      'The explorers turned the light away from the nursery. The youngest rays finally slept.',
    ],
  },
  {
    title: 'First morning',
    vehicle: 'Flight',
    colour: 0xffdc92,
    rock: 0x483448,
    gravity: 205,
    relief: 0.74,
    event: 'dawn',
    line: 'shore14',
    chord: [0, 7, 12],
    names: ['East window', 'Watch book', 'First lighthouse'],
    samples: ['Circuits', 'Titanium'],
    task: 'Relight the first lamp',
    log: [
      'The glass is scratched at the height of a child’s eyes.',
      'The last page holds a diagram of fourteen lamps, each facing the next.',
      'Fourteen beams come home. Somewhere in the light is the sound of the very first crossing.',
    ],
  },
];
