import { BLOCKADE } from './blockade';
import { FOUNDRY } from './foundry';
import { VEIL } from './veil';

const suffixed = (line: typeof FOUNDRY, make: string) =>
  Object.fromEntries(Object.entries(line).map(([role, build]) => [`${role}-${make}`, build]));

/** Every hostile role in each of its three makes, by sheet file. */
export const HOSTILES: Record<string, (frame: number) => ReturnType<typeof FOUNDRY.fighter>> = {
  ...FOUNDRY,
  ...suffixed(BLOCKADE, 'blockade'),
  ...suffixed(VEIL, 'veil'),
};
