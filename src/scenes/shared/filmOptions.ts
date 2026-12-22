import type { FilmOptions } from '@/films/cast';
import { hullTint } from '@/config/mastery';
import { getBackgroundMotion } from '@/config/motionSettings';
import { getShipHull } from '@/config/shipHulls';
import type { PlayerStateData } from '@/systems/PlayerState';

/** Every film flies the pilot's own ship and livery. */
export function filmOptions(
  { hull: id, voyage }: Pick<PlayerStateData, 'hull' | 'voyage'>,
  landing: FilmOptions['landing']
): FilmOptions {
  const hull = getShipHull(id);
  return {
    hull: hull.id,
    tint: hullTint(hull.id, voyage?.mode === 'plus'),
    engine: hull.id === 'vanguard' ? 0x22c4ff : hull.engineTint,
    still: getBackgroundMotion() !== 'glide',
    landing,
  };
}
