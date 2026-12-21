import { chapters, opening, script, voices } from './chapters.ts';
import { recordings } from './recordings.ts';
import { surfaces } from '../surfaces.ts';
import { regions } from '../regions.ts';
import { trails } from '../trails.ts';

const crossing = {
  repeatHome: 'One more pass. The convoy will wait.',
  repeat: 'Another sweep. You can dock at any time.',
  lamp: 'The station answers. A new light on ',
  error: 'Unable to open the planet. Try again.',
  unavailable: 'Landing unavailable in this tab. You can still dock.',
  sites: surfaces.map(({ event }) => regions[event].slice(0, 3)),
  steer: 'Steer with WASD, arrows or drag',
  kestrel: 'Kestrel   /   “We can still reach them.”',
  clear: 'The guns have fallen silent. Explore at your own pace.',
  escape: 'Kestrel is clear of the gate.',
  resupply: 'Resupply complete. Returning to flight.',
  dock: 'Docking clamps ready. Welcome aboard.',
  sail: 'Slip between the solar sails.',
  bonus: 'Steer through the gaps for a bonus',
  resume: 'The passage opens again.',
  convoy: 'Kestrel is clear. The convoy is checking in.',
  fleet: 'Listen for the fleet or explore Solenne',
  fold: 'An artificial sun. No motion. No transmissions.',
  countdown: 'Uncharted region   ·   Returning in ',
  last: 'The last transport is through.',
  hangar: 'The hangar is open. Your crew is waiting.',
  company: 'Steer among the returning ships',
};

const log = {
  fold: 'Space falls silent. A star is burning inside the ring.',
  school: 'A child on Lark is counting every ship that comes through.',
  rollCall: 'Meridian leaves a gap in the roll call. Nobody talks over it.',
  rearGuard: 'The pilot you spared is flying behind the slowest transport.',
  engine: 'Her port engine skips a beat. Then it catches.',
  wake: 'Two engine trails. The second turns away from the gate.',
  lark: 'Small hands wave from the observation deck.',
  silence: 'A yellow mooring light still blinks. No answer on the school frequency.',
  recorder: 'The recorder key still opens the bridge. A map of the evacuation tunnels flickers to life.',
  repair: 'A new port engine. Veyra has painted your call sign on it.',
  station: 'Weather station restored. The port is guiding ships home.',
  lost: 'No reply. ECHO has kept a space in the convoy.',
  saved: 'The school ferry made it out of Bastion Fall.',
  repairHull: 'The crew you escorted at Mira Shoal repaired your hull.',
  rescued: 'Your cover gave her time to restart the port drive.',
  freed: 'Calves freed from their clamps · ',
  children: 'Lark brought the children home.',
  family: 'The rays followed their calves home.',
  veyra: 'Veyra returned on her own engines.',
  defector: 'You gave a patrol pilot a way out.',
};

const finales = {
  home: {
    title: 'Homecoming',
    reply: 'home',
    last: 'Every window in the harbour lights up.',
  },
  guardian: {
    title: 'The Guardian',
    reply: 'guardian',
    last: 'The next lost ship hears your voice.',
  },
  signal: {
    title: 'The Last Signal',
    reply: 'signal',
    last: 'For the first time, tomorrow is quiet.',
  },
  dawn: {
    title: 'Eternal Dawn',
    reply: 'dawn',
    last: 'Two worlds wake under the same dawn.',
  },
} as const;

const replies = [
  'Orison · Your beacon came through. We’re bringing the fleet in.',
  'Meridian · We can see your lights from orbit. We’re clear.',
  'Peregrine · We’re following your signal through the storm.',
  'Halcyon · We’ve got your signal. The ward is watching.',
  'Station online. The weather is clearing.',
];

const credits = [
  ['Space Explorer   /   Created by', 'Douwe de Vries'],
  ['Original score   /   Space Explorer', 'The Far Side of Dawn'],
  ['Built with Phaser and Three.js', 'Voices by ElevenLabs'],
  ['To the pilot who brought us home', 'Thank you for flying.'],
];

// Each of these is a second sighting. Keep the first encounter in the Journal.
const sightings = [
  'The swallow has a nest now. Two small beaks peek through the spray.',
  'The calf has caught up. Now she waits for her mother.',
  'Your kite circles the warm glass. Another shadow joins it.',
  'The swift still comes back to the same gear. This time there are two.',
  'The smallest light in the reef is leading the whole school.',
  'The little diver has found a new shelter under a parked wing.',
  'Three notes from a passing engine. Two pairs of wings finish the tune.',
  'The owl flies out of the eclipse with a smaller shadow at its side.',
  'A flash of gold. The skaters are racing the first ship out.',
  'The tern dives up. For a moment the sky is full of them.',
  'Where the glider shook out its wings, a forest is taking root.',
  'Two small fins turn towards the sunset. Their reflections get there first.',
  'The young ray banks. This time her mother follows.',
  'One last pair of wings keeps pace until the ships fade into the sun.',
];

const harbour = {
  aftermath: {
    reunited: 'Last time the school radio fell silent. This time everyone talks at once.',
    children: 'The children you brought out are teaching the pilot their song.',
    missing: 'Every night the teacher checks the radio before locking up.',
    towed: 'The crew you saved towed Veyra in. She’s helping them fix the tug.',
    halcyon: 'The patients you kept safe crowd the windows to watch you pass.',
    workshop: 'The crew you saved has a workshop now. Your name is over the door.',
    meridian: 'The ship that could only turn left draws a perfect circle to the right.',
    orison: 'The frigate you escorted is flying back for the next convoy.',
    wonder: 'The next survey crew follows your tracks all the way through.',
    ferry: 'A ferry comes in through the fog, guided by the light you repaired.',
    map: 'A new map hangs in the hangar. Your landing marks the first stop.',
    charts: 'Your survey made the new charts. Even the training flights come here now.',
    warning: 'Elara sends a warning six days back through the gate. You know the words.',
  },
  charts: {
    view: 'harbour',
    label: 'The long way home',
    text: 'Fourteen complete charts. The next ships can find their way home without a forecast.',
  },
  // Resolve only the details needed for a return shot at authoring time.
  // A resumed save may never have loaded the optional landing package.
  shores: surfaces.map(({ event, speciesFrame, chord, vehicle }) => {
    const { species, beat, name } = trails[event];
    return { event, speciesFrame, chord, species, beat, name, aquatic: vehicle === 'Skimming' };
  }),
} as const;

// Vite supplies this data in the same versioned asset as the level definitions.
export const story = {
  expeditions: {
    daily: 'Three sectors. Same ship and route for everyone. Changes at midnight UTC.',
    frontier: 'Two hull points repaired at each stop. Your last life ends the run.',
    plus: 'Launch with Surge Core under ionized skies. Face veterans and faster boss rotations.',
    locked: 'Bring Kestrel home in the campaign to unlock.',
    saves: 'Daily and Frontier are single runs. New Game+ uses manual saves. Your campaign autosave stays safe.',
  },
  chapters,
  opening,
  script,
  voices,
  recordings,
  log,
  crossing,
  finales,
  replies,
  credits,
  sightings,
  harbour,
};
