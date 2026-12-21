import { LEVELS } from '../src/config/levels/registry.ts';
import { campaignTables } from '../src/campaign.ts';

export const campaign = { levels: LEVELS, ...campaignTables };
export const campaignModules = {
  fleetCatalog: ['config/fleetCatalog', 'fleetCatalog'],
  story: ['config/story/catalog', 'story'],
  paths: ['config/flightPaths', 'SECTOR_PATHS'],
  sites: ['config/sites', 'EXPEDITION'],
  crossings: ['config/crossings', 'CROSSINGS'],
  planets: ['config/planetProfiles', 'PLANET_INTERMISSION_PROFILES'],
  shaders: ['config/shaders', 'shaders'],
  sounds: ['systems/audio/sfx/recipes', 'SFX'],
} satisfies Record<keyof typeof campaignTables, [string, string]>;

// Validate before hashing the exact bytes that Boot installs.
export function checkCampaign(data: typeof campaign) {
  const count = data.levels.length;
  if (
    !count ||
    ![
      data.paths,
      data.sites,
      data.crossings,
      data.planets,
      data.story.chapters,
      data.story.sightings,
      data.fleetCatalog.worlds,
    ].every((rows) => rows.length === count) ||
    !data.levels.every(({ music }) => music.stage && music.boss) ||
    !data.paths.every((path) => path.daylight.length === 3 && path.paths.length === 3 && path.crossing) ||
    !data.story.opening.length ||
    !data.fleetCatalog.sprites.length ||
    !data.shaders.hullLighting ||
    !data.shaders.atmosphere
  )
    throw new Error('Incomplete campaign catalogue');
}
