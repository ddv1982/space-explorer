import { chapters, opening, script, voices } from './chapters.ts';
import { recordings } from './recordings.ts';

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

// Vite supplies this data in the same versioned asset as the level definitions.
export const story = { chapters, opening, script, voices, recordings, log };
