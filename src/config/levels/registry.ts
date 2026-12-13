import type { LevelConfig } from './types';
import { flattenCampaignLevels } from './campaigns';
import { CORE_CAMPAIGN } from './definitions/coreCampaign';
import { EXPANSION_CAMPAIGN } from './definitions/expansionCampaign';

import { VEIL_CAMPAIGN } from './definitions/veilCampaign';

const CAMPAIGN_SEQUENCE = [CORE_CAMPAIGN, EXPANSION_CAMPAIGN, VEIL_CAMPAIGN] as const;

// Canonical campaign ordering for runtime progression.
export const LEVELS: LevelConfig[] = flattenCampaignLevels(CAMPAIGN_SEQUENCE);
