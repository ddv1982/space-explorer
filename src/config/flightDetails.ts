import { createSeededRandom } from '@/utils/seededRandom';
import type { BossEntranceConfig } from './LevelsConfig';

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

/** Alternate survey records and approach angles use their own stream so scenery never moves a spawn. */
export function flightDetails(number: number, seed: number, plus: boolean, entrance?: BossEntranceConfig) {
  const approachSeed = createSeededRandom(`approach-${seed}-${number}`);
  const echo = plus || (seed !== 0 && approachSeed() < 0.23);
  const variant =
    entrance && seed
      ? {
          ...entrance,
          bank: entrance.bank * (0.85 + 0.3 * approachSeed()),
          bow: entrance.bow * (0.8 + 0.4 * approachSeed()),
        }
      : entrance;

  return { entrance: variant, echo: echo ? echoes[(number - 1) % echoes.length] : undefined };
}
