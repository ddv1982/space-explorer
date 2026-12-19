import { LEVELS } from '../src/config/levels/registry.ts';
import { story } from '../src/config/story/catalog.ts';
import { fleetCatalog } from '../src/config/fleetCatalog.ts';
import { PLANET_INTERMISSION_PROFILES } from '../src/config/planetProfiles.ts';
import { shaders } from '../src/config/shaders.ts';
import { SFX } from '../src/systems/audio/sfx/recipes.ts';
import { SECTOR_PATHS } from '../src/config/flightPaths.ts';
import { EXPEDITION } from '../src/config/sites.ts';
import { CROSSINGS } from '../src/config/crossings.ts';

export const campaign = {
  levels: LEVELS,
  fleetCatalog,
  story,
  paths: SECTOR_PATHS,
  sites: EXPEDITION,
  crossings: CROSSINGS,
  shaders,
  sounds: SFX,
  planets: PLANET_INTERMISSION_PROFILES,
};

// Validate before hashing the exact bytes that Boot installs.
export function checkCampaign(data: typeof campaign) {
  const count = data.levels.length;
  if (
    !count ||
    ![data.paths, data.sites, data.crossings, data.planets, data.story.chapters, data.fleetCatalog.worlds].every(
      (rows) => rows.length === count
    ) ||
    !data.paths.every((path) => path.daylight.length === 3 && path.paths.length === 3 && path.crossing) ||
    !data.story.opening.length ||
    !data.fleetCatalog.sprites.length ||
    !data.shaders.hullLighting ||
    !data.shaders.atmosphere
  )
    throw new Error('Incomplete campaign catalogue');
}
