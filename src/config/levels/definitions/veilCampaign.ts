import { defineCampaign } from '../campaigns';
import type { LevelConfig, LevelSectionConfig, ScriptedHazardConfig, EnemyType, WaveFormation } from '../types';
import { breaker, twins, harvester, architect } from './veilBosses';
import { crown, mirror, migration, light } from '../music/veil';

// Times are relative to each leg. Leave a quiet approach after the last ambush.
type Wave = [seconds: number, type: EnemyType, formation: WaveFormation, count: number, lane?: number, ace?: boolean];
type Leg = [summary: string, waves: Wave[], hazard?: ScriptedHazardConfig];
function route(id: string, legs: [Leg, Leg, Leg, Leg, Leg]): LevelSectionConfig[] {
  const borders = [0, 0.12, 0.27, 0.41, 0.56, 0.67, 0.74];
  const sections: LevelSectionConfig[] = legs.map(([summary, waves, hazard], i) => ({
    id: id + '-' + i,
    summary,
    startProgress: borders[i],
    endProgress: borders[i + 1],
    phase: (['intro', 'build', 'hazard', 'build', 'climax'] as const)[i],
    tension: [0.48, 0.68, 0.85, 0.66, 0.97][i],
    tensionArc: i === 3 ? 'buildRelease' : 'gradualBuild',
    musicIntensity: [0.42, 0.65, 0.82, 0.6, 0.98][i],
    hazardEvents: hazard ? [hazard] : [],
    recoveryDrops: i === 2 ? [{ id: id + '-relief', triggerProgress: 0.7, lane: 'center', type: 'shield' }] : [],
    waves: waves.map(([s, type, formation, count, lane = 3, ace]) => ({
      atMs: s * 1000,
      type,
      formation,
      count,
      lane,
      aceCount: ace ? 1 : 0,
      telegraph: 'warning',
      ...(type === 'swarm' ? { bonusOnClearMs: 4200, bonusWave: { type: 'courier', count: 1 } } : {}),
    })),
  }));
  sections.push({
    id: id + '-rest',
    summary: 'A break in the pursuit.',
    phase: 'boss-approach',
    startProgress: 0.67,
    endProgress: 0.74,
    tension: 0.5,
    musicIntensity: 0.53,
    enemyFocus: [{ type: 'scout', weight: 1 }],
    encounterSizeOverride: { min: 1, max: 1 },
    spawnRateMultiplier: 0.35,
    asteroidInterval: 5500,
    recoveryDrops: [{ id: id + '-repair', triggerProgress: 0.06, lane: 'center', type: 'health' }],
  });
  return sections;
}
const cover: ScriptedHazardConfig = {
  type: 'rock-corridor',
  cadenceMs: 4800,
  corridorWidth: 214,
  laneCount: 2,
  damage: 1,
  blocksEnemyProjectiles: true,
  coverHp: 5,
};
const common = {
  encounterSize: { min: 2, max: 3 },
  hasBoss: true,
  bossAddWaves: true,
  bossTriggerProgress: 0.74,
  asteroidInterval: 3400,
  lastLifeHelperWing: {
    shipCount: 2,
    helperLives: 2,
    hpScaleFromPlayer: 0.5,
    fireRateMs: 240,
    respawnDelayMs: 720,
    spacing: 34,
    followOffsetY: 18,
  },
};
function patrol(...ships: EnemyType[]) {
  return ships.map((type, i) => ({ type, weight: [35, 30, 20, 15][i] }));
}

