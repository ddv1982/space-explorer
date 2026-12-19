import type { LevelConfig } from './types';
import { flattenCampaignLevels } from './campaigns.ts';
import { CORE_CAMPAIGN } from './definitions/coreCampaign.ts';
import { EXPANSION_CAMPAIGN } from './definitions/expansionCampaign.ts';
import { VEIL_CAMPAIGN } from './definitions/veilCampaign.ts';

// Vite supplies this URL in release builds. Authoring and unit tests use the typed data directly.
export const campaignUrl: string | null = null;
const CAMPAIGN_SEQUENCE = [CORE_CAMPAIGN, EXPANSION_CAMPAIGN, VEIL_CAMPAIGN] as const;

// Canonical campaign ordering for runtime progression.
export const LEVELS: LevelConfig[] = flattenCampaignLevels(CAMPAIGN_SEQUENCE);
export const campaignIntegrity: string = '';
