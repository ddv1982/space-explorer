import { signals, type Signal } from './recognition.ts';
import type { Surface } from './surfaces';

type TrailAction =
  | 'cross'
  | 'sweep'
  | 'stop'
  | 'drift'
  | 'boost'
  | 'climb'
  | 'descend'
  | 'listen'
  | 'note'
  | 'day'
  | 'dusk'
  | 'night'
  | 'dawn';
type EchoMove = [
  action: 'boost' | 'drift' | 'stop' | 'cruise' | 'reverse' | 'climb' | 'descend' | 'night' | 'dusk' | 'dawn',
  clue: string,
];
export type Trail = {
  signal?: Signal;
  // Horizontal centre of the painted feature while traversing its wonder.
  focus?: number;
  arrival: string;
  reveal: [action: TrailAction | 'cruise', invitation: string];
  echo: [EchoMove, EchoMove];
  name: string;
  span: [number, number];
  habitat: number;
  path: 'bridge' | 'cave' | 'channel' | 'inversion' | 'sky';
  steps: [offset: number, action: TrailAction, clue: string][];
  // Road elevations with smooth approaches. Damping reduces the local
  // hills underneath a shelf without moving the seeded flats or pads.
  shelves: [start: number, top: number, end: number, foot: number, height: number, damping?: number][];
  // Render bounds below and above zero, including any moving surface.
  range: [number, number];
  // Sculpted rises use the same longitude and height units as the road.
  crests: [centre: number, rise: number, halfSpan: number][];
  beat: number; // Wing or fin cycles per second
  relics: [number, number, number];
  // A journal illustration need not be a building on the road.
  landmark?: 0 | 1 | 2;
  memory: string;
  species: string;
  encounter: 'curious' | 'timid' | 'musical' | 'playful' | 'protective' | 'nocturnal' | 'migratory' | 'ancient';
  fragment: string;
  spectacle: string;
  secret: string;
  behaviour: string;
};

