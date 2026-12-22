import { storyFlight } from '@/systems/expedition/modes';
import { hasSurvey, surveyBit } from '@/config/expedition';
import type Phaser from 'phaser';
import { audioManager } from '@/systems/AudioManager';
import { stereoPan } from '@/utils/layout';
import type { Player } from '@/entities/Player';
import { PowerUp, resolvePowerUpOverlap } from '@/entities/PowerUp';
import { applyPowerUpPickup, spawnPowerUp } from '@/systems/powerUps';
import { BulletPool } from '@/systems/BulletPool';
import { CollisionManager } from '@/systems/CollisionManager';
import type { EffectsManager } from '@/systems/EffectsManager';
import { EnemyPool } from '@/systems/EnemyPool';
import { GrazeSurgeSystem, SURGE_SCORE_PER_BULLET, type GrazeSurgeBullet } from '@/systems/GrazeSurgeSystem';
import { activeKit } from '@/systems/exploration/rewards';
import { SURGE_CORE } from '@/config/shipSystems';
import { getShipHull } from '@/config/shipHulls';
import { seedWaveRandom } from '@/systems/gameplayRandom';
import { ShipSystemsRuntime } from '@/systems/ShipSystemsRuntime';
import { HazardBeamSystem } from '@/systems/HazardBeamSystem';
import { LastLifeHelperWing } from '@/systems/LastLifeHelperWing';
import type { LevelConfig } from '@/config/LevelsConfig';
import { PicketTurretSystem } from '@/systems/PicketTurretSystem';
import { collectShield, type PlayerStateData } from '@/systems/PlayerState';
import { createShipLabel } from '@/systems/effects/ephemeralOverlayTweens';
import { ScoreManager } from '@/systems/ScoreManager';
import { WaveManager } from '@/systems/WaveManager';

interface GameplaySetup {
  scene: Phaser.Scene;
  player: Player;
  effectsManager: EffectsManager;
  levelConfig: LevelConfig;
  state: PlayerStateData;
  mirrored: boolean;
  isTerminalTransitionActive: () => boolean;
  getGameplayNow?: () => number;
}

function createPowerUpGroup(
  { scene, player, effectsManager, isTerminalTransitionActive }: GameplaySetup,
  onCollected: () => void
) {
  const powerUpGroup = scene.physics.add.group({
    maxSize: 20,
    classType: PowerUp,
    runChildUpdate: true,
  });

  scene.physics.add.overlap(powerUpGroup, player, (first, second) => {
    const powerUp = resolvePowerUpOverlap(first, second);
    if (!powerUp || !powerUp.active || !player.isAlive || isTerminalTransitionActive()) {
      return;
    }

    applyPowerUpPickup(scene, player, effectsManager, powerUp.powerUpType);
    onCollected();
    powerUp.kill();
  });

  return powerUpGroup;
}

