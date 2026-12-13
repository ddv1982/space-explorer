export type UpgradeKey = 'hp' | 'damage' | 'fireRate' | 'shield' | 'turrets';

export interface PlayerUpgradeLevels {
  hp: number;
  damage: number;
  fireRate: number;
  shield: number;
  turrets: number;
}

type Tier = [clearedSector: number, credits: number];

interface UpgradeDef {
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

const UPGRADES: UpgradeDef[] = [
  {
    key: 'hp',
    name: 'HULL ARMOR',
    description: '+1 Max HP',
    standard: [
      [1, 500],
      [2, 900],
      [4, 1620],
      [6, 2916],
      [8, 5248],
    ],
    high: [
      [1, 500],
      [2, 4500],
      [5, 22500],
      [8, 65000],
      [11, 90000],
    ],
  },
  {
    key: 'damage',
    name: 'WEAPONS',
    description: '+1 Damage',
    standard: [
      [1, 800],
      [3, 1600],
      [5, 3200],
      [7, 6400],
    ],
    high: [
      [1, 5000],
      [3, 20000],
      [6, 59000],
      [10, 125000],
    ],
  },
  {
    key: 'fireRate',
    name: 'FIRE RATE',
    description: 'Faster shooting',
    standard: [
      [2, 600],
      [4, 960],
      [6, 1536],
      [8, 2457],
    ],
    high: [
      [2, 7000],
      [4, 26000],
      [8, 63000],
      [13, 105000],
    ],
    requires: ['damage', 1],
  },
  {
    key: 'shield',
    name: 'SHIELD',
    description: '+1 Shield each life',
    standard: [
      [3, 1000],
      [6, 2000],
      [9, 4000],
    ],
    high: [
      [3, 16000],
      [7, 56000],
      [12, 100000],
    ],
    requires: ['hp', 2],
  },
  {
    key: 'turrets',
    name: 'AEGIS PICKET',
    description: 'Edge turret mounts',
    standard: [
      [4, 1500],
      [6, 3000],
    ],
    high: [
      [4, 20000],
      [9, 74000],
    ],
    tierNames: ['PICKET INSTALLATION', 'PICKET OVERCLOCK'],
  },
];

export function getUpgradeByKey(key: UpgradeKey): UpgradeDef {
  const upgrade = UPGRADES.find((entry) => entry.key === key);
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
  high = false
): UpgradeEvaluation[] {
  return UPGRADES.map((upgrade) => {
    const currentLevel = upgrades[upgrade.key];
    const tiers = high ? upgrade.high : upgrade.standard;
    const [unlockSector, cost] = tiers[currentLevel] ?? [0, 0];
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
