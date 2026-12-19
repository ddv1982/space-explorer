import { createSeededRandom } from '../utils/seededRandom.ts';
import { shoreMusic, type ShoreCue } from './shoreMusic.ts';
import type { Line } from './story/chapters';

const coast = 'Boost, then release both thrust and boost to coast.';
export const vehicles = {
  Nomad: { skill: 'Freewheel', speed: 144, lift: 0, acceleration: 330, skillHint: coast },
  Skimming: { skill: 'Wave rider', speed: 184, lift: 19, acceleration: 245, skillHint: coast },
  Flight: {
    skill: 'Low pass',
    speed: 168,
    lift: 50,
    acceleration: 285,
    skillHint: 'Boost low, then release to glide.',
  },
  Atlas: {
    skill: 'Controlled stop',
    speed: 123,
    lift: 0,
    acceleration: 455,
    skillHint: 'Boost, then brake to a complete stop.',
  },
};

export const minerals = {
  Cryonite: 'Coolant · stronger brakes',
  Solarite: 'Capacitors · faster boost',
  Titanium: 'Light chassis · better traction',
  Resonance: 'Optics · wider scan range',
  Circuits: 'Navigation · higher cruise speed',
};

export type Mineral = keyof typeof minerals;
// Emission colour, spread and spacing between crystal branches.
export const veins: Record<Mineral, [number, number, number]> = {
  Cryonite: [0x9feaff, 82, 3],
  Solarite: [0xffc86b, 61, 2],
  Titanium: [0xcae0ff, 66, 6],
  Resonance: [0xd6a4ff, 92, 4],
  Circuits: [0x76ffc9, 70, 2],
};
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
  history: string;
  vehicle: Vehicle;
  colour: number;
  rock: number;
  gravity: number;
  grip: number;
  relief: number;
  event: Phenomenon;
  music: ShoreCue;
  strata: ReturnType<typeof strata>;
  speciesFrame: { frameWidth: number; frameHeight: number };
  dial?: readonly [string, string];
  switches?: readonly string[];
  line: Line;
  /** A three-note chord and the expedition's tuning order, from low to high. */
  chord: [number, number, number];
  names: [string, string, string];
  clues: [string, string, string];
  samples: [Mineral, Mineral];
  log: [string, string, string];
  reply: Line;
  front: { name: string; result: string };
}

