import { defineCampaign } from '../campaigns.ts';
import { ASTEROID_BELT_ALPHA_LEVEL } from './asteroidBeltAlpha.ts';
import { NEBULA_PASS_LEVEL } from './nebulaPass.ts';
import { ION_STORM_SECTOR_LEVEL } from './ionStormSector.ts';
import { WARZONE_CORRIDOR_LEVEL } from './warzoneCorridor.ts';
import { DEEP_SPACE_INFERNO_LEVEL } from './deepSpaceInferno.ts';

export const CORE_CAMPAIGN = defineCampaign({
  id: 'core',
  levels: [
    ASTEROID_BELT_ALPHA_LEVEL,
    NEBULA_PASS_LEVEL,
    ION_STORM_SECTOR_LEVEL,
    WARZONE_CORRIDOR_LEVEL,
    DEEP_SPACE_INFERNO_LEVEL,
  ],
});
