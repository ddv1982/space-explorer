import { isVeteran, type GameplayDifficultyTier } from './gameplayDifficulty';
import { fleetCatalog } from './fleetCatalog';
export type UpgradeKey = 'hp' | 'damage' | 'fireRate' | 'shield' | 'turrets';

export interface PlayerUpgradeLevels {
  hp: number;
  damage: number;
  fireRate: number;
  shield: number;
  turrets: number;
}

type Tier = [clearedSector: number, credits: number];

export interface UpgradeDef {
  key: UpgradeKey;
  name: string;
  description: string;
  standard: Tier[];
  high: Tier[];
  requires?: [UpgradeKey, number];
  tierNames?: readonly string[];
}

type UpgradeBlockReason = 'maxed' | 'locked' | 'progression' | 'credits' | null;

export interface UpgradeEvaluation {
  upgrade: UpgradeDef;
  currentLevel: number;
  cost: number;
  unlockSector: number;
  canPurchase: boolean;
  blockReason: UpgradeBlockReason;
  unlockReason: string | null;
}

export function getUpgradeByKey(key: UpgradeKey): UpgradeDef {
  const upgrade = fleetCatalog.upgrades.find((entry) => entry.key === key);
  if (!upgrade) {
    throw new Error(`Unknown upgrade: ${key}`);
  }

  return upgrade;
}

/** Clamp an untrusted persisted upgrade tier to its authored configuration. */
export function normalizeUpgradeLevel(key: UpgradeKey, value: unknown, fallback = 0): number {
  const finiteValue = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  return Math.min(getUpgradeByKey(key).standard.length, Math.max(0, Math.floor(finiteValue)));
}

export function getUpgradeProgressionLimit(upgrade: UpgradeDef, cleared: number, high = false): number {
  return (high ? upgrade.high : upgrade.standard).filter(([sector]) => sector <= cleared).length;
}

export function evaluateUpgrades(
  cleared: number,
  credits: number,
  upgrades: PlayerUpgradeLevels,
  tier: GameplayDifficultyTier = 'normal'
): UpgradeEvaluation[] {
  const high = isVeteran(tier);
  return fleetCatalog.upgrades.map((upgrade) => {
    const currentLevel = upgrades[upgrade.key];
    const tiers = high ? upgrade.high : upgrade.standard;
    const [unlockSector, price] = tiers[currentLevel] ?? [0, 0];
    const cost =
      tier === 'normal' && unlockSector > 1 ? Math.round((price + upgrade.high[currentLevel][1]) / 200) * 100 : price;
    const needs = upgrade.requires;
    let unlockReason = null;
    if (cleared < tiers[0][0]) unlockReason = `Clear sector ${tiers[0][0]}`;
    else if (needs && upgrades[needs[0]] < needs[1]) unlockReason = `${getUpgradeByKey(needs[0]).name} ${needs[1]}`;

    let blockReason: UpgradeBlockReason = null;
    if (currentLevel >= tiers.length) blockReason = 'maxed';
    else if (unlockReason) blockReason = 'locked';
    else if (cleared < unlockSector) blockReason = 'progression';
    else if (credits < cost) blockReason = 'credits';

    return {
      upgrade,
      currentLevel,
      cost,
      unlockSector,
      unlockReason,
      blockReason,
      canPurchase: blockReason === null,
    };
  });
}
