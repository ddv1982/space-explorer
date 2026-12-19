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
    echo: 'Tomorrow’s weather. The forecast is signed with ECHO’s serial number.',
    sight: 'Migration signal',
    encounter: 'The rays follow our engine note.',
  },
  {
    name: 'Under the glass',
    vista: 'ice',
    colour: 0x88e9ff,
    signal: 'Frozen observatory',
    echo: 'Under the ice, Elara whispers “We’ve already been here.”',
    sight: 'Glass bloom',
    encounter: 'A city wakes beneath the shelf. Its windows flash in threes.',
  },
  {
    name: 'The fireline',
    vista: 'ash',
    colour: 0xff7c39,
    signal: 'Ash runner',
    echo: 'The same weather report, before the ice swallowed it. A different ship is listed as lost.',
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
    sight: 'Nursery relay',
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
    sight: 'The matriarch’s call',
    encounter: 'The oldest ray answers with our own call sign.',
  },
  {
    name: 'The night side',
    vista: 'eclipse',
    colour: 0x9caaff,
    signal: 'Dark observatory',
    echo: 'The stars below us are windows.',
    sight: 'Hidden harbour',
    encounter: 'The missing convoy drifted past the Wardens with every window covered.',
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
    echo: 'A recording of Elara asking for a relief pilot. The timestamp keeps changing.',
    sight: 'Homebound convoy',
    encounter: 'The convoy rehearses the jump. Every pilot leaves room for one more ship.',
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
    sight: 'First song',
    encounter: 'It sings the first two notes. ECHO takes the third.',
  },
  {
    name: 'All wings',
    vista: 'fleet',
    colour: 0x60ffe3,
    signal: 'Kestrel',
    echo: '“See that light? That’s where we meet.”',
    sight: 'Vanguard',
    encounter: 'On every bridge, a volunteer signs the watch book.',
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