// The survey follows the first lighthouse crew. Each stop can be read independently.
const worlds: Omit<Surface, 'grip' | 'music' | 'speciesFrame' | 'strata'>[] = [
  {
    title: 'The whistling shore',
    history: 'Long before the gate opened, ferry crews found their way home by the whistle of sand beneath the falls.',
    vehicle: 'Nomad',
    colour: 0x79ffdb,
    rock: 0x163948,
    gravity: 365,
    relief: 0.6,
    event: 'shoal',
    front: {
      name: 'The drowned lamp',
      result: 'The lighthouse shines up through the shallows. Every ferry on the coast turns towards it.',
    },
    line: 'shore1',
    reply: 'reply1',
    chord: [0, 7, 14],
    names: ['Salt antenna', 'Tidal station', 'North light'],
    samples: ['Circuits', 'Resonance'],
    clues: [
      'Follow the shore where the sand starts to sing.',
      'Cross the fjord below the curtain of water.',
      'Look for the green lamp on the crystal shore.',
    ],
    log: [
      'A shell is wired into the antenna. Even on a still day it hums.',
      'Survey One left fourteen empty spaces in its logbook. The first is full of sand.',
      'The first explorers lit the shallows so the night ferries could cross. The fish still remember.',
    ],
  },
  {
    title: 'Through the blue',
    history: 'The first observatory drilled through a kilometre of ice. Something on the other side tapped back.',
    vehicle: 'Skimming',
    colour: 0x89eaff,
    rock: 0x184477,
    gravity: 245,
    relief: 0.48,
    event: 'leviathan',
    front: {
      name: 'Below the white ice',
      result: 'A rescue lane opens in the ice. There are lights moving underneath us.',
    },
    line: 'shore2',
    reply: 'reply2',
    chord: [-5, 2, 9],
    names: ['Listening hole', 'Elara’s cup', 'Glass organ'],
    samples: ['Cryonite', 'Resonance'],
    clues: [
      'Skim the ice above the drowned city.',
      'Follow the shelf beneath the eye of the storm.',
      'Trace the blue light under the ice at the sanctuary.',
    ],
    log: [
      'A drill bit bends away from the water. Something below pushed back.',
      'Elara left a listening cup against the glass. It is still warm.',
      'The log calls this animal a city. Every light beneath the shelf is a passenger.',
    ],
  },
  {
    title: 'Kiln of stars',
    history:
      'The glassworkers fired the first heat shields here. On cold nights they kept the kilns burning for the whole valley.',
    vehicle: 'Atlas',
    colour: 0xffae66,
    rock: 0x481e2a,
    gravity: 540,
    relief: 1.28,
    event: 'embers',
    front: {
      name: 'The glass furnace',
      result: 'The lava cools into black glass. Across the valley, a foundry lights its first furnace.',
    },
    line: 'shore3',
    reply: 'reply3',
    chord: [-7, 0, 5],
    names: ['Ash gauge', 'Glassworks', 'Cooling tower'],
    samples: ['Titanium', 'Solarite'],
    clues: [
      'Follow the dark ground between the lava flows.',
      'Drive along the rim above the glow of the kilns.',
      'Pass the tower against the furnace glow.',
    ],
    log: [
      'The crew measured each eruption in loaves of bread baked.',
      'Every porthole on Survey One has been replaced with a blanket.',
      'Their ceramic heat shields came from these vents. A thumbprint survives in the glaze.',
    ],
  },
  {
    title: 'A minute early',
    history: 'When the harbour clocks began to disagree, the dockhands started keeping two timetables for every ship.',
    vehicle: 'Atlas',
    colour: 0xffd77e,
    rock: 0x413143,
    gravity: 440,
    relief: 0.72,
    event: 'clock',
    front: {
      name: 'Borrowed noon',
      result: 'For the first time in six days the docks strike together. A berth opens.',
    },
    line: 'shore4',
    reply: 'reply4',
    chord: [-2, 5, 12],
    names: ['Counterweight', 'Dock nine', 'Tomorrow clock'],
    samples: ['Circuits', 'Titanium'],
    clues: [
      'Follow the road below the great wheel.',
      'Cross the banks beneath the harbour clocks.',
      'Pass the brass clock on the floating docks.',
    ],
    log: [
      'A counterweight hangs above the clouds, heavier by exactly one passenger.',
      'A berth was booked here before its builder was born.',
      'Survey One recorded two arrivals for the same flight. One was only light.',
    ],
  },
  {
    title: 'A garden of wings',
    history: 'Generations of keepers threaded lanterns through the reef so the smallest rays could follow the tide.',
    vehicle: 'Skimming',
    colour: 0x67ffe0,
    rock: 0x103554,
    gravity: 260,
    relief: 0.88,
    event: 'nursery',
    front: {
      name: 'The slowest light',
      result: 'A little light winds back through the reef. The slowest hatchling leads the way.',
    },
    line: 'shore5',
    reply: 'reply5',
    chord: [2, 8, 15],
    names: ['Spore well', 'Coral hatchery', 'Reef lantern'],
    samples: ['Cryonite', 'Solarite'],
    clues: [
      'Skim the reflections of the lantern trees.',
      'Follow the coral through the shallows.',
      'Glide over the light where the young rays gather.',
    ],
    log: [
      'Each seed carries a tiny piece of sky in its shell.',
      'Someone threaded lights through the coral to teach the calves a safe route.',
      'One ray circled back for a weaker calf. The crew erased the straight line from their chart.',
    ],
  },
  {
    title: 'After the last shuttle',
    history: 'After the last shuttle left, the school kept its radio on. One voice still calls the roll at dusk.',
    vehicle: 'Atlas',
    colour: 0xffbb86,
    rock: 0x553540,
    gravity: 455,
    relief: 1.05,
    event: 'beacon',
    front: {
      name: 'The school frequency',
      result: 'A child has drawn a star for every bunk in the shelter.',
    },
    line: 'shore6',
    reply: 'reply6',
    chord: [-9, -2, 7],
    names: ['Torn airlock', 'Shelter six', 'Rescue mast'],
    samples: ['Titanium', 'Circuits'],
    clues: [
      'Drive past the wrecks at the edge of the sand.',
      'Look for the low roof in the buried settlement.',
      'Follow the canyon floor beneath the cliffs.',
    ],
    log: [
      'A row of small boots points towards the ridge.',
      'A paw print in the dust. Beside it, a fresh bowl of water.',
      'The oldest rule in the survey book reads “Count again.” A hidden shelter answers.',
    ],
  },
  {
    title: 'The singing moon',
    history: 'Survey One came to chart the ridge. A week later the crew sent home a piece of music.',
    vehicle: 'Nomad',
    colour: 0xe9baff,
    rock: 0x352857,
    gravity: 105,
    relief: 1.24,
    event: 'choir',
    front: {
      name: 'A fifteenth voice',
      result: 'The two ridges sing together. A hidden observatory answers in the rest between notes.',
    },
    line: 'shore7',
    reply: 'reply7',
    chord: [0, 7, 15],
    names: ['Tuning fork', 'Quiet chamber', 'Choir relay'],
    samples: ['Resonance', 'Cryonite'],
    clues: [
      'Follow the first echoes across the valley floor.',
      'Pass the pale glow in the singing caves.',
      'Cross the ridge by the crystal spires.',
    ],
    log: [
      'A vibration travels through the wheels. The next crystal answers a fifth above.',
      'The explorers turned their engines off here. In the silence, a third note.',
      'Fourteen voices in the stone. One of them is a child, singing out of tune.',
    ],
  },
  {
    title: 'Lights out',
    history:
      'During the blockade, families turned their lamps away from orbit. The ferries could still see them from below.',
    vehicle: 'Nomad',
    colour: 0xb8caff,
    rock: 0x252447,
    gravity: 315,
    relief: 1.1,
    event: 'windows',
    front: {
      name: 'The night shift',
      result: 'Windows light up street by street. A ferry crosses the harbour.',
    },
    line: 'shore8',
    reply: 'reply8',
    chord: [-5, 2, 7],
    names: ['Night gate', 'Shutter house', 'Secret quay'],
    samples: ['Solarite', 'Circuits'],
    clues: [
      'Follow the road below the city in shadow.',
      'Pass the lights along the harbour wall.',
      'Trace the shore under the cathedral windows.',
    ],
    log: [
      'The gate has no sign. Its hinges are polished from use.',
      'A family has written the name of every ship on the shutters.',
      'The harbour lights are hooded from above. Only a pilot on the ground would know.',
    ],
  },
  {
    title: 'Loom of the sun',
    history: 'The first solar sail was stitched here from blankets. Its pattern still hangs beside the looms.',
    vehicle: 'Atlas',
    colour: 0xffcf72,
    rock: 0x493040,
    gravity: 490,
    relief: 0.66,
    event: 'sails',
    front: {
      name: 'A sail for the fleet',
      result: 'A gold sail unfolds over the factory. One more ship will make the crossing.',
    },
    line: 'shore9',
    reply: 'reply9',
    chord: [-2, 1, 8],
    names: ['Thread counter', 'Sail loft', 'Launch gantry'],
    samples: ['Titanium', 'Solarite'],
    clues: [
      'Start below the first bank of golden sails.',
      'Cross the valley between the collectors.',
      'Follow the old launch road through the ruins.',
    ],
    log: [
      'A spool holds a kilometre of sunlight-thin wire.',
      'The first sail pattern was drawn on the back of a passenger manifest.',
      'A hundred little sails open together. Each one can bring a family home.',
    ],
  },
  {
    title: 'The falling sky',
    history:
      'The surveyors built their road along a seam in gravity. Their earliest maps have a horizon on both edges.',
    vehicle: 'Nomad',
    colour: 0xbdb6ff,
    rock: 0x292041,
    gravity: 168,
    relief: 1.3,
    event: 'gravity',
    front: {
      name: 'The loose arch',
      result: 'The arch hangs together. A second shadow passes through it six days early.',
    },
    line: 'shore10',
    reply: 'reply10',
    chord: [-12, -5, 2],
    names: ['Pendulum', 'Future track', 'Gravity engine'],
    samples: ['Circuits', 'Resonance'],
    clues: [
      'Follow the valley floor below the floating rock.',
      'Follow the ceiling road through the hanging city.',
      'Cross the broken skyline beyond the gravity field.',
    ],
    log: [
      'A plumb line points up. The surveyors used it to find the safest path.',
      'A projection of your trail arrives ahead of you. No dust has actually moved.',
      'For a moment, everything falls together. The log calls this weightlessness a gift.',
    ],
  },
  {
    title: 'Rain above the ruins',
    history: 'The city fell away beneath the orchards. Behind the falls, the gardeners kept the water running.',
    vehicle: 'Flight',
    colour: 0xffdf96,
    rock: 0x244444,
    gravity: 230,
    relief: 1.34,
    event: 'garden',
    front: {
      name: 'Behind the falls',
      result: 'The curtain parts. Houses cling to the back of the waterfall, their shutters opening to the sun.',
    },
    line: 'shore11',
    reply: 'reply11',
    chord: [3, 10, 17],
    names: ['Rain collector', 'Orchard vault', 'High aqueduct'],
    samples: ['Cryonite', 'Titanium'],
    clues: [
      'Fly beside the first hanging gardens.',
      'Follow the mist along the waterfall city.',
      'Fly across the flooded gardens beyond the city.',
    ],
    log: [
      'A bronze bowl catches rain even as the city falls away beneath it.',
      'Fourteen packets of seeds. Each bears the same small handprint.',
      'The first gardeners left the water running for strangers. Today the branches flower again.',
    ],
  },
  {
    title: 'The second sunset',
    history: 'Two suns set over the same ocean. The first expedition returned with two memories of that evening.',
    vehicle: 'Skimming',
    colour: 0xffc7e6,
    rock: 0x263967,
    gravity: 215,
    relief: 0.38,
    event: 'suns',
    front: {
      name: 'Reflected voices',
      result: 'Two voices finish the same sentence. Only the one beside you remembers the journey.',
    },
    line: 'shore12',
    reply: 'reply12',
    chord: [0, 4, 11],
    names: ['Twin sundial', 'Silver laboratory', 'Memory prism'],
    samples: ['Resonance', 'Solarite'],
    clues: [
      'Follow the twin reflections on the open water.',
      'Skim the channel between the crystal islands.',
      'Follow the coast under both suns.',
    ],
    log: [
      'The shadows on the dial belong to different days.',
      'Two computers signed the same log. One has crossed out the word “copy”.',
      'The second sun sinks into its own reflection. A voice in the prism says goodbye twice.',
    ],
  },
  {
    title: 'Cradle in the clouds',
    history:
      'The lighthouse once split the migration in two. A keeper followed a calf through the clouds to find out why.',
    vehicle: 'Flight',
    colour: 0x89ffe6,
    rock: 0x144451,
    gravity: 152,
    relief: 1.46,
    event: 'migration',
    front: {
      name: 'Slipstream',
      result: 'The adult rolls to reveal a sheltered route through the clouds.',
    },
    line: 'shore13',
    reply: 'reply13',
    chord: [-5, 2, 10],
    names: ['Cloud anchor', 'Windbreak', 'Sanctuary'],
    samples: ['Cryonite', 'Resonance'],
    clues: [
      'Glide along the edge of the nursery clouds.',
      'Fly with the current along the migration route.',
      'Pass above the clouds where the calves sleep.',
    ],
    log: [
      'A feather of shell, longer than the rover, floats on a column of warm air.',
      'Survey One spent a winter following a mother and her calf.',
      'The explorers turned the light away from the nursery. The youngest rays finally slept.',
    ],
  },
  {
    title: 'First morning',
    history: 'The first keeper lit a single window at dawn. Across fourteen worlds, someone was watching.',
    vehicle: 'Flight',
    colour: 0xffdc92,
    rock: 0x483448,
    gravity: 205,
    relief: 0.74,
    event: 'dawn',
    front: {
      name: 'The first answer',
      result: 'Light runs all the way back to Lumen Gate.',
    },
    line: 'shore14',
    reply: 'reply14',
    chord: [0, 7, 12],
    names: ['East window', 'Watch book', 'Chorus of lamps'],
    samples: ['Circuits', 'Titanium'],
    clues: [
      'Fly past the dawn glow below the lighthouse.',
      'Follow the light across the temple terraces.',
      'Trace the sunrise along the floor of Dawn valley.',
    ],
    log: [
      'The glass is scratched at the height of a child’s eyes.',
      'The last page holds a diagram of fourteen lamps, each facing the next.',
      'Fourteen beams come home. Somewhere in the light is the sound of the very first crossing.',
    ],
  },
];

