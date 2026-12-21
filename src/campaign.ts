import { fleetCatalog } from './config/fleetCatalog.ts';
import { story } from './config/story/catalog.ts';
import { SECTOR_PATHS } from './config/flightPaths.ts';
import { EXPEDITION } from './config/sites.ts';
import { CROSSINGS } from './config/crossings.ts';
import { shaders } from './config/shaders.ts';
import { SFX } from './systems/audio/sfx/recipes.ts';
import { PLANET_INTERMISSION_PROFILES } from './config/planetProfiles.ts';

// These are live containers. In production Vite supplies empty exports and
// Boot fills the same references before any scene consumes them.
export const campaignTables = {
  fleetCatalog,
  story,
  paths: SECTOR_PATHS,
  sites: EXPEDITION,
  crossings: CROSSINGS,
  shaders,
  sounds: SFX,
  planets: PLANET_INTERMISSION_PROFILES,
};
