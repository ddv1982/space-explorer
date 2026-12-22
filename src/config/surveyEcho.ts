import { fleetCatalog } from './fleetCatalog';
import { createSeededRandom } from '@/utils/seededRandom';

/** An alternate survey record. It has its own random stream, so finding one never moves a spawn. */
export function surveyEcho(number: number, seed: number, plus: boolean) {
  const heard = plus || (seed !== 0 && createSeededRandom(`approach-${seed}-${number}`)() < 0.23);
  return heard ? fleetCatalog.echoes[(number - 1) % fleetCatalog.echoes.length] : undefined;
}
