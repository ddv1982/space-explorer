import type { Flyby } from '@/config/expedition';
import type Phaser from 'phaser';
import type { GameSceneFrameDelegate } from './updateFrame';
import { BULLET_SPEED } from '@/config/constants';
import { getActiveSection, getSectionProgress } from '@/config/LevelsConfig';
import type { Boss } from '@/entities/enemies/Boss';
import { audioManager } from '@/systems/AudioManager';
import type { BulletTargetFinder } from '@/entities/Bullet';
import type { MainGunId } from '@/config/shipSystems';
import type { ShipSystemsRuntime } from '@/systems/ShipSystemsRuntime';
import { fireMainGunVolley, isCharged, resolveMainGunCooldownMs, type MainGunVolley } from '@/systems/mainGun';
import { GAME_SCENE_EVENTS } from '@/systems/GameSceneEvents';
import type { ScoreManager } from '@/systems/ScoreManager';
import type { InputManager } from '@/systems/InputManager';
import type { HUD } from '@/systems/HUD';
import type { EffectsManager } from '@/systems/EffectsManager';
import type { WaveManager } from '@/systems/WaveManager';
import type { LevelManager } from '@/systems/LevelManager';
import type { ParallaxBackground } from '@/systems/ParallaxBackground';
import type { MobileControls } from '@/systems/MobileControls';
import type { PauseStateController } from './PauseStateController';
import type { GameSceneFlowController } from './GameSceneFlowController';
import { resolveSectionMusicIntensity } from '@/systems/sectionIdentity';

const MUSIC_INTENSITY_UPDATE_THRESHOLD = 0.01;

interface FrameSystems {
  branches?: MainGunVolley['branches'];
  updateTactics(time: number, delta: number, duel: boolean): boolean;
  updateRoute(delta: number): Flyby | undefined;
  /** Scenery that keeps moving once the sector is won or lost. */
  drift?(delta: number): void;
  inputManager: Pick<InputManager, 'consumePauseToggleRequest' | 'consumeGunSwapRequest' | 'isFiring'>;
  pauseStateController: Pick<PauseStateController, 'togglePauseRequest' | 'isGameplayPaused'> | null;
  flow: Pick<GameSceneFlowController, 'isGameplayLocked' | 'isTerminalTransitionActive'>;
  parallax: Pick<ParallaxBackground, 'update' | 'setSectionAtmosphere'>;
  player: {
    isAlive: boolean;
    x: number;
    y: number;
    fireRate: number;
    getFireDirection(out: Phaser.Math.Vector2): Phaser.Math.Vector2;
    getMuzzlePosition(distance: number, out: Phaser.Math.Vector2): Phaser.Math.Vector2;
    update(inputManager: unknown, delta: number): void;
  };
  lastLifeHelperWing: {
    update(time: number, delta: number): void;
  };
  picketTurrets: {
    update(time: number): void;
  };
  shipSystems: Pick<
    ShipSystemsRuntime,
    | 'wingman'
    | 'getSystems'
    | 'getGun'
    | 'getHomeGun'
    | 'getGunCharge'
    | 'trySwapGun'
    | 'updateGunCharge'
    | 'isSwapHintPending'
    | 'update'
  >;
  gunSwapFeedback: {
    swapped(gun: MainGunId): void;
    denied(): void;
  };
  mobileControls: Pick<MobileControls, 'showsTouchHints' | 'setGunChargeState'> | null;
  grazeSurge: { update(): void };
  waveManager: Pick<WaveManager, 'update' | 'updateBossAdds' | 'getDuelHull'>;
  levelManager: Pick<
    LevelManager,
    'progress' | 'hasBossSpawned' | 'isComplete' | 'update' | 'getLevelConfig' | 'shouldSpawnBoss'
  >;
  scoreManager: Pick<ScoreManager, 'getChainState'>;
  events: {
    emit(event: string, ...args: unknown[]): void;
  };
  hud: Pick<HUD, 'showBossBar' | 'hideBossBar' | 'updateBossHp' | 'setSwapHint'>;
  bulletPool: Pick<MainGunVolley, 'fire'>;
  /** The nearest live enemy to a point, for seeking shots. */
  findBulletTarget: BulletTargetFinder;
  effectsManager: Pick<
    EffectsManager,
    'createMuzzleFlash' | 'createChargedMuzzle' | 'createHeatVent' | 'updateLighting'
  >;
  getBoss(): Boss | null;
  updateHud(): void;
  shotDirection: Phaser.Math.Vector2;
  shotOrigin: Phaser.Math.Vector2;
  muzzleFlashOrigin: Phaser.Math.Vector2;
}

