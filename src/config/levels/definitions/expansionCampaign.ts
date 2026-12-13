import { defineCampaign } from '../campaigns.ts';
import { WRECKFIELD_RUN_LEVEL } from './wreckfieldRun.ts';
import { GHOSTLIGHT_VEIL_LEVEL } from './ghostlightVeil.ts';
import { CROWN_OF_RINGS_LEVEL } from './crownOfRings.ts';
import { OBSIDIAN_MAW_LEVEL } from './obsidianMaw.ts';
import { TERMINUS_BLACK_LEVEL } from './terminusBlack.ts';

export const EXPANSION_CAMPAIGN = defineCampaign({
  id: 'expansion',
  levels: [WRECKFIELD_RUN_LEVEL, GHOSTLIGHT_VEIL_LEVEL, CROWN_OF_RINGS_LEVEL, OBSIDIAN_MAW_LEVEL, TERMINUS_BLACK_LEVEL],
});
