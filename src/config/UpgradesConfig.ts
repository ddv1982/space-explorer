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

export type Branches = { [K in UpgradeKey]?: (typeof fleetCatalog.branches)[K][number]['id'] };
type Branch = NonNullable<Branches[UpgradeKey]>;

/** Frames of the `refits` sheet a pilot has bolted on. */
export function wornRefits(branches: Branches = {}) {
  return fleetCatalog.refitParts.flatMap(([key, id], frame) => (branches[key] === id ? [frame] : []));
}

export function readBranches(raw: unknown, levels: PlayerUpgradeLevels) {
  if (!raw || typeof raw !== 'object') return;
  const result: Branches = {};
  for (const { key, standard } of fleetCatalog.upgrades) {
    const id = (raw as Record<string, unknown>)[key];
    if (levels[key] === standard.length && fleetCatalog.branches[key].some((item) => item.id === id))
      Object.assign(result, { [key]: id });
  }
  return Object.keys(result).length ? result : undefined;
}

export interface UpgradeEvaluation {
  branch?: { selected?: Branch; name?: string };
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

// The bay alone offers specialisations. A capped rank stays capped for progression and old saves.
export function refitOptions(
  cleared: number,
  credits: number,
  levels: PlayerUpgradeLevels,
  tier: GameplayDifficultyTier,
  branches: Branches = {}
) {
  const offers = evaluateUpgrades(cleared, credits, levels, tier);
  for (const offer of offers) {
    if (offer.blockReason !== 'maxed') continue;
    const key = offer.upgrade.key;
    const current = fleetCatalog.branches[key].find((item) => item.id === branches[key]);
    offer.branch = { selected: current?.id, name: current?.name };
    offer.cost = current ? 0 : isVeteran(tier) ? 50000 : tier === 'normal' ? 18000 : 1800;
    offer.canPurchase = credits >= offer.cost;
    offer.blockReason = offer.canPurchase ? null : 'credits';
  }
  return offers;
}
