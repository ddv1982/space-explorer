import type { EnemyType, WaveFormation } from './LevelsConfig';

// Seconds of travel. During a flyby, placed formations take the place of ambient spawns.
// Scripted section waves and hazards keep running, even if the ship never goes near the landmark.
function flyby(
  start: number,
  name: string,
  discovery: string,
  patrol?: [type: EnemyType, formation: WaveFormation, lane: number, count: number]
) {
  return { start, name, discovery, patrol };
}
export type Flyby = ReturnType<typeof flyby>;
export const FLYBY_SECONDS = 5;

export const EXPEDITION = [
  {
    log: 'A distress call from the lost survey ship Kestrel. Its wake leads to Mira Shoal.',
    sites: [
      flyby(6, 'Silent dock', 'The distress call is six days old.'),
      flyby(23, 'Ice trail', 'Drive plasma is trapped inside the ice.', ['scout', 'column', 5, 3]),
      flyby(64, 'Kestrel wake', 'A second ship followed Kestrel out.'),
    ],
  },
  {
    log: 'The call repeats in the tides. One echo carries ash from Cinderreach.',
    sites: [
      flyby(5, 'Tide gauge', 'The tide rises whenever the gate opens.', ['scout', 'pincer', 3, 4]),
      flyby(24, 'Mirror pool', 'A reflected ship has no crew aboard.', ['dodger', 'line', 1, 3]),
      flyby(40, 'Ash plume', 'These grains match Cinderreach basalt.', ['scout', 'column', 3, 4]),
    ],
  },
  {
    log: 'A flight recorder in the ash keeps time with Gearhaven.',
    sites: [
      flyby(8, 'Safe channel', 'The storm goes quiet between two pulses.'),
      flyby(23, 'Cinder cone', 'A ship is sheltering inside the caldera.', ['diver', 'vee', 5, 3]),
      flyby(47, 'Black box', 'The recorder ticks in Gearhaven time.', ['swarm', 'ring', 3, 6]),
    ],
  },
  {
    log: 'Kestrel opened a gate here. Coral dust on the teeth came from Korra Vale.',
    sites: [
      flyby(9, 'Pendulum', 'The moon loses a second every orbit.'),
      flyby(26, 'Dead gear', 'There is coral inside the gearbox.', ['lancer', 'column', 1, 2]),
      flyby(56, 'Lock teeth', 'The gate last opened for a rescue fleet.', ['fighter', 'echelon', 6, 4]),
    ],
  },
  {
    log: 'The reef grew around a courier drone. Its last delivery was to Bastion Fall.',
    sites: [
      flyby(7, 'Coral gate', 'The reef is growing toward the stars.'),
      flyby(28, 'Brood spiral', 'The spiral is a nursery, warm at its core.', ['splitter', 'column', 5, 2]),
      flyby(54, 'Drone husk', 'The drone carried medicine to Bastion.', ['swarm', 'ring', 2, 5]),
    ],
  },
  {
    log: 'Bastion evacuated before impact. A choir on Vesper Nine guided the survivors.',
    sites: [
      flyby(9, 'Escape pod', 'The pod was launched empty as a decoy.', ['fighter', 'echelon', 6, 3]),
      flyby(31, 'Hull breach', 'Every airlock opened from the inside.'),
      flyby(57, 'Rescue band', 'Vesper Nine is calling the lifeboats.', ['bomber', 'column', 1, 2]),
    ],
  },
  {
    log: 'The choir is a map sung in three parts. The last note falls in Umbral Rook’s shadow.',
    sites: [
      flyby(7, 'First voice', 'The low note is a distance.', ['scout', 'pincer', 3, 4]),
      flyby(31, 'Counterpoint', 'The harmony gives a bearing.', ['lancer', 'line', 5, 2]),
      flyby(48, 'Last note', 'Three notes make a map through the eclipse.', ['scout', 'pincer', 3, 4]),
    ],
  },
  {
    log: 'The convoy slipped through the eclipse. Its transponders are inside Hive Lathe.',
    sites: [
      flyby(9, 'Shadow line', 'The missing convoy is in the moon’s shadow.', ['fighter', 'column', 6, 3]),
      flyby(29, 'Convoy wake', 'The ships cut their drives together.'),
      flyby(53, 'Transponder', 'The same ID is moving on two frequencies.'),
    ],
  },
  {
    log: 'The hive copied every ship’s call but one. Kestrel is still transmitting from Omega Spire.',
    sites: [
      flyby(10, 'Outer cell', 'The hive stores voices in the walls.'),
      flyby(31, 'Empty shell', 'Our own call comes back a second early.', ['swarm', 'wall', 3, 18]),
      flyby(53, 'Foundry', 'Only the signal from Omega Spire is live.'),
    ],
  },
  {
    log: 'Kestrel was holding the gate for the fleet. We brought the last ship home.',
    sites: [
      flyby(6, 'Event horizon', 'The gate is drawing power from a ship.', ['swarm', 'echelon', 6, 4]),
      flyby(40, 'Flight deck', 'The last log is signed by Kestrel’s pilot.'),
      flyby(70, 'Home vector', 'The fleet has a clear path home.', ['fighter', 'pincer', 3, 4]),
    ],
  },
  {
    log: 'The capital broke apart to seal a breach. Two suns still shine through it.',
    sites: [
      flyby(8, 'Falling library', 'The last book is a map of the sea.'),
      flyby(36, 'Crown mint', 'These coins show two suns.', ['gunship', 'pincer', 2, 2]),
      flyby(71, 'Palace keel', 'A distress call is coming from the mirror.'),
    ],
  },
  {
    log: 'Our reflection led us to a nursery. The ships ahead are carrying harpoons.',
    sites: [
      flyby(6, 'The second dawn', 'The second sun rises eight seconds late.'),
      flyby(32, 'Empty cabin', 'It is our cockpit, down to the scratches.', ['dodger', 'braid', 3, 4]),
      flyby(67, 'A low note', 'The ocean is answering a call from orbit.'),
    ],
  },
  {
    log: 'The migration follows an old current. At its source, someone has caged a star.',
    sites: [
      flyby(7, 'Feeding ground', 'The youngest rays follow the blue plankton.'),
      flyby(39, 'Rusting barb', 'The harpoons bear the mark of the Architect.'),
      flyby(74, 'Deep chorus', 'An adult answers from beyond the veil.'),
    ],
  },
  {
    log: 'The gate was built to keep the Architect in. The newborn star is free.',
    sites: [
      flyby(8, 'Sun sail', 'The sails were folded against the light.'),
      flyby(38, 'Flight recorder', 'The machine learned to fly by watching us.', ['fighter', 'pincer', 3, 4]),
      flyby(77, 'The first window', 'Kestrel is waiting on the other side.'),
    ],
  },
];

// Keep the original JSON numbers. JS bitwise operators truncate the 42 discovery flags to 32 bits.
export const MAX_SURVEYS = 2 ** (EXPEDITION.length * 3) - 1;
export function surveyBit(level: number, index: number): number {
  return 2 ** ((level - 1) * 3 + index);
}
export function hasSurvey(mask: number, bit: number) {
  return Math.floor(mask / bit) % 2 === 1;
}
export function surveysFound(mask: number): number {
  let count = 0;
  for (let n = mask; n > 0; n = Math.floor(n / 2)) count += n % 2;
  return count;
}
