import { simulateOpening } from './browserHarness/openingProbe';
import { gameSession } from './browserHarness/gameSession';
import Phaser from 'phaser';
import { createGameFeelProbes } from './browserHarness/gameFeelProbes';
import { createShipyardProbes } from './browserHarness/shipyardProbes';
import { createProceduralBackgroundProbes } from './browserHarness/proceduralBackgroundProbes';

import { createBrowserHarnessGameplayProbes } from './browserHarness/gameplayProbes';
import { createBossFightProbes } from './browserHarness/bossFightProbes';
import { createBrowserHarnessNavigation } from './browserHarness/navigation';
import { createRenderStatsProbe } from './browserHarness/renderStatsProbe';

import { createBrowserHarnessSnapshot } from './browserHarness/snapshot';
import type { BrowserHarnessApi } from './browserHarness/types';
import { audioManager } from './systems/AudioManager';

export type { BrowserHarnessSnapshot } from './browserHarness/snapshot';
export type * from './browserHarness/types';
export type { RenderStats } from './browserHarness/renderStatsProbe';
export type { BossFightReport } from './browserHarness/bossFightProbes';

const HARNESS_GLOBAL = '__SPACE_EXPLORER_BROWSER_HARNESS__';

declare global {
  interface Window {
    /** Everything a pilot must spot, as fractions of the view. `show: false` draws the same instant without it. */
    spectraTargets?: (show: boolean) => { kind: string; name: string; x: number; y: number; w: number; h: number }[];
    /** One of every kind of blast, or of every specialisation's effect, to step through with `spectraStep`. */
    spectraBlast?: (refits?: boolean) => void;
    spectraStep?: (ms: number, damage?: number, side?: number) => void;
    /** A stage, or seconds on the gameplay clock, which keeps running through a boss fight. */
    spectraFlight?: (stage: 'play' | 'combat' | 'mid' | 'final' | number) => {
      level: number;
      seconds: number;
      enemies: number;
      progress: number;
    };
    __SPACE_EXPLORER_BROWSER_HARNESS__?: BrowserHarnessApi;
  }
}

function createBrowserHarnessApi(game: Phaser.Game): BrowserHarnessApi {
  const harnessAudioContextManager = (audioManager as unknown as { contextManager: { getCtx(): AudioContext | null } })
    .contextManager;
  const navigation = createBrowserHarnessNavigation(game);
  const gameplayProbes = createBrowserHarnessGameplayProbes(game);

  const api: BrowserHarnessApi = {
    simulateOpening: (pilot) => simulateOpening(game, pilot),
    gameFeel: createGameFeelProbes(game),
    renderStats: createRenderStatsProbe(game),
    destroyGame: () => game.destroy(true),
    wake: () => game.loop.wake(),
    snapshot: () => createBrowserHarnessSnapshot(game),
    waitForRender: () => new Promise<void>((resolve) => game.events.once(Phaser.Core.Events.POST_RENDER, resolve)),
    suspendAudioContextForPolicyTest: async () => {
      const context = harnessAudioContextManager.getCtx();
      if (!context || context.state === 'closed') throw new Error('Browser harness audio context is unavailable');
      if (audioManager.getPauseReasons().length > 0) {
        throw new Error('Browser harness cannot stage policy suspension while an application pause is active');
      }
      if (context.state === 'running') await context.suspend();
    },
    ...gameplayProbes,
    ...createBossFightProbes(game),
    ...createShipyardProbes(game),
    ...createProceduralBackgroundProbes(game),
    ...navigation,
  };
  return Object.freeze(api);
}

