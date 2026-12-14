import { fleetCatalog } from './fleetCatalog';
import { createSeededRandom } from '@/utils/seededRandom';
import type { BossEntranceConfig } from './LevelsConfig';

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

  return { entrance: variant, echo: echo ? fleetCatalog.echoes[(number - 1) % fleetCatalog.echoes.length] : undefined };
}