const sundials = {
  leviathan: ['The listening dish catches the first crack of thaw.', 'Dawn'],
  clock: ['All the dock clocks have stopped at noon.', 'Day'],
  windows: ['The harbour opens when the last light fades.', 'Night'],
  suns: ['Catch the moment the two suns set together.', 'Dusk'],
  dawn: ['Recreate the moment the first lamp went dark.', 'Dawn'],
} as const;
const circuits = {
  embers: ['Vent', 'Kiln', 'Coolant'],
  beacon: ['Shelter', 'Relay', 'Orbit'],
  sails: ['Spool', 'Loom', 'Sail'],
  gravity: ['Mass', 'Field', 'Lift'],
  garden: ['Spring', 'Canal', 'Roots'],
} as const;

// One shared stone in the destinations catalogue. Index the cut faces
// into the local cliff palette when the terrain is first constructed.
export const outcrop = (() => {
  const strata = [5, 4, 3, 1];
  const vertices = [],
    uv = [],
    indices = [],
    bands = [];
  const sides = 8;
  const rand = createSeededRandom('boulder');
  for (let row = 0; row < 4; row++)
    for (let i = 0; i < sides; i++) {
      const a = (2 * Math.PI * i) / sides;
      const r = [0.65, 0.96, 0.78, 0.42][row] * (0.8 + rand() * 0.36);
      vertices.push(Math.cos(a) * r, row * 0.44 - 0.38 + rand() * 0.19, Math.sin(a) * r);
      uv.push((Math.cos(a) * r + 1) * 0.5, 0.9 - row * 0.23);
      bands.push(strata[row]);
      const a0 = row * sides + i,
        b = row * sides + ((i + 1) % sides);
      if (row > 0) indices.push(a0 - sides, a0, b, b, b - sides, a0 - sides);
      if (row === 3 && i >= 1 && i < sides - 1) indices.push(24, b, a0);
    }
  return { vertices, uv, indices, bands };
})();