export interface GameplayFrame extends GameSceneFrameDelegate {
  getLastFireTime(): number;
}

/**
 * Respawn and transition locks keep particles, lights and the starfield/sky moving on the scene
 * clock so ship destruction never freezes the screen; a true pause freezes everything, and a short
 * hit-stop still freezes the sky for impact weight while letting active light pulses fade.
 */
function updateLockedFramePresentation(delegate: FrameSystems, delta: number, hitStopFreezing: boolean): void {
  if (delegate.pauseStateController?.isGameplayPaused()) return;
  delegate.effectsManager.updateLighting(delta);
  if (!delegate.flow.isGameplayLocked() || hitStopFreezing) return;
  delegate.parallax.update(delta);
  if (delegate.flow.isTerminalTransitionActive()) delegate.drift?.(delta);
}

export function createGameplayFrame(delegate: FrameSystems): GameplayFrame {
  type ActiveSection = ReturnType<typeof getActiveSection>;

  let lastFireTime = 0;
  let volleyIndex = 0;
  let heat = 0;
  let cachedLevelConfig: Parameters<typeof getActiveSection>[0] | null = null;
  let cachedSection: ActiveSection = null;
  let lastPresentedSection: ActiveSection | undefined;
  let lastPresentedSectionProgress: number | undefined;
  let lastArrangement = -1;
  let lastMusicIntensity: number | undefined;
  let lastMusicSection: ActiveSection | undefined;
  let lastBossSpawned: boolean | undefined;
  let duelHull = 0;

  const handlePauseInput = (): void => {
    if (delegate.inputManager.consumePauseToggleRequest()) {
      delegate.pauseStateController?.togglePauseRequest(delegate.flow.isGameplayLocked());
    }
  };

  const isPausedOrLockedFrame = (): boolean => {
    return !!delegate.pauseStateController?.isGameplayPaused() || delegate.flow.isGameplayLocked();
  };

  const updatePausedFrame = (delta: number, hitStopFreezing = false): void => {
    // A hit-stop alone keeps brief taps buffered.
    if (isPausedOrLockedFrame()) delegate.inputManager.consumeGunSwapRequest();
    updateLockedFramePresentation(delegate, delta, hitStopFreezing);
  };

  const updateGunSwap = (delta: number): void => {
    const shipSystems = delegate.shipSystems;
    if (delegate.inputManager.consumeGunSwapRequest() && delegate.player.isAlive) {
      const outcome = shipSystems.trySwapGun();
      const gun = shipSystems.getGun();
      if (outcome === 'swapped' && gun) delegate.gunSwapFeedback.swapped(gun);
      else if (outcome === 'low-charge') delegate.gunSwapFeedback.denied();
    }
    const homeGun = shipSystems.getHomeGun();
    if (shipSystems.updateGunCharge(delta)) delegate.gunSwapFeedback.swapped(homeGun);
    // Until the first swap of sector 3, pulse the on-screen key and also show Q for keyboard players.
    const hint = shipSystems.isSwapHintPending();
    const touchHint = hint && (delegate.mobileControls?.showsTouchHints() ?? false);
    delegate.mobileControls?.setGunChargeState(shipSystems.getGun(), shipSystems.getGunCharge(), hint, homeGun);
    delegate.hud.setSwapHint(hint && !touchHint);
  };

  const updatePlayerFiring = (time: number): void => {
    const shipSystems = delegate.shipSystems;
    if (!delegate.inputManager.isFiring() || !delegate.player.isAlive) {
      return;
    }

    const systems = shipSystems.getSystems();
    const gun = shipSystems.getGun();
    const chainMultiplier = delegate.scoreManager.getChainState(time).multiplier;
    const fireCooldown = resolveMainGunCooldownMs(delegate.player.fireRate, chainMultiplier, gun, systems);
    if (time <= lastFireTime + fireCooldown) {
      return;
    }

    // Fins glow while the gun keeps running and cool within a second of silence.
    heat = Math.min(1, Math.max(0, heat - (time - lastFireTime - fireCooldown) / 900) + 0.09);
    lastFireTime = time;

    const shotSpeed = Math.abs(BULLET_SPEED);
    const shotDirection = delegate.player.getFireDirection(delegate.shotDirection);
    const shotOrigin = delegate.player.getMuzzlePosition(20, delegate.shotOrigin);
    const muzzleFlashOrigin = delegate.player.getMuzzlePosition(24, delegate.muzzleFlashOrigin);

    volleyIndex += 1;
    fireMainGunVolley({
      branches: delegate.branches,
      gun,
      systems,
      volleyIndex,
      chainMultiplier,
      origin: shotOrigin,
      wingman: shipSystems.wingman,
      direction: shotDirection,
      speed: shotSpeed,
      findTarget: delegate.findBulletTarget,
      fire: (x, y, velocityX, velocityY, behaviour, look) =>
        delegate.bulletPool.fire(x, y, velocityX, velocityY, behaviour, look),
    });
    if (isCharged(delegate.branches, volleyIndex))
      delegate.effectsManager.createChargedMuzzle(muzzleFlashOrigin.x, muzzleFlashOrigin.y);
    else delegate.effectsManager.createMuzzleFlash(muzzleFlashOrigin.x, muzzleFlashOrigin.y);
    if (delegate.branches?.fireRate === 'sustain')
      delegate.effectsManager.createHeatVent(delegate.player.x, delegate.player.y, heat);
    audioManager.playSfx(`${gun ?? 'player'}Shot`);
  };

  const syncSectionPresentation = (): void => {
    const levelConfig = delegate.levelManager.getLevelConfig();
    const progress = delegate.levelManager.progress;
    const cachedSectionStillActive =
      cachedLevelConfig === levelConfig &&
      cachedSection !== null &&
      progress >= cachedSection.startProgress &&
      (progress < cachedSection.endProgress || (progress === 1 && cachedSection.endProgress === 1));

    if (!cachedSectionStillActive) {
      cachedLevelConfig = levelConfig;
      cachedSection = getActiveSection(levelConfig, progress);
    }

    const activeSection = cachedSection;
    const sectionProgress = activeSection ? getSectionProgress(activeSection, progress) : 0;
    const bossSpawned = delegate.levelManager.hasBossSpawned();
    const musicIntensity = bossSpawned ? 1.1 : resolveSectionMusicIntensity(activeSection, sectionProgress);

    const musicContextChanged = activeSection !== lastMusicSection || bossSpawned !== lastBossSpawned;
    const musicIntensityChanged =
      lastMusicIntensity === undefined ||
      Math.abs(musicIntensity - lastMusicIntensity) >= MUSIC_INTENSITY_UPDATE_THRESHOLD;
    // Build the accompaniment as the horizon approaches. Leave space for
    // the entrance, then bring the rhythm back as the boss changes phase.
    const arrangement = bossSpawned
      ? Math.min(1, (delegate.getBoss()?.phase ?? 1) / 3)
      : Math.min(1, Math.floor(progress * 6) / 4);
    if (musicContextChanged && !bossSpawned) {
      if (activeSection?.phase === 'intro') audioManager.startMusic('ambient');
      else audioManager.startMusic(levelConfig.music.stage, arrangement);
    }
    if (musicContextChanged || musicIntensityChanged || arrangement !== lastArrangement) {
      audioManager.setMusicIntensity(musicIntensity, arrangement);
      lastArrangement = arrangement;
      lastMusicIntensity = musicIntensity;
      lastMusicSection = activeSection;
      lastBossSpawned = bossSpawned;
    }

    if (activeSection !== lastPresentedSection || sectionProgress !== lastPresentedSectionProgress) {
      delegate.parallax.setSectionAtmosphere(activeSection, sectionProgress);
      lastPresentedSection = activeSection;
      lastPresentedSectionProgress = sectionProgress;
    }
  };

  const emitProgressionEvents = (prevComplete: boolean): void => {
    if (delegate.levelManager.shouldSpawnBoss()) {
      delegate.events.emit(GAME_SCENE_EVENTS.bossSpawn);
    }

    if (!delegate.flow.isTerminalTransitionActive() && delegate.levelManager.isComplete() && !prevComplete) {
      delegate.events.emit(GAME_SCENE_EVENTS.levelComplete);
    }
  };

  /**
   * A rival duel holds the sector: no new waves or hazards arrive and the route stops advancing
   * until the rival is beaten. Its hull shows on the boss bar. Returns whether a duel is on.
   */
  const updateDuel = (): boolean => {
    const duel = delegate.levelManager.hasBossSpawned() ? null : delegate.waveManager.getDuelHull();
    if (!duel) {
      if (duelHull > 0) {
        duelHull = 0;
        delegate.hud.hideBossBar();
      }
      return false;
    }

    if (duelHull === 0) {
      delegate.events.emit(GAME_SCENE_EVENTS.eliteWave, 'COMMANDER VEYRA');
      delegate.hud.showBossBar('VEYRA');
    }
    // Two rivals share one bar; it keeps the full duel's hull as its scale when one falls.
    duelHull = Math.max(duelHull, duel.maxHp);
    delegate.hud.updateBossHp(duel.hp, duelHull);
    return true;
  };

  const updateEncounterAndLevelProgress = (time: number, delta: number): void => {
    const duel = updateDuel();
    const formation = delegate.updateTactics(time, delta, duel);
    if (duel) return;

    if (!delegate.levelManager.hasBossSpawned()) {
      delegate.waveManager.update(time, delta, delegate.levelManager.progress, delegate.updateRoute(delta), formation);
    } else if (delegate.levelManager.getLevelConfig().bossAddWaves) {
      const boss = delegate.getBoss();
      if (!boss?.entering && (!boss?.batteryLost || (boss.twin?.active && !boss.twin.batteryLost)))
        delegate.waveManager.updateBossAdds(delta);
    }

    const prevComplete = delegate.levelManager.isComplete();
    delegate.levelManager.update(delta);

    // A boss can supersede the stage cue on this frame. Resolve that first so
    // we never construct and immediately discard a second music bus.
    emitProgressionEvents(prevComplete);
    syncSectionPresentation();
  };

  const updateBossHudIfNeeded = (): void => {
    const boss = delegate.getBoss();

    if (boss?.active && !boss.entering) {
      delegate.hud.showBossBar(delegate.levelManager.getLevelConfig().boss!.name);
      delegate.hud.updateBossHp(boss.combinedHp, boss.combinedMaxHp);
    }
  };

  const updateGameplayFrame = (time: number, delta: number): void => {
    delegate.parallax.update(delta);
    delegate.player.update(delegate.inputManager, delta);
    delegate.effectsManager.updateLighting(delta);
    delegate.lastLifeHelperWing.update(time, delta);
    delegate.picketTurrets.update(time);
    delegate.shipSystems.update(delta);
    delegate.grazeSurge.update();

    updateGunSwap(delta);
    updatePlayerFiring(time);
    updateEncounterAndLevelProgress(time, delta);
    updateBossHudIfNeeded();
  };

  return {
    handlePauseInput,
    isPausedOrLockedFrame,
    updatePausedFrame,
    updateGameplayFrame,
    updateHud: delegate.updateHud,
    getLastFireTime: () => lastFireTime,
  };
}