const levels: LevelConfig[] = [
  {
    ...common,
    name: 'Shattered Crown',
    planetName: 'Aurelia',
    bgColor: '#10080b',
    accentColor: 0xffb661,
    planetPalette: [0x713432, 0xffcb76],
    enemies: patrol('fighter', 'gunship', 'diver', 'bomber'),
    spawnRateMultiplier: 2.22,
    levelDistance: 21000,
    boss: breaker,
    music: crown,
    sections: route('crown', [
      [
        'Ruin fleets take cover behind the old capital.',
        [
          [2, 'fighter', 'echelon', 4],
          [10, 'gunship', 'pincer', 2],
        ],
      ],
      [
        'Flush the gunners from the breach.',
        [
          [1, 'diver', 'vee', 5],
          [8, 'lancer', 'line', 3, 2, true],
          [17, 'fighter', 'pincer', 4],
        ],
        cover,
      ],
      [
        'Shoot unstable hulls as the hunters close.',
        [
          [3, 'bomber', 'pincer', 2],
          [9, 'swarm', 'crescent', 9],
          [16, 'gunship', 'column', 2, 5, true],
        ],
        { type: 'debris-surge', cadenceMs: 4200, intensity: 0.65 },
      ],
      [
        'The salvage train threads a minefield.',
        [
          [2, 'courier', 'braid', 3],
          [10, 'sower', 'pincer', 2],
          [16, 'fighter', 'staircase', 5],
        ],
        { type: 'minefield', cadenceMs: 4800 },
      ],
      [
        'A last guard breaks from the palace.',
        [
          [1, 'gunship', 'vee', 3, 3, true],
          [9, 'diver', 'pincer', 6],
        ],
        cover,
      ],
    ]),
  },
  {
    ...common,
    name: 'Mirror Sea',
    planetName: 'Ilyra',
    bgColor: '#030c21',
    accentColor: 0x9feaff,
    planetPalette: [0x18559a, 0xc0eaff],
    enemies: patrol('dodger', 'fighter', 'lancer', 'diver'),
    spawnRateMultiplier: 2.28,
    levelDistance: 21600,
    boss: twins,
    music: mirror,
    sections: route('mirror', [
      [
        'Echoes follow the trail of your engines.',
        [
          [2, 'dodger', 'braid', 4],
          [10, 'fighter', 'pincer', 4],
        ],
      ],
      [
        'Twin squadrons cross the crystal shelf.',
        [
          [1, 'lancer', 'pincer', 2, 3, true],
          [9, 'dodger', 'echelon', 5],
          [16, 'diver', 'pincer', 4],
        ],
        { type: 'ring-crossfire', cadenceMs: 4800, intensity: 0.52 },
      ],
      [
        'The sea splits a volley into a fan.',
        [
          [2, 'sower', 'pincer', 2],
          [9, 'swarm', 'braid', 8],
          [16, 'gunship', 'vee', 3],
        ],
        { type: 'solar-flare', cadenceMs: 5400 },
      ],
      [
        'A reflection runs ahead of its owner.',
        [
          [1, 'fighter', 'wall', 9, 2],
          [9, 'dodger', 'pincer', 4, 4, true],
          [17, 'courier', 'line', 3],
        ],
      ],
      [
        'Two pilots close the channel.',
        [
          [1, 'lancer', 'pincer', 2, 3, true],
          [8, 'fighter', 'braid', 6],
        ],
        { type: 'laser-lattice', cadenceMs: 4900 },
      ],
    ]),
  },
  {
    ...common,
    name: 'Leviathan Migration',
    planetName: 'Nacre',
    bgColor: '#080d20',
    accentColor: 0x65ffde,
    planetPalette: [0x4a2d8e, 0x68ffd4],
    enemies: patrol('fighter', 'swarm', 'bomber', 'splitter'),
    spawnRateMultiplier: 2.34,
    levelDistance: 22200,
    boss: harvester,
    music: migration,
    sections: route('migration', [
      [
        'Free the calves by destroying the clamps.',
        [
          [3, 'bomber', 'pincer', 2],
          [11, 'swarm', 'crescent', 8],
        ],
      ],
      [
        'Skiffs cut through the nursery.',
        [
          [1, 'splitter', 'line', 3, 3, true],
          [10, 'fighter', 'staircase', 5],
          [17, 'sower', 'pincer', 2],
        ],
        { type: 'energy-storm', cadenceMs: 4500, intensity: 0.55 },
      ],
      [
        'A second calf crosses under fire.',
        [
          [2, 'gunship', 'pincer', 2],
          [10, 'swarm', 'vee', 10],
          [17, 'diver', 'line', 5],
        ],
      ],
      [
        'The harvesters close a net.',
        [
          [2, 'sower', 'line', 3, 3, true],
          [11, 'dodger', 'pincer', 4],
          [18, 'courier', 'column', 2, 4],
        ],
        { type: 'wormhole-spawn', cadenceMs: 5100, enemyTypes: ['fighter', 'diver'] },
      ],
      [
        'The last tether runs into the dark.',
        [
          [1, 'bomber', 'echelon', 3, 2, true],
          [10, 'swarm', 'braid', 10],
        ],
        { type: 'ring-crossfire', cadenceMs: 4600 },
      ],
    ]),
  },
  {
    ...common,
    name: 'First Light',
    planetName: 'Solenne',
    bgColor: '#0e0716',
    accentColor: 0xffd686,
    planetPalette: [0x7d3123, 0xffe6a1],
    enemies: patrol('fighter', 'gunship', 'lancer', 'dodger'),
    spawnRateMultiplier: 2.4,
    levelDistance: 22800,
    boss: architect,
    music: light,
    sections: route('light', [
      [
        'The sunward guard unfolds.',
        [
          [2, 'fighter', 'crescent', 6],
          [10, 'gunship', 'pincer', 2, 3, true],
        ],
        { type: 'solar-flare', cadenceMs: 5300 },
      ],
      [
        'Command ships defend the sails.',
        [
          [1, 'bomber', 'vee', 3],
          [9, 'dodger', 'pincer', 4],
          [17, 'swarm', 'braid', 10],
        ],
        cover,
      ],
      [
        'The machine copies the fleet.',
        [
          [3, 'fighter', 'wall', 9, 4],
          [12, 'lancer', 'echelon', 3, 1, true],
          [18, 'splitter', 'pincer', 2],
        ],
        { type: 'energy-storm', cadenceMs: 4300, intensity: 0.62 },
      ],
      [
        'Ride the stellar wind through the gates.',
        [
          [1, 'courier', 'pincer', 2],
          [8, 'sower', 'line', 3],
          [17, 'diver', 'pincer', 6],
        ],
        { type: 'solar-flare', cadenceMs: 4150 },
      ],
      [
        'The last sentries close ranks.',
        [
          [1, 'gunship', 'pincer', 2, 3, true],
          [8, 'fighter', 'braid', 6],
          [14, 'swarm', 'crescent', 7],
        ],
        { type: 'laser-lattice', cadenceMs: 4600 },
      ],
    ]),
  },
];
export const VEIL_CAMPAIGN = defineCampaign({ id: 'beyond-the-veil', levels });
