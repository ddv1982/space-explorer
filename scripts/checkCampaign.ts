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
  if (
    !Array.isArray(data?.levels) ||
    !data.levels.length ||
    ![data.paths, data.sites, data.crossings, data.planets].every(
      (rows) => Array.isArray(rows) && rows.length === data.levels.length
    ) ||
    !data.paths.every((path) => path?.daylight?.length === 3 && path.crossing) ||
    data.story?.chapters?.length !== data.levels.length ||
    !data.story?.opening?.length ||
    !data.fleetCatalog?.branches?.hp ||
    !data.fleetCatalog.commander?.vanguard ||
    !data.fleetCatalog.equipment?.Prism ||
    !data.fleetCatalog.sprites?.length ||
    data.fleetCatalog.worlds?.length !== data.levels.length ||
    !data.fleetCatalog.orbit?.tracks?.horizon?.entry ||
    !data.fleetCatalog.orbit.traffic?.ark ||
    !data.fleetCatalog.orbit.craft?.ark ||
    !data.fleetCatalog.orbit.structures?.yard ||
    !data.fleetCatalog.patrols?.wings ||
    !data.fleetCatalog.patrols.calls ||
    !data.fleetCatalog.fittings?.barrage ||
    !data.fleetCatalog.guns?.lance ||
    !data.fleetCatalog.standard ||
    !data.fleetCatalog.commanders?.length ||
    !data.fleetCatalog.hulls?.vanguard ||
    !data.fleetCatalog.upgrades?.length ||
    !data.fleetCatalog.slots?.length ||
    !data.fleetCatalog.resonances ||
    !data.fleetCatalog.echoes?.length ||
    !data.story.log?.fold ||
    !data.story.crossing?.clear ||
    !data.story.script ||
    !data.story.recordings ||
    !data.story.voices ||
    !data.shaders?.hullLighting ||
    !data.shaders.atmosphere ||
    !data.sounds?.playerShot ||
    !data.sounds.uiClick
  )
    throw new Error('Incomplete campaign catalogue');
}
