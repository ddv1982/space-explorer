import { surveyBit, surveysFound, hasSurvey } from './expedition';
import { createSeededRandom } from '../utils/seededRandom';

export interface Crossing {
  name: string;
  vista: 'aurora' | 'ice' | 'ash' | 'city' | 'reef' | 'wreck' | 'choir' | 'eclipse' | 'fleet' | 'home';
  colour: number;
  signal: string;
  echo: string;
  sight: string;
  encounter: string;
}

/** One quiet crossing per sector. Each has two optional close encounters. */
export const CROSSINGS: readonly Crossing[] = [
  {
    name: 'The northern lights',
    vista: 'aurora',
    colour: 0x5dffe1,
    signal: 'Survey launch',
    echo: 'The launch is transmitting tomorrow’s weather.',
    sight: 'Migrant pod',
    encounter: 'The rays follow our engine note.',
  },
  {
    name: 'Under the glass',
    vista: 'ice',
    colour: 0x88e9ff,
    signal: 'Frozen observatory',
    echo: 'Someone etched Kestrel’s heading into the ice.',
    sight: 'Glass bloom',
    encounter: 'A city wakes beneath the shelf.',
  },
  {
    name: 'The fireline',
    vista: 'ash',
    colour: 0xff7c39,
    signal: 'Ash runner',
    echo: 'The same distress call, six days older now.',
    sight: 'Solar sail',
    encounter: 'The sail catches a wind from Gearhaven.',
  },
  {
    name: 'City of hours',
    vista: 'city',
    colour: 0xffc470,
    signal: 'Clock tower',
    echo: 'Every clock stopped when Kestrel passed.',
    sight: 'The sleepers',
    encounter: 'A thousand empty docks light up in sequence.',
  },
  {
    name: 'Prism drift',
    vista: 'reef',
    colour: 0x72ffdb,
    signal: 'Crystalline ark',
    echo: 'The crystal holds an image of a living pilot.',
    sight: 'Reef nursery',
    encounter: 'Young rays are learning the long route home.',
  },
  {
    name: 'Through the flagship',
    vista: 'wreck',
    colour: 0xff9666,
    signal: 'Flight recorder',
    echo: 'The crew left together. Something sang them out.',
    sight: 'Last shuttle',
    encounter: 'A stranded shuttle joins our wake.',
  },
  {
    name: 'A choir of giants',
    vista: 'choir',
    colour: 0xc2a0ff,
    signal: 'Choir relay',
    echo: 'That harmony is a map of the eclipse.',
    sight: 'Matriarch',
    encounter: 'The oldest ray answers with our own call sign.',
  },
  {
    name: 'The night side',
    vista: 'eclipse',
    colour: 0x9caaff,
    signal: 'Dark observatory',
    echo: 'The stars below us are windows.',
    sight: 'Hidden harbour',
    encounter: 'The missing convoy was hiding in the shadow.',
  },
  {
    name: 'All ships home',
    vista: 'fleet',
    colour: 0xffb255,
    signal: 'Fleet command',
    echo: 'The fleet has been waiting for our signal.',
    sight: 'Lead escort',
    encounter: 'The escort turns to face the gravity well.',
  },
  {
    name: 'Beyond the Veil',
    vista: 'home',
    colour: 0x85eaff,
    signal: 'Kestrel',
    echo: '“You found us. We kept the gate open.”',
    sight: 'Homebound convoy',
    encounter: 'One by one, the lost ships make the jump.',
  },
  {
    name: 'Streets without gravity',
    vista: 'city',
    colour: 0xffae56,
    signal: 'High garden',
    echo: 'Rain still falls in the upper gardens.',
    sight: 'The bell tower',
    encounter: 'The bells are ringing in a city without air.',
  },
  {
    name: 'A voice under glass',
    vista: 'reef',
    colour: 0x96edff,
    signal: 'Broken shell',
    echo: 'Still warm. Something has just hatched.',
    sight: 'Newborn ray',
    encounter: 'It tries to sing along with our engines.',
  },
  {
    name: 'All wings',
    vista: 'fleet',
    colour: 0x60ffe3,
    signal: 'Kestrel',
    echo: '“See that light? That’s where we meet.”',
    sight: 'Vanguard',
    encounter: 'Every ship in the fleet has turned to face the star.',
  },
  {
    name: 'The first morning',
    vista: 'home',
    colour: 0xffdca3,
    signal: 'An open channel',
    echo: 'The children on Kestrel are counting the stars.',
    sight: 'Home waters',
    encounter: 'For the first time, no one is following us.',
  },
];

export const FLIGHT_SECONDS = 42;
export const ANOMALY_SECONDS = 18;
export function crossingPlan(seed: number, level: number) {
  const random = createSeededRandom(`uncharted-${seed}-${level}`);
  const side = random() < 0.5 ? 1 : -1;
  return [
    { start: 3, x: 0.5 + side * (0.21 + random() * 0.08), y: 0.39 + random() * 0.16 },
    { start: 16, x: 0.5 - side * (0.21 + random() * 0.08), y: 0.42 + random() * 0.14 },
    // The fold off the reef is always accessible. Other expeditions can find it early or late.
    ...(level === 5 || (level > 1 && level < CROSSINGS.length && random() < 0.18)
      ? [{ start: 28, x: 0.5 + side * 0.26, y: 0.48 }]
      : []),
  ];
}

export function ending(log: number) {
  if (CROSSINGS.some((_, i) => hasSurvey(log, surveyBit(i + 1, 2))))
    return 'Kestrel and the fleet return through the Silent Expanse.';
  if (surveysFound(log) >= 6) return 'The ships you guided bring Kestrel home in formation.';
  return 'The first sunrise finds us home.';
}