export function installBrowserHarness(game: Phaser.Game): void {
  if (!window[HARNESS_GLOBAL]) window[HARNESS_GLOBAL] = createBrowserHarnessApi(game);
  if (import.meta.env.DEV && new URLSearchParams(location.search).has('spectra')) {
    /** Hold the clock here, optionally hurt the boss, and play on for exactly this long. */
    window.spectraStep = (ms, damage = 0, side = 0) => {
      const boss = gameSession(game.scene.getScene('Game'))?.getBoss();
      if (damage && boss) boss.takeDamage(damage * boss.maxHp, boss.x + side * 24 * boss.hullScale);
      const dt = 1000 / 60;
      for (let t = dt; t < ms; t += dt) {
        game.loop.rawDelta = dt;
        game.headlessStep((game.loop.now += dt), dt);
      }
      game.step((game.loop.now += dt), dt);
    };
    window.spectraBlast = (refits) => {
      const scene = game.scene.getScene('Game');
      const effects = gameSession(scene)?.effectsManager;
      const { width, height } = scene.scale;
      const at = (column: number, row: number) =>
        [width * (0.33 + column * 0.115), height * (0.3 + row * 0.27)] as const;
      if (refits) {
        effects?.createExitFlash(...at(0, 0), 0);
        effects?.createChainBlast(...at(1, 0), 106);
        effects?.createChargedMuzzle(...at(2, 0));
        effects?.createChargedImpact(...at(3, 0));
        effects?.createShieldReturn(...at(0, 1));
        effects?.createReflection(...at(1, 1));
        effects?.createArmourChip(...at(2, 1));
        const [x, y] = at(3, 1);
        effects?.createIntercept({ x, y }, { x: x + 90, y: y - 60 });
        effects?.createRocketImpact(...at(4, 0));
        effects?.createHeatVent(...at(4, 1), 1);
        return;
      }
      ['fighter', 'gunship', 'dodger', 'magpie'].forEach((kind, i) => effects?.createEnemyExplosion(...at(i, 0), kind));
      effects?.createExplosion(...at(0.4, 1), 2.2);
      effects?.createHitSplash(...at(1.5, 1));
      effects?.createShieldImpact(...at(2.2, 1));
      effects?.createAsteroidDebris(...at(3, 1));
    };
    window.spectraTargets = (show) => {
      const scene = game.scene.getScene('Game');
      const session = gameSession(scene);
      if (!session) throw new Error('Expected an active sector');
      const { player, enemyPool } = session;
      const shots = enemyPool.getEnemyBulletGroup();
      const hostiles = new Set<unknown>(enemyPool.getAllEnemies());
      const found = (scene.children.list as Phaser.Physics.Arcade.Sprite[]).flatMap((object) => {
        if (!object.active || !object.body || !object.texture) return [];
        const kind =
          (object as unknown) === player
            ? 'player'
            : hostiles.has(object)
              ? 'hostile'
              : shots.contains(object)
                ? 'shot'
                : object.texture.key.startsWith('powerup-')
                  ? 'pickup'
                  : object.texture.key === 'asteroid-texture'
                    ? 'rock'
                    : '';
        return kind ? [{ object, kind, visible: object.visible }] : [];
      });
      for (const { object, visible } of found) object.setVisible(visible && show);
      game.renderer.preRender();
      game.scene.render(game.renderer);
      game.renderer.postRender();
      for (const { object, visible } of found) object.setVisible(visible);
      const view = scene.cameras.main.worldView;
      return found
        .filter((entry) => entry.visible)
        .map(({ object, kind }) => {
          const { x, y, width: w, height: h } = object.getBounds();
          return {
            kind,
            name: object.texture.key,
            x: (x - view.x) / view.width,
            y: (y - view.y) / view.height,
            w: w / view.width,
            h: h / view.height,
          };
        });
    };
    window.spectraFlight = (stage) => {
      const session = gameSession(game.scene.getScene('Game'));
      if (!session) throw new Error('Expected an active sector');
      game.loop.sleep();
      const { player, levelManager, inputManager, enemyPool } = session;
      inputManager.isFiring = () => true;
      const config = levelManager.getLevelConfig();
      const limit = config.boss ? config.bossTriggerProgress : 1;
      const count = () =>
        enemyPool.getEnemyGroupRegistry().reduce((sum, entry) => sum + entry.group.countActive(true), 0);
      const dt = 1000 / 60;
      const reached = () => {
        if (typeof stage === 'number') return session.gameplayClock.now >= stage * 1000;
        if (stage === 'play') return levelManager.travelSeconds >= 2;
        if (stage === 'combat') return levelManager.travelSeconds >= 7.35 && count() > 0;
        return levelManager.progress / limit >= (stage === 'mid' ? 0.5 : 0.99);
      };
      for (let i = 0; !reached(); i++) {
        if (i >= 14400 || levelManager.isComplete()) throw new Error('Flight checkpoint not reached');
        player.hp = player.maxHp;
        game.loop.rawDelta = dt;
        game.headlessStep((game.loop.now += dt), dt);
      }
      game.step((game.loop.now += dt), dt);
      return {
        level: levelManager.currentLevel,
        seconds: levelManager.travelSeconds,
        enemies: count(),
        progress: levelManager.progress,
      };
    };
  }
}
