import type { UpgradeKey } from '../UpgradesConfig';
import type { ShipHullId } from '../shipHulls';

type Option = { id: string; name: string; description: string };
export const branches = {
  hp: [
    { id: 'regen', name: 'Regenerative plating', description: 'Repair 1 hull every 15 seconds without taking a hit.' },
    { id: 'armor', name: 'Reinforced armour', description: 'Raise your hull capacity by 2, including on respawn.' },
  ],
  damage: [
    {
      id: 'pierce',
      name: 'Armour piercing',
      description: 'Main shots pierce ships and deal 15% more damage to bosses.',
    },
    {
      id: 'blast',
      name: 'Explosive impacts',
      description: 'Destroying a ship sets off a short-range blast that can chain.',
    },
  ],
  fireRate: [
    { id: 'sustain', name: 'Sustained overdrive', description: 'Shorten the main gun cooldown by 12%.' },
    { id: 'burst', name: 'Charged burst', description: 'Every fifth main volley fires at double damage.' },
  ],
  shield: [
    {
      id: 'recharge',
      name: 'Shield generator',
      description: 'Restore one shield every 18 seconds, up to the pickup limit.',
    },
    {
      id: 'reflect',
      name: 'Reflector',
      description: 'Absorbing a hit sends a piercing three-shot fan back up the lane.',
    },
  ],
  turrets: [
    {
      id: 'drones',
      name: 'Interceptor drones',
      description: 'Each picket launches a drone that intercepts one nearby shot every 3 seconds.',
    },
    {
      id: 'missiles',
      name: 'Missile batteries',
      description: 'Pickets lead their targets and fire double-damage rockets.',
    },
  ],
} as const satisfies Record<UpgradeKey, readonly [Option, Option]>;

/** Frames of the `refits` sheet, in catalogue order. Turret branches live on the pickets instead. */
export const REFIT_PARTS = [
  ['hp', 'regen'],
  ['hp', 'armor'],
  ['damage', 'pierce'],
  ['damage', 'blast'],
  ['fireRate', 'sustain'],
  ['fireRate', 'burst'],
  ['shield', 'recharge'],
  ['shield', 'reflect'],
] as const satisfies readonly (readonly [UpgradeKey, string])[];

export const commander = {
  vanguard: {
    name: 'Sunburst',
    description: 'Fire a narrow, sustained stream of piercing shots.',
    standardMs: 1100,
    commanderMs: 1450,
  },
  falcon: {
    name: 'Afterburn',
    description: 'Dash with a wider clearing wake and a shorter flight.',
    standardMs: 420,
    commanderMs: 420,
  },
  bastion: {
    name: 'Repulse',
    description: 'Trade one second of protection for a wider defensive pulse.',
    standardMs: 3000,
    commanderMs: 2000,
  },
  spectre: {
    name: 'Shadow strike',
    description: 'Cloak for two seconds and fire a piercing volley.',
    standardMs: 4000,
    commanderMs: 2000,
  },
  kestrel: {
    name: 'Needle rain',
    description: 'Fire three homing darts per wave over a shorter interval.',
    standardMs: 1600,
    commanderMs: 1100,
  },
  tempest: {
    name: 'Thunderhead',
    description: 'Concentrate lightning on three targets for a heavier strike.',
    standardMs: 450,
    commanderMs: 450,
  },
  leviathan: {
    name: 'Vanguard screen',
    description: 'Trade escort fire for five seconds of missile screening.',
    standardMs: 8000,
    commanderMs: 5000,
  },
  eclipse: {
    name: 'Stasis',
    description: 'Slow shots for three seconds and clear nearby fire.',
    standardMs: 5000,
    commanderMs: 3000,
  },
  oriole: {
    name: 'Daybreak',
    description: 'Spread five piercing lanes across the front for one second.',
    standardMs: 1600,
    commanderMs: 1000,
  },
} as const satisfies Record<ShipHullId, { name: string; description: string; standardMs: number; commanderMs: number }>;
