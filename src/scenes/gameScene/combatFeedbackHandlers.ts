import type Phaser from 'phaser';
import { GAME_SCENE_EVENTS, type GameSceneHandlers } from '@/systems/GameSceneEvents';

type SceneEventListener = GameSceneHandlers[keyof GameSceneHandlers];
interface SceneEvents {
  on(event: string, listener: SceneEventListener): void;
  off(event: string, listener: SceneEventListener): void;
}

/** Each session owns its listeners. Leave probes and other subscribers alone at shutdown. */
export function bindSceneEvents(events: SceneEvents, handlers: GameSceneHandlers) {
  const keys = Object.keys(GAME_SCENE_EVENTS) as (keyof GameSceneHandlers)[];
  for (const key of keys) events.on(GAME_SCENE_EVENTS[key], handlers[key]);
  return () => {
    for (const key of keys) events.off(GAME_SCENE_EVENTS[key], handlers[key]);
  };
}
import type { ShipSystemsRuntime } from '@/systems/ShipSystemsRuntime';
import type { Boss } from '@/entities/enemies/Boss';
import type { Player } from '@/entities/Player';
import { audioManager } from '@/systems/AudioManager';
import type { CollisionManager } from '@/systems/CollisionManager';
import type { EffectsManager } from '@/systems/EffectsManager';
import type { EnemyPool } from '@/systems/EnemyPool';
import type { GrazeSurgeSystem } from '@/systems/GrazeSurgeSystem';
import type { HUD } from '@/systems/HUD';
import type { LevelManager } from '@/systems/LevelManager';
import type { ScoreManager } from '@/systems/ScoreManager';
import type { DamageSource } from '@/systems/PlayerDamage';
import type { PlayerDeathFlowOutcome } from './GameSceneFlowController';
import { getCombatBounds, stereoPan } from '@/utils/layout';
import { runBestEffort } from '@/utils/runBestEffort';
import { shakeCamera } from '@/systems/effects/cameraShake';
import { HIT_STOP_MS } from '@/systems/HitStop';
import { BULWARK_CLEAR_RADIUS } from '@/config/shipSystems';
import { resolveEnemyDefeatRewards } from '@/systems/combatRewards';
import { spawnGuaranteedPowerUp, trySpawnRandomPowerUp } from '@/systems/powerUps';
import { createShipLabel } from '@/systems/effects/ephemeralOverlayTweens';

const SALVAGER_SECOND_DROP_OFFSET = 28;
const BOSS_EXPLOSION_INTENSITY = 3;
const PLAYER_DEATH_INTENSITY = 2.2;
const PLAYER_DEATH_PARTICLE_SCALE = 0.6;

interface CombatSystems {
  scene: Phaser.Scene;
  player: Player;
  scoreManager: Pick<ScoreManager, 'addScore' | 'onPlayerDeath' | 'onPlayerHit' | 'registerKill'>;
  effectsManager: Pick<
    EffectsManager,
    | 'createBulletTrail'
    | 'createEnemyBulletTrail'
    | 'createEngineExhaust'
    | 'createExplosion'
    | 'createFastKillPopup'
    | 'createScorePopup'
    | 'createSpawnWarning'
    | 'createSurgePulse'
    | 'createWormholeTelegraph'
    | 'pulseCameraColor'
    | 'splitHull'
  >;
  handlePlayerDeath(source: DamageSource): PlayerDeathFlowOutcome;
  queueLevelComplete(): void;
  isPlayerDeathTransitionActive(): boolean;
  levelManager: Pick<LevelManager, 'getLevelConfig' | 'markBossDefeated' | 'markBossSpawned'>;
  collisionManager: Pick<CollisionManager, 'clearPlayerHazards'>;
  waveManager: { applyDeathRelief(): void };
  grazeSurge: Pick<GrazeSurgeSystem, 'setBossActive' | 'clearBulletsAround' | 'getGaugeRatio'>;
  enemyPool: EnemyPool;
  hud: Pick<
    HUD,
    | 'hideBossBar'
    | 'showBossPhaseAnnouncement'
    | 'showBossWarning'
    | 'showEliteWaveAnnouncement'
    | 'showHelperWingAnnouncement'
    | 'showHelperWingDepletedAnnouncement'
    | 'showPicketOnlineAnnouncement'
  >;
  getBoss: () => Boss | null;
  setBoss: (boss: Boss | null) => void;
  landscape: { arrive(boss: Boss): void };
  lastLifeHelperWing: { suspendForTransition(): void };
  picketTurrets: { suspendForTransition(): void };
  powerUpGroup: Phaser.Physics.Arcade.Group;
  persistHelperWingState: () => void;
  syncLastLifeHelperWingState: () => void;
  getGameplayNow: () => number;
  shipSystems: Pick<ShipSystemsRuntime, 'getSystems' | 'recordKill' | 'resetGunCharge'>;
  hitStop: (durationMs: number) => void;
}