export const trails: Record<Surface['event'], Trail> = {
  shoal: {
    signal: signals.shoal,
    arrival: 'Follow the swallows through the falls. Stop by the amber crystal to hear the ferryman.',
    reveal: ['drift', 'Coast over the singing sand'],
    echo: [
      ['boost', 'Drive with Boost to ring the ferry bell.'],
      ['drift', 'Release drive and Boost. Coast for the reply.'],
    ],
    name: 'Veil of glass',
    span: [2000, 5300],
    habitat: -900,
    path: 'cave',
    steps: [
      [-940, 'cross', 'Drive through the falls. Boost to jump the ridge.'],
      [0, 'stop', 'Park beside the amber crystal and listen for the bell.'],
      [0, 'listen', 'Answer the bell to light the valley.'],
    ],
    range: [130, 280],
    shelves: [[1010, 2350, 4500, 5760, 195]],
    crests: [
      [1840, 27, 278],
      [2730, 40, 107],
      [4620, 34, 105],
      [5330, 19, 255],
      [9300, 42, 118],
      [14200, 39, 110],
    ],
    beat: 1.7,
    relics: [1, 5, 0],
    landmark: 2,
    memory: 'The ferryman rang once for each boat still out at sea. The crystals have kept the last note alive.',
    species: 'Mist swallow',
    encounter: 'curious',
    fragment: 'At first we thought the bell was a buoy. Then it rang six days before the tide.',
    spectacle: 'The falls catch the aurora',
    secret: 'The ferryman tucked his bell beneath the singing sand.',
    behaviour: 'The flock nests on the dry side of falling water.',
  },
  leviathan: {
    arrival: 'Let go of thrust and Boost to ride the mother’s wave. Brake and watch the calf catch up.',
    reveal: ['cruise', 'Match the calf at cruising speed'],
    echo: [
      ['cruise', 'Skim at cruising speed to follow the calf.'],
      ['stop', 'Brake to a stop and listen beneath the ice.'],
    ],
    name: 'Breathing ice',
    span: [9430, 12800],
    habitat: 2460,
    path: 'channel',
    steps: [
      [-315, 'drift', 'Let go of thrust and Boost to ride the crest.'],
      [320, 'stop', 'Brake and let the calf catch up.'],
    ],
    range: [130, 186],
    shelves: [[6250, 6900, 7350, 7950, 170]],
    crests: [
      [2010, 17, 156],
      [10100, 23, 180],
      [11100, 28, 185],
      [12280, 19, 167],
    ],
    beat: 0.42,
    relics: [3, 1, 6],
    memory: 'The ice sings with two pulses. A mother is teaching her calf the way to open water.',
    species: 'Shelf glider',
    encounter: 'protective',
    fragment: 'A calf swam ahead of us. Its mother followed a light beneath the shelf.',
    spectacle: 'The family surfaces',
    secret: 'Listen for the heartbeat of the youngest calves.',
    behaviour: 'A warm wake beneath the ice betrays the glider before its fins appear.',
  },
  embers: {
    arrival: 'Skip across the vents or brake to cool the glass. Watch for old tyre prints.',
    reveal: ['boost', 'Boost past the hot glass'],
    echo: [
      ['boost', 'Race the lava with Boost.'],
      ['stop', 'Brake to cool the glass and read the kiln ledger.'],
    ],
    name: 'Obsidian run',
    span: [1700, 4750],
    habitat: 10050,
    path: 'cave',
    steps: [
      [-380, 'stop', 'Hold Brake at the blue glint to cool the glass.'],
      [325, 'boost', 'Follow the rising ash. Boost across the hot glass.'],
      [610, 'sweep', 'Coast, brake or sweep to trace the convoy in the glass.'],
    ],
    range: [380, 128],
    shelves: [
      [800, 2800, 4170, 6100, -354],
      [700, 1900, 5420, 6100, 0, 0.87],
    ],
    crests: [
      [2150, 55, 115],
      [3310, 42, 118],
      [4120, 48, 124],
      [9870, 47, 122],
      [14100, 52, 124],
    ],
    beat: 1.3,
    relics: [0, 1, 7],
    landmark: 2,
    memory: 'A road of volcanic glass preserves the wheel marks of the last foundry crew.',
    species: 'Cinder kite',
    encounter: 'timid',
    fragment: 'Six days in the ash, and a footprint of glass. My own boot. I had not stepped out yet.',
    spectacle: 'Stars over the caldera',
    secret: 'Look where the evacuation convoy crossed the glass.',
    behaviour: 'It circles where the rising ash is warmest, folding its wings before each eruption.',
  },
  clock: {
    focus: 0.52,
    arrival: 'Park on one end of the bridge to raise the railway. Reverse to tip the balance.',
    reveal: ['stop', 'Stop beside the light in the floating docks'],
    echo: [
      ['cruise', 'Drive at cruising speed to wind the clock.'],
      ['reverse', 'Drive back the other way to recover the lost minute.'],
    ],
    name: 'The escapement',
    span: [1730, 4920],
    habitat: -1360,
    path: 'bridge',
    steps: [
      [-580, 'stop', 'Stop on the counterweight to raise the rail.'],
      [0, 'boost', 'Boost over the centre of the balance bridge.'],
      [240, 'listen', 'Sound the brass signal for the train.'],
    ],
    range: [130, 270],
    shelves: [
      [990, 1670, 4980, 5660, 0, 0.8],
      [1100, 1640, 5010, 5550, 84],
      [1780, 2270, 4380, 4870, 84],
      [2650, 3090, 3560, 4000, 84],
    ],
    crests: [
      [2260, 41, 108],
      [5430, 45, 113],
      [10350, 40, 120],
      [13600, 46, 127],
    ],
    beat: 1.85,
    relics: [7, 1, 8],
    landmark: 2,
    memory: 'The engineer answers your signal with a light. Six days on, she still keeps two timetables.',
    species: 'Brass swift',
    encounter: 'playful',
    fragment: 'Every clock in the city lost the same minute. Only the ship kept time.',
    spectacle: 'The city strikes one',
    secret: 'Follow the missing minute to a stopped clock.',
    behaviour: 'It returns to the same gear every twelfth revolution.',
  },
  nursery: {
    arrival: 'Speed draws the lantern rays out. Coast to let the smallest one lead.',
    reveal: ['drift', 'Coast with the hatchling'],
    echo: [
      ['drift', 'Build speed, then coast with the hatchling.'],
      ['boost', 'Lead it to open water with Boost.'],
    ],
    name: 'Nursery lights',
    span: [2170, 5030],
    habitat: 10320,
    path: 'channel',
    steps: [
      [-300, 'drift', 'Let go of thrust and Boost to follow the ray.'],
      [290, 'stop', 'Stop under the last lantern.'],
    ],
    range: [206, 152],
    shelves: [[1250, 2730, 4160, 5640, -151, 0.65]],
    crests: [
      [2110, 14, 180],
      [2880, 22, 141],
      [4640, 18, 151],
      [10100, 20, 180],
    ],
    beat: 0.64,
    relics: [3, 10, 11],
    memory: 'One by one the lanterns open. Their light is the colour of the hatchlings’ wings.',
    species: 'Lantern ray',
    encounter: 'migratory',
    fragment: 'The garden remembers us. The same seed blooms wherever we touch down.',
    spectacle: 'The lantern forest flowers',
    secret: 'The nursery opens a corridor for the smallest ray.',
    behaviour: 'A parent dims its light to let the smallest hatchling lead.',
  },
  beacon: {
    signal: signals.beacon,
    arrival: 'Ride the moving dune. Brake to hold it still and see what the wind uncovers.',
    reveal: ['dusk', 'Set Dusk for the roll call'],
    echo: [
      ['cruise', 'Drive at cruising speed to tune the rescue mast.'],
      ['dusk', 'Set the clock to dusk for the school roll call.'],
    ],
    name: 'Buried quarter',
    span: [9450, 12910],
    habitat: 2850,
    path: 'cave',
    steps: [
      [-310, 'sweep', 'Coast or sweep to uncover the railway.'],
      [0, 'stop', 'Stop at the railway shelter to light its window.'],
    ],
    range: [206, 224],
    shelves: [[9050, 10650, 11340, 12930, -172, 0.73]],
    crests: [
      [2010, 46, 120],
      [5540, 42, 116],
      [10340, 50, 128],
      [12200, 48, 124],
    ],
    beat: 1.04,
    relics: [5, 1, 0],
    landmark: 1,
    memory: 'The station lights the school shelter. At the window, a paper star for every passenger on the train.',
    species: 'Sand diver',
    encounter: 'timid',
    fragment: 'A child drew our return route in the dust. She said we taught it to her tomorrow.',
    spectacle: 'The buried district wakes',
    secret: 'The children’s drawings are still inside the canyon.',
    behaviour: 'It shelters under the hull when the dust rises.',
  },
  choir: {
    focus: 0.533,
    arrival: 'Play the crystals with your wheels. The ridge remembers each note.',
    reveal: ['boost', 'Boost over the singing ridge'],
    echo: [
      ['drift', 'Drive, then coast to sound the first note.'],
      ['stop', 'Stop and listen for the missing note.'],
    ],
    name: 'Cathedral of sound',
    span: [1640, 4800],
    habitat: 10000,
    path: 'cave',
    steps: [
      [-300, 'note', 'Sound the low crystal on the left.'],
      [300, 'note', 'Answer with the high crystal on the right.'],
      [0, 'note', 'Return to the middle crystal.'],
    ],
    range: [130, 270],
    shelves: [
      [1310, 1760, 4830, 5390, 76, 0.78],
      [1950, 2440, 4160, 4610, 76],
      [2590, 3060, 3620, 4050, 76],
    ],
    crests: [
      [2520, 16, 155],
      [3900, 17, 162],
      [9580, 16, 160],
    ],
    beat: 2.42,
    relics: [3, 5, 6],
    landmark: 2,
    memory: 'A tuning fork for every lost ship. The one engraved Kestrel is still humming.',
    species: 'Tuning moth',
    encounter: 'musical',
    fragment: 'We played three notes. The echo finished a song no one had written.',
    spectacle: 'The ridge answers',
    secret: 'Wait for the note that does not come from the cave.',
    behaviour: 'Its wings vibrate in sympathy with the crystal nearest the ground.',
  },
  windows: {
    focus: 0.5,
    arrival: 'Cruise in the last sunlight to float over the rooftops and see the windows light up.',
    reveal: ['night', 'Try Night at the lantern stair'],
    echo: [
      ['cruise', 'Drive at cruising speed to follow the ferries.'],
      ['night', 'Set Night to light the lantern stair.'],
    ],
    name: 'The long eclipse',
    span: [14150, 16900],
    habitat: -1230,
    path: 'bridge',
    steps: [
      [-220, 'dusk', 'Set the clock to dusk in the shadow.'],
      [315, 'listen', 'Answer the lantern signal to guide the ferry.'],
    ],
    range: [130, 240],
    shelves: [[13090, 14850, 15320, 17330, 181, 0.52]],
    crests: [
      [2340, 38, 120],
      [9260, 43, 113],
      [14590, 40, 126],
      [16340, 35, 110],
    ],
    beat: 0.78,
    relics: [2, 1, 5],
    memory: 'The whole waterfront lights up. The windows are signals from a night ferry.',
    species: 'Penumbra owl',
    encounter: 'nocturnal',
    fragment: 'I saw a second ship crossing the shadow, answering our call sign.',
    spectacle: 'A thousand windows',
    secret: 'Look for lamps that once guided ferries up the stairs.',
    behaviour: 'It navigates by the last sliver of sunlight around the moon.',
  },
  sails: {
    focus: 0.49,
    arrival: 'Turn the mirror to send sunlight along the golden ribs to the sail.',
    reveal: ['day', 'Set Day above the last loom'],
    echo: [
      ['cruise', 'Drive steadily without Boost to unfurl the sail.'],
      ['boost', 'Catch the solar wind with Boost.'],
    ],
    name: 'Sailmaker’s reach',
    span: [1890, 5370],
    habitat: 9860,
    path: 'bridge',
    steps: [
      [-430, 'day', 'Set Day to charge the first solar mirror.'],
      [0, 'sweep', 'Stop or sweep to turn the solar mirror.'],
      [210, 'stop', 'Brake alongside the sail to catch the light.'],
    ],
    range: [130, 216],
    shelves: [[1460, 3100, 4150, 5510, 157, 0.68]],
    crests: [
      [2330, 51, 127],
      [4300, 43, 119],
      [9500, 42, 124],
      [14100, 52, 123],
    ],
    beat: 2.15,
    relics: [7, 1, 9],
    memory: 'Sunlight fills the gold sail. The seams trace a chart of the whole system.',
    species: 'Golden skater',
    encounter: 'playful',
    fragment: 'The sail carried a map of fourteen lamps. Someone had left the last one blank.',
    spectacle: 'Sails fill with sunlight',
    secret: 'Read the signatures on the last unfinished sail.',
    behaviour: 'Thin metallic scales turn with the sun like tiny mirrors.',
  },
  gravity: {
    arrival: 'Follow the terns. When the dust rises, keep steering as usual. The wheels will find the ceiling.',
    reveal: ['stop', 'Stop beneath the rising dust'],
    echo: [
      ['boost', 'Break free of the anchor with Boost.'],
      ['reverse', 'Drive in the opposite direction to turn the tide.'],
    ],
    name: 'The hanging city',
    span: [6560, 11440],
    habitat: -890,
    path: 'inversion',
    steps: [
      [-695, 'boost', 'Boost along the underside of the ridge.'],
      [695, 'stop', 'Brake under the inverted keystone.'],
    ],
    range: [130, 128],
    shelves: [[7540, 8510, 9490, 10510, -47, 0.68]],
    crests: [
      [2220, 22, 127],
      [9870, 24, 135],
      [10620, 21, 130],
    ],
    beat: 1.35,
    relics: [8, 1, 2],
    memory: 'The lamps above the road are kitchen windows. A child has drawn the stars on the floor.',
    species: 'Inversion tern',
    encounter: 'ancient',
    fragment: 'The compass points home, even upside down. There is a name scratched underneath it.',
    spectacle: 'The mountain lets go',
    secret: 'Dust falls upwards around the oldest anchor.',
    behaviour: 'It dives up into the stone and falls back into the sky.',
  },
  garden: {
    signal: signals.garden,
    arrival: 'Ride the spray up the falls. Dive through the quiet centre to find the orchard roots.',
    reveal: ['climb', 'Climb above the orchard'],
    echo: [
      ['climb', 'Climb above the old orchard.'],
      ['descend', 'Dive below the falls to find the seeds.'],
    ],
    name: 'Houses in the rain',
    span: [1810, 5380],
    habitat: 9990,
    path: 'sky',
    steps: [
      [-350, 'climb', 'Climb into the rising spray.'],
      [0, 'descend', 'Dive behind the first waterfall.'],
      [390, 'climb', 'Rise through the second curtain into the garden.'],
    ],
    range: [130, 285],
    shelves: [
      [1200, 2200, 5070, 5670, 70, 0.71],
      [2720, 3350, 4700, 5310, 75],
      [3630, 4030, 4430, 4950, 75],
    ],
    crests: [
      [2580, 38, 210],
      [3650, -26, 230],
      [4810, 54, 208],
      [9450, 36, 200],
    ],
    beat: 0.32,
    relics: [5, 10, 5],
    memory: 'The falls split around floating gardens. A gardener waves from a bridge of roots.',
    species: 'Petal glider',
    encounter: 'curious',
    fragment: 'Kestrel. That was the name. The ship was still in the yard when we left.',
    spectacle: 'The gardens rise',
    secret: 'A single packet of seeds survived the flood.',
    behaviour: 'It carries the seeds of an entire forest between the floating islands.',
  },
  suns: {
    arrival: 'Set Dusk to ride the twin tide. Look in the trough beside the crest for the observatory.',
    reveal: ['dusk', 'Set Dusk on the twin-sun coast'],
    echo: [
      ['drift', 'Build speed, then coast to still your reflection.'],
      ['dusk', 'Set Dusk to align the two suns.'],
    ],
    name: 'Between sunsets',
    span: [13830, 16650],
    habitat: 2510,
    path: 'channel',
    steps: [
      [-250, 'dusk', 'Find the red reflection at dusk.'],
      [320, 'boost', 'Ride the bright crest with Boost.'],
      [80, 'sweep', 'Stop or sweep where the reflections meet.'],
    ],
    range: [190, 152],
    shelves: [[13400, 14500, 15900, 17000, -84, 1]],
    crests: [
      [2270, 27, 176],
      [9550, 28, 190],
      [14350, 38, 188],
      [14970, 31, 168],
      [15610, 32, 186],
      [16160, 44, 208],
    ],
    beat: 0.94,
    relics: [8, 1, 6],
    memory: 'Both suns meet in still water. A submerged observatory opens its shutters.',
    species: 'Mirror fin',
    encounter: 'nocturnal',
    fragment: 'Two sunsets, one reflection. I could see your cockpit through the glass.',
    spectacle: 'The suns touch the water',
    secret: 'Watch where the twin reflections meet.',
    behaviour: 'Its reflection turns a fraction of a second before it does.',
  },
  migration: {
    arrival: 'Coast in the calf’s slipstream. Dip below the pod and watch the adults bank.',
    reveal: ['drift', 'Glide with the calf'],
    echo: [
      ['climb', 'Climb to meet the youngest calf.'],
      ['drift', 'Release thrust while moving to join its slipstream.'],
    ],
    name: 'The long flight',
    span: [9380, 12670],
    habitat: 1760,
    path: 'sky',
    steps: [
      [-310, 'climb', 'Climb above the calf to join its family.'],
      [0, 'drift', 'Let go of thrust and Boost to join the calf.'],
      [330, 'descend', 'Guide the calf down to the nursery.'],
    ],
    range: [310, 150],
    shelves: [[9000, 10400, 10850, 11650, -240, 0.77]],
    crests: [
      [2100, 36, 200],
      [9940, 35, 198],
      [10930, 48, 252],
      [12330, -28, 209],
    ],
    beat: 0.4,
    relics: [0, 5, 11],
    memory: 'The calf leaves your wing and finds its mother. The whole pod banks to let you through.',
    species: 'Cloud ray',
    encounter: 'protective',
    fragment: 'I called out a warning. A voice answered from six days in the future.',
    spectacle: 'The great migration',
    secret: 'A young calf knows a passage through the storm.',
    behaviour: 'Young calves learn their routes by flying in the wake of a larger shadow.',
  },
  dawn: {
    focus: 0.617,
    arrival: 'Climb into the sunrise. Listen for the harbours you helped.',
    reveal: ['descend', 'Descend towards the keeper’s window'],
    echo: [
      ['descend', 'Dive to find the keeper’s window.'],
      ['dawn', 'Set Dawn to answer the first light.'],
    ],
    name: 'All the way home',
    span: [1990, 4840],
    habitat: 9810,
    path: 'sky',
    steps: [
      [-250, 'climb', 'Climb towards the dawn light.'],
      [260, 'dawn', 'Set Dawn to answer the lighthouse.'],
      [525, 'sweep', 'Dive or sweep to retrieve the flight recorder.'],
    ],
    range: [310, 128],
    shelves: [[1450, 3030, 3960, 5170, -265, 0.64]],
    crests: [
      [2530, 44, 267],
      [3530, 26, 212],
      [4400, 53, 249],
      [9760, 50, 248],
    ],
    beat: 1.12,
    relics: [5, 8, 0],
    memory: 'The keeper flashes a reply. For once the signal is exactly on time.',
    species: 'Dawn messenger',
    encounter: 'ancient',
    fragment: 'It was your voice. You had already flown the route I was trying to show you.',
    spectacle: 'The keeper answers',
    secret: 'The keeper watched the whole journey through one window.',
    behaviour: 'It follows the first departing ship until its light is lost in the sun.',
  },
};

// Baseline and footprint in each 320 px atlas cell, excluding transparent margins.
export const bounds = [
  [294, 194],
  [267, 298],
  [288, 307],
  [285, 216],
  [277, 240],
  [290, 278],
  [294, 235],
  [294, 274],
  [295, 235],
  [296, 221],
  [297, 236],
  [297, 198],
];

export const vents = [
  [251, 94],
  [246, 74],
  [248, 121],
];

export const clockFaces = [
  [0, 260, 94, 44],
  [1, 257, 105, 14],
  [1, 54, 80, 20],
  [1, 426, 88, 14],
  [2, 251, 65, 21],
];
export const skyCounts: Partial<Record<Surface['event'], number>> = {
  suns: 0,
  clock: 0,
  windows: 0,
  dawn: 0,
  sails: 0,
  gravity: 12,
};