export function createPoolsAndGameplaySystems(setup: GameplaySetup) {
  const { scene, player, effectsManager, levelConfig, state, mirrored } = setup;
  const bulletPool = new BulletPool();
  bulletPool.create(scene);

  const enemyPool = new EnemyPool();
  enemyPool.create(scene, state.level);
  enemyPool.setTargetProvider(() =>
    player.isAlive && !player.phased && !enemyPool.masked ? (enemyPool.decoy ?? player) : null
  );
  enemyPool.setPlayerDamage(player.damage);

  const lastLifeHelperWing = new LastLifeHelperWing({
    scene,
    player,
    bulletPool,
    enemyPool,
    effectsManager,
    config: levelConfig.lastLifeHelperWing,
    persistentState: state.helperWing,
  });

  const picketTurrets = new PicketTurretSystem();
  picketTurrets.create({
    scene,
    effectsManager,
    enemyPool,
    tier: state.upgrades.turrets,
    branch: state.branches?.turrets,
  });

  const hazardBeamSystem = new HazardBeamSystem();
  hazardBeamSystem.create(scene);
  enemyPool.setBossBeamLauncher((beam) => hazardBeamSystem.launchBossBeam(beam));

  // Wave choices and the sector's left-right orientation both come from the run's seed.
  seedWaveRandom(state.runSeed, state.level);
  const waveManager = new WaveManager(scene, enemyPool, levelConfig, mirrored);
  const { asteroidGroup } = waveManager;
  waveManager.setHazardBeamSystem(hazardBeamSystem);

  const collisionManager = new CollisionManager();
  collisionManager.setup(scene, player, bulletPool, enemyPool, asteroidGroup, hazardBeamSystem);
  collisionManager.setEffectsManager(effectsManager);
  collisionManager.setBulletDamage(player.damage, state.discipline === 'assault');

  const scoreManager = new ScoreManager();
  scoreManager.addScore(state.score);

  const hull = getShipHull(state.hull);
  let salvagePickups = 0;
  const powerUpGroup = createPowerUpGroup(setup, () => {
    const { support, late } = shipSystems.getSystems();
    if (support === 'magnet' && late === 'salvager') shipSystems.adjustCharge(0.12);
    if (support === 'magnet' && late === 'overdrive') player.triggerSiphonBurst(1500);
    if (support === 'magnet' && late === 'bulwark') {
      salvagePickups += 1;
      if (salvagePickups >= 4) {
        salvagePickups = 0;
        if (collectShield(player)) createShipLabel(scene, player.x, player.y, 'SALVAGE SHIELD', '#7fe3ff');
      }
    }
  });
  waveManager.setPowerUpGroup(powerUpGroup);
  enemyPool.cargo = {
    loose: () => powerUpGroup.children as unknown as Iterable<PowerUp>,
    drop: (x, y, type) => spawnPowerUp(powerUpGroup, x, y, type),
    stolen: (x, y) => {
      createShipLabel(scene, x, y, 'THIEF', '#8affe8');
      audioManager.playSfx('graze', stereoPan(scene, x));
    },
  };

  enemyPool.cable = (from, to) => collisionManager.cutByCable(from, to);
  enemyPool.stirred = (x, y) => {
    createShipLabel(scene, x, y - 26, 'IT MOVED', '#ffb46a');
    effectsManager.createSparkBurst(x, y);
    audioManager.playSfx('spawnWarning', stereoPan(scene, x));
  };

  const getEnemyBullets = () => enemyPool.getEnemyBulletGroup().children as unknown as Iterable<GrazeSurgeBullet>;
  const shipSystems = new ShipSystemsRuntime(scene, player, powerUpGroup, state.systems, state.level, hull.homeGun, {
    getEnemyBullets,
    onIntercept: (x, y) => {
      effectsManager.createGrazeSpark(x, y);
      audioManager.playSfx('graze', stereoPan(scene, x));
    },
  });

  if (storyFlight(state.voyage)) {
    shipSystems.capacitor = hasSurvey(state.passages ?? 0, surveyBit(5, 2));
    if (state.discipline === 'tech') shipSystems.signature.efficiency = 1.3;
    const kit = activeKit(state);
    shipSystems.resonance = kit === 'Resonance' || kit === 'Prism';
    if (kit === 'Prism') shipSystems.signature.efficiency *= 1.1;
    shipSystems.circuits = kit === 'Circuits';
    if (kit === 'Solarite') shipSystems.signature.efficiency *= 1.2;
    shipSystems.campaign = true;
  }
  const grazeSurge = new GrazeSurgeSystem(
    {
      getPlayerPosition: () => (player.isAlive ? { x: player.x, y: player.y } : null),
      getEnemyBullets,
      onGraze: (x, y) => {
        shipSystems.adjustCharge(0.015);
        shipSystems.onGraze?.();
        const { support, late } = shipSystems.getSystems();
        if (support === 'surgeCore' && late === 'overdrive' && setup.getGameplayNow) {
          scoreManager.extendChain(setup.getGameplayNow(), 800);
        }
        effectsManager.createGrazeSpark(x, y);
        audioManager.playSfx('graze', stereoPan(scene, x));
      },
      onSurgePulse: (x, y, clearedBullets) => {
        if (clearedBullets > 0) {
          scoreManager.addScore(clearedBullets * SURGE_SCORE_PER_BULLET);
        }
        shipSystems.onSurgePulse?.();
        effectsManager.createSurgePulse(x, y);
        audioManager.playSfx('surgePulse');
      },
    },
    () => {
      const { support, late } = shipSystems.getSystems();
      const hasSurgeCore = support === 'surgeCore';
      const slipstreamBoost = hasSurgeCore && late === 'overdrive' ? 1.25 : 1;
      return {
        grazeValueScale: (hasSurgeCore ? SURGE_CORE.grazeValueScale : 1) * hull.grazeChargeScale * slipstreamBoost,
        clearRadiusScale: hasSurgeCore ? SURGE_CORE.clearRadiusScale : 1,
        grazeRadiusScale: hull.grazeRadiusScale,
      };
    }
  );

  return {
    asteroidGroup,
    hazardBeamSystem,
    bulletPool,
    enemyPool,
    lastLifeHelperWing,
    picketTurrets,
    waveManager,
    collisionManager,
    scoreManager,
    grazeSurge,
    powerUpGroup,
    shipSystems,
  };
}