function shouldSyncHelperWingAfterPlayerDeath(outcome: PlayerDeathFlowOutcome): boolean {
  return outcome.status === 'respawn-started' && !outcome.levelCompleteQueued;
}

export function createCombatHandlers(deps: CombatSystems): GameSceneHandlers {
  const queueLevelCompleteTransition = (): void => {
    deps.persistHelperWingState();
    deps.lastLifeHelperWing.suspendForTransition();
    deps.picketTurrets.suspendForTransition();
    deps.queueLevelComplete();
  };

  const playPlayerDeathCue = (x: number, y: number): void => {
    deps.player.playDeathAnimation();
    audioManager.playSfx('explosionLarge', stereoPan(deps.scene, x));
    deps.effectsManager.createExplosion(x, y, PLAYER_DEATH_INTENSITY, PLAYER_DEATH_PARTICLE_SCALE);
    shakeCamera(deps.scene, 180, 0.008);
  };

  const clearFieldForBossIntro = (): void => {
    deps.collisionManager.clearPlayerHazards();

    for (const enemy of deps.enemyPool.getAllEnemies()) {
      if (enemy.active) enemy.despawn();
    }
  };

  const spawnBoss = (): void => {
    const viewport = getCombatBounds(deps.scene);
    const config = deps.levelManager.getLevelConfig().boss;
    const boss = config ? deps.enemyPool.spawnBoss(viewport.centerX, -60, config) : null;

    if (!config || !boss) {
      return;
    }

    boss.setPlayer(deps.player);
    if (boss.twin) {
      boss.twin.setPlayer(deps.player);
      boss.twin.onTwinLost = boss.onTwinLost = (survivor, lost) => {
        deps.setBoss(survivor);
        deps.effectsManager.createExplosion(lost.x, lost.y, 1.8);
        deps.effectsManager.splitHull(lost);
        deps.hud.showEliteWaveAnnouncement('GEMINI • LAST LIGHT');
        const music = deps.levelManager.getLevelConfig().music.boss;
        audioManager.startMusic(
          {
            ...music,
            tempo: music.tempo + 12,
            ...(survivor === boss ? { pulse: undefined } : { lead: undefined }),
          },
          Math.min(1, survivor.phase / 3)
        );
      };
    }
    deps.landscape.arrive(boss);
    deps.setBoss(boss);
    deps.hud.showBossWarning(config.name);
  };

  const playBossPhaseChangeEffects = (): void => {
    runBestEffort(() => shakeCamera(deps.scene, 160, 0.006));
    runBestEffort(() =>
      deps.effectsManager.pulseCameraColor({ brightness: 1.04, contrast: 0.05, saturation: 0.08 }, 220)
    );
  };

  const playHelperWingActivatedEffects = (): void => {
    runBestEffort(() => deps.scene.cameras.main.flash(140, 96, 220, 255, false));
    runBestEffort(() =>
      deps.effectsManager.pulseCameraColor({ brightness: 1.05, contrast: 0.06, saturation: 0.14 }, 180)
    );
    runBestEffort(() => audioManager.playSfx('helperWingArrive'));
  };

  const handleBossDefeatCleanup = (boss: Boss | null): void => {
    if (boss) {
      deps.hitStop(HIT_STOP_MS.bossDefeat);
      deps.effectsManager.createExplosion(boss.x, boss.y, BOSS_EXPLOSION_INTENSITY);
      deps.effectsManager.splitHull(boss);
      runBestEffort(() => deps.effectsManager.createSurgePulse(boss.x, boss.y));
      runBestEffort(() => shakeCamera(deps.scene, 320, 0.012));
      runBestEffort(() => audioManager.playSfx('explosionBoss', stereoPan(deps.scene, boss.x)));
      deps.hud.hideBossBar();
    }

    deps.setBoss(null);
    deps.grazeSurge.setBossActive(false);
    deps.levelManager.markBossDefeated();
    queueLevelCompleteTransition();
  };

  return {
    enemyStrike: (x, shielded) => {
      runBestEffort(() => audioManager.playSfx(shielded ? 'shieldStrike' : 'armourStrike', stereoPan(deps.scene, x)));
    },
    enemyDeath: (score, x, y, isAce, cause = 'combat'): void => {
      const rewards = resolveEnemyDefeatRewards({
        baseScore: score,
        cause,
        guaranteedDrop: isAce,
        isSalvager: deps.shipSystems.getSystems().late === 'salvager',
      });
      if (rewards.credited) {
        const awarded = deps.scoreManager.registerKill(rewards.killScore, deps.getGameplayNow());
        deps.shipSystems.recordKill();
        deps.effectsManager.createScorePopup(x, y, awarded);
      }
      runBestEffort(() => audioManager.playSfx('explosionSmall', stereoPan(deps.scene, x)));
      if (rewards.triggersAceHitStop) deps.hitStop(HIT_STOP_MS.aceKill);
      for (let i = 0; i < rewards.guaranteedDrops; i++) {
        spawnGuaranteedPowerUp(deps.powerUpGroup, x + i * SALVAGER_SECOND_DROP_OFFSET, y);
      }
      if (rewards.allowRandomDrop) {
        trySpawnRandomPowerUp(deps.powerUpGroup, x, y);
      }
    },

    playerDeath: (result): void => {
      const player = deps.player;
      const deathX = player.x;
      const deathY = player.y;
      const outcome = deps.handlePlayerDeath(result.source);

      if (outcome.status !== 'ignored-terminal-active') {
        runBestEffort(() => playPlayerDeathCue(deathX, deathY));
      }

      if (outcome.status === 'respawn-started') {
        deps.scoreManager.onPlayerDeath();
        deps.collisionManager.clearPlayerHazards();
        deps.waveManager.applyDeathRelief();
        deps.shipSystems.resetGunCharge();
      }

      if (shouldSyncHelperWingAfterPlayerDeath(outcome)) {
        deps.syncLastLifeHelperWingState();
      }
    },

    playerFatalHit: (): void => {
      if (!deps.isPlayerDeathTransitionActive()) {
        return;
      }

      runBestEffort(() => deps.scene.cameras.main.flash(120, 255, 96, 96, false));
    },

    levelComplete: (): void => {
      queueLevelCompleteTransition();
    },

    bossSpawn: (): void => {
      deps.levelManager.markBossSpawned();
      clearFieldForBossIntro();
      deps.grazeSurge.setBossActive(true);
      runBestEffort(() => audioManager.playSfx('bossWarning'));
      audioManager.startMusic(deps.levelManager.getLevelConfig().music.boss, 1 / 3);
      spawnBoss();
    },

    playerHit: (result): void => {
      deps.scoreManager.onPlayerHit();
      if (result.outcome !== 'absorbed') {
        deps.hitStop(HIT_STOP_MS.playerHullHit);
        runBestEffort(() => createShipLabel(deps.scene, deps.player.x, deps.player.y, 'HULL HIT', '#ff9988'));
      } else {
        if (deps.player.hull.counterfireMs > 0) {
          runBestEffort(() => createShipLabel(deps.scene, deps.player.x, deps.player.y, 'COUNTERFIRE', '#ffbe6b'));
        } else runBestEffort(() => createShipLabel(deps.scene, deps.player.x, deps.player.y, 'BLOCKED', '#9cd6ff'));
        if (deps.shipSystems.getSystems().late === 'bulwark') {
          // Bulwark: the shield that took the hit throws back the shots around the ship.
          const boost =
            deps.shipSystems.getSystems().support === 'surgeCore' ? deps.grazeSurge.getGaugeRatio() * 0.5 : 0;
          deps.grazeSurge.clearBulletsAround(deps.player, BULWARK_CLEAR_RADIUS * (1 + boost));
          runBestEffort(() => deps.effectsManager.createSurgePulse(deps.player.x, deps.player.y));
        }
      }
      runBestEffort(() => audioManager.playSfx(result.outcome === 'absorbed' ? 'hitShield' : 'hitHull'));
    },

    playerExhaust: (x, y, intensity): void => {
      deps.effectsManager.createEngineExhaust(x, y, intensity);
    },

    playerBulletTrail: (x, y, rotation): void => {
      deps.effectsManager.createBulletTrail(x, y, rotation);
    },

    enemyBulletTrail: (x, y, rotation): void => {
      deps.effectsManager.createEnemyBulletTrail(x, y, rotation);
    },

    enemySpawnWarning: (x): void => {
      deps.effectsManager.createSpawnWarning(x);
      runBestEffort(() => audioManager.playSfx('spawnWarning', stereoPan(deps.scene, x)));
    },

    wormholeTelegraph: (x, y): void => {
      deps.effectsManager.createWormholeTelegraph(x, y);
      runBestEffort(() => audioManager.playSfx('wormhole', stereoPan(deps.scene, x)));
    },

    eliteWave: (title): void => {
      deps.hud.showEliteWaveAnnouncement(title);
      runBestEffort(() => audioManager.playSfx('eliteWave'));
      runBestEffort(() => deps.scene.cameras.main.flash(120, 178, 132, 255, false));
      runBestEffort(() =>
        deps.effectsManager.pulseCameraColor({ brightness: 1.06, contrast: 0.08, saturation: 0.16 }, 200)
      );
    },

    bossDeath: (_score, x, y, fastKillBonus): void => {
      if (fastKillBonus > 0) {
        deps.scoreManager.addScore(fastKillBonus);
        deps.effectsManager.createFastKillPopup(x, y, fastKillBonus);
      }
      handleBossDefeatCleanup(deps.getBoss());
    },

    bossPhaseChange: (phase): void => {
      if (phase < 2) {
        return;
      }

      deps.hud.showBossPhaseAnnouncement(phase);
      deps.hitStop(HIT_STOP_MS.bossPhaseChange);
      playBossPhaseChangeEffects();
      runBestEffort(() => audioManager.playSfx('bossPhase'));
    },

    helperWingActivated: (helperCount): void => {
      deps.hud.showHelperWingAnnouncement(helperCount);
      playHelperWingActivatedEffects();
    },

    helperWingDepleted: (): void => {
      deps.hud.showHelperWingDepletedAnnouncement();
      runBestEffort(() => audioManager.playSfx('helperWingDepleted'));
      runBestEffort(() => shakeCamera(deps.scene, 120, 0.006));
    },

    picketOnline: (): void => {
      deps.hud.showPicketOnlineAnnouncement();
      runBestEffort(() => audioManager.playSfx('picketOnline'));
    },
  };
}