function strata(surface: Pick<Surface, 'event' | 'colour' | 'rock'>) {
  // Blend the local bedrock with the mineral colour at build time.
  const blend = (a: number, b: number, t: number) => {
    const channel = (shift: number) => Math.round(((a >> shift) & 255) * (1 - t) + ((b >> shift) & 255) * t);
    return (channel(16) << 16) | (channel(8) << 8) | channel(0);
  };
  const accent = blend(surface.rock, surface.colour, 0.51);
  const track = blend(0xe4d8c6, accent, 0.37),
    shoulder = blend(track, accent, 0.63);
  const rim = blend(accent, surface.rock, 0.09),
    bank = blend(accent, surface.rock, 0.36);
  const cliff = blend(accent, surface.rock, 0.56),
    stone = blend(cliff, 0x101c27, 0.4),
    deep = blend(stone, 0x02091b, 0.62);
  // Negative materials coat solid ground. The two skimmers use the
  // same channel for the tide and plankton variants of SurfaceRock.
  const material: Partial<Record<Phenomenon, number>> = {
    beacon: -1,
    embers: -2,
    shoal: -3,
    nursery: -1,
    leviathan: 1,
  };
  // From the contact strip out to the deep cliff. The eighth colour
  // is a seam of exposed rock interrupting the bank and the cliff.
  const base = {
    palette: [track, shoulder, rim, bank, cliff, stone, deep],
    grain: 25,
    cuts: 0,
    pitch: 0,
    normal: 0.56,
    spread: 1,
    rise: 1,
    gaps: -1,
  };
  const beds: Partial<Record<Phenomenon, typeof base>> = {
    beacon: {
      palette: [0xffdda4, 0xf9b471, 0xd78049, 0xad4f32, 0x743c36, 0x49303c, 0x1f182d, 0xf29954],
      grain: 9,
      cuts: 23,
      pitch: 0.058,
      normal: 0.19,
      spread: 1.8,
      rise: 0.39,
      gaps: 0.62,
    },
    shoal: {
      palette: [0xc1dbce, 0x8dbbaa, 0x417469, 0x1d4855, 0x213457, 0x162643, 0x091830, 0x60b5bd],
      grain: 34,
      cuts: 61,
      pitch: -0.023,
      normal: 0.41,
      spread: 0.84,
      rise: 1.2,
      gaps: -0.32,
    },
    garden: {
      palette: [0xffecb2, 0xd7b66b, 0x939345, 0x45623c, 0x274448, 0x1c313d, 0x0d1a2c, 0x74c9dc],
      grain: 17,
      cuts: 36,
      pitch: 0.034,
      normal: 0.28,
      spread: 1.48,
      rise: 0.58,
      gaps: 0.18,
    },
  };
  return {
    material: material[surface.event] ?? 0,
    wet: ['shoal', 'garden', 'choir'].includes(surface.event),
    ...(beds[surface.event] ?? base),
  };
}

export const surfaces: readonly Surface[] = worlds.map((world) => ({
  ...world,
  grip:
    world.vehicle === 'Skimming'
      ? world.event === 'leviathan'
        ? 0.47
        : 0.56
      : world.event === 'embers' || world.event === 'beacon'
        ? 0.84
        : world.event === 'shoal' || world.event === 'garden'
          ? 0.93
          : 1,
  music: shoreMusic[world.event],
  strata: strata(world),
  // These three escorts pass close to the camera. The baker uses the same dimensions.
  speciesFrame: ['migration', 'leviathan', 'nursery'].includes(world.event)
    ? { frameWidth: 336, frameHeight: 210 }
    : { frameWidth: 256, frameHeight: 160 },
  dial: sundials[world.event as keyof typeof sundials],
  switches: circuits[world.event as keyof typeof circuits],
}));
