import type { Mineral } from '../surfaces';
import type {
  MainGunProfile,
  MainGunId,
  ShipSystemSlotDef,
  SupportSystemId,
  LateSystemId,
  SystemResonance,
} from '../shipSystems';
import type { UpgradeDef } from '../UpgradesConfig';
export const resonances: Record<SupportSystemId, Record<LateSystemId, SystemResonance>> = {
  magnet: {
    overdrive: { name: 'SIPHON DRIVE', description: 'Pickups trigger a 1.5 s rapid-fire burst.' },
    bulwark: { name: 'SALVAGE PLATE', description: 'Every 4 pulled pickups restores +1 shield.' },
    salvager: { name: 'SCAVENGER FLUX', description: 'Pulled pickups restore +12% gun charge.' },
  },
  surgeCore: {
    overdrive: { name: 'SLIPSTREAM', description: 'Grazing extends your kill chain and boosts surge charge.' },
    bulwark: { name: 'AEGIS PULSE', description: 'Shield hits clear a wider radius as surge builds.' },
    salvager: { name: 'PHASE ECHO', description: 'Surge pulses deploy a free Spectre decoy.' },
  },
  wingman: {
    overdrive: { name: 'SYNC VOLLEY', description: 'At ×3 chain or higher, Wingman fires every volley.' },
    bulwark: { name: 'AEGIS WING', description: 'Wingman intercepts an incoming shot every 5 s.' },
    salvager: { name: 'GHOST WING', description: 'Deploying a decoy fires a 3-bolt flanking salvo.' },
  },
};

export const slots: readonly ShipSystemSlotDef[] = [
  {
    slot: 'support',
    title: 'SUPPORT SYSTEM',
    shortTitle: 'SUPPORT',
    offeredAfterLevel: 3,
    options: [
      { id: 'magnet', name: 'MAGNET', description: 'Pickups drift toward your ship.' },
      {
        id: 'surgeCore',
        name: 'SURGE CORE',
        description: 'Close calls charge the surge faster and it reaches further.',
      },
      { id: 'wingman', name: 'WINGMAN', description: 'A drone at your side adds a shot to every other volley.' },
    ],
  },
  {
    slot: 'late',
    title: 'COMBAT DOCTRINE',
    shortTitle: 'DOCTRINE',
    offeredAfterLevel: 6,
    options: [
      {
        id: 'overdrive',
        name: 'INTERCEPTOR',
        description: 'Chains speed up fire. Graze to offset slower recharge.',
      },
      {
        id: 'bulwark',
        name: 'DREADNOUGHT',
        description: 'Shield bursts clear shots. Rebuild a shield for 50% charge.',
      },
      {
        id: 'salvager',
        name: 'SPECTRE',
        description: 'Aces drop twice. Grazing casts a decoy for 10% charge.',
      },
    ],
  },
];

export const upgrades: UpgradeDef[] = [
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

export const standard: MainGunProfile = {
  name: 'STANDARD',
  look: 'bolt',
  cooldownScale: 1,
  spreadDegrees: [0],
  pierce: false,
  seekDegreesPerSecond: 0,
};

/**
 * Lance is the home gun from sector 3 on; Scatter and Seekers are the special guns, used on the charge.
 * Tuned by measurement, not only arithmetic: 40 s of sector 5 with autofire and a sweeping ship scored
 * 72k-132k with the standard gun over four runs, and each of these landed inside that spread.
 */
export const guns: Record<MainGunId, MainGunProfile> = {
  // One target: 0.77x the standard gun. Two in a line: 1.54x. Rewards lining ships up.
  lance: {
    name: 'LANCE',
    look: 'lance',
    cooldownScale: 1.3,
    bossScale: 1.22,
    spreadDegrees: [0],
    pierce: true,
    seekDegreesPerSecond: 0,
  },
  // All three hit up close: 1.67x. Only the centre shot at range: 0.56x. Rewards flying in.
  scatter: {
    name: 'SCATTER',
    look: 'pellet',
    cooldownScale: 1.8,
    bossScale: 0.9,
    spreadDegrees: [-13, 0, 13],
    pierce: false,
    seekDegreesPerSecond: 0,
  },
  // Half the shots of the standard gun, but almost every one connects. Rewards dodging over aiming.
  seekers: {
    name: 'SEEKERS',
    look: 'dart',
    cooldownScale: 2,
    spreadDegrees: [0],
    pierce: false,
    seekDegreesPerSecond: 150,
  },
};

/** The order the swap key steps through: Lance -> Scatter -> Seekers -> Lance. */

export const equipment = {
  Cryonite: 'Restore one lost shield after 12 seconds',
  Solarite: 'Signature charges 20% faster',
  Titanium: 'Repair the first point of hull damage',
  Resonance: 'Attract nearby pickups',
  Circuits: 'Recharge special guns 25% faster',
  Barrier: 'One extra shield at launch',
  Escort: 'A pilot fires and intercepts shots every 3.2 seconds',
  Prism: 'Attract pickups and charge signatures 10% faster',
} satisfies Record<Mineral | 'Barrier' | 'Escort' | 'Prism', string>;
