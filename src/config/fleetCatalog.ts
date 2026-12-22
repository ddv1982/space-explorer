import { orbit } from './fleet/orbit.ts';
import { REFIT_PARTS, branches, commander } from './fleet/refits.ts';
import { sprites } from './fleet/sprites.ts';
import { worlds } from './worlds.ts';
import { hulls } from './fleet/hulls.ts';
import { equipment, guns, standard, upgrades, slots, resonances } from './fleet/equipment.ts';
import { capitals, commanders, patrols } from './fleet/opposition.ts';

const echoes = [
  'Kestrel log • We heard our reply before we called.',
  'Kestrel log • The rays are following a star chart.',
  'Kestrel log • The gate records every ship it loses.',
  'Kestrel log • Someone lit a runway on the dark side.',
  'Kestrel log • Our hull picked up a song from the reef.',
  'Kestrel log • The carriers were empty before the battle.',
  'Kestrel log • Three notes. Veyra knows the rest.',
  'Kestrel log • The shadow has its own sunrise.',
  'Kestrel log • Each foundry is building a single feather.',
  'Kestrel log • We crossed the same star twice.',
  'Kestrel log • The Crown cracked from the inside.',
  'Kestrel log • One of those reflections waved back.',
  'Kestrel log • The calves know a way through the sails.',
  'Kestrel log • The last signal was a welcome.',
];

// Like the level table, these authoring modules are evaluated once by Vite.
// Boot populates this object before any scene or save reads the roster.
export const fleetCatalog = {
  branches,
  commander,
  refitParts: REFIT_PARTS,
  equipment,
  sprites,
  worlds,
  orbit,
  patrols,
  capitals,
  commanders,
  guns,
  standard,
  hulls,
  slots,
  resonances,
  upgrades,
  echoes,
};
