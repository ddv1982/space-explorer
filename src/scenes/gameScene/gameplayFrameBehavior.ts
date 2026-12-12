import type { Flyby } from '@/config/expedition';
import type Phaser from 'phaser';
import type { GameSceneFrameDelegate } from './updateFrame';
import { BULLET_SPEED } from '@/utils/constants';
import { getActiveSection, getSectionProgress } from '@/config/LevelsConfig';
import type { Boss } from '@/entities/enemies/Boss';
import { audioManager } from '@/systems/AudioManager';
import type { BulletTargetFinder } from '@/entities/Bullet';
import type { MainGunId, ShipSystems } from '@/config/shipSystems';
import type { GunSwapOutcome } from '@/systems/ShipSystemsRuntime';
import { fireMainGunVolley, resolveMainGunCooldownMs, type MainGunVolley } from '@/systems/mainGun';
import { GAME_SCENE_EVENTS } from '@/systems/GameplayFlow';
import type { ChainState } from '@/systems/ScoreManager';
import { resolveSectionMusicIntensity } from '@/systems/sectionIdentity';

const MUSIC_INTENSITY_UPDATE_THRESHOLD = 0.01;

interface GameSceneGameplayFrameDelegate {
  updateRoute(delta: number): Flyby | undefined;
  inputManager: {
    consumePauseToggleRequest(): boolean;
    consumeGunSwapRequest(): boolean;
    isFiring(): boolean;
  };
  pauseStateController: {
    togglePauseRequest(isGameplayLocked: boolean): void;
    isGameplayPaused(): boolean;
  } | null;
  flow: {
    isGameplayLocked(): boolean;
    sampleRespawnTransitionFrame(delta: number): void;
    isTerminalTransitionActive(): boolean;
  };
  parallax: {
    update(delta: number): void;
    setSectionAtmosphere(section: ReturnType<typeof getActiveSection>, sectionProgress: number): void;
  };
  player: {
    isAlive: boolean;
    fireRate: number;
    getFireDirection(out: Phaser.Math.Vector2): Phaser.Math.Vector2;
    getMuzzlePosition(distance: number, out: Phaser.Math.Vector2): Phaser.Math.Vector2;
    update(inputManager: unknown, delta: number): void;
  };
  getLastLifeHelperWing(): {
    update(time: number, delta: number): void;
  } | null;
  getPicketTurrets(): {
    update(time: number): void;
  } | null;
  shipSystems: {
    getSystems(): ShipSystems;
    getGun(): MainGunId | null;
    getGunCharge(): number;
    trySwapGun(): GunSwapOutcome;
    updateGunCharge(deltaMs: number): boolean;
    isSwapHintPending(): boolean;
    update(): void;
  };
  /**
   * Name flash and sound for a gun change (a swap, or the meter running out and handing back Lance), or
   * the quiet cue for leaving Lance refused on a low meter.
   */
  gunSwapFeedback: {
    swapped(gun: MainGunId): void;
    denied(): void;
  };
  mobileControls: {
    /** True when hints should point at the touch keys rather than the keyboard. */
    showsTouchHints(): boolean;
    setGunChargeState(gun: MainGunId | null, charge: number, hint: boolean): void;
  } | null;
  grazeSurge: {
    update(): void;
  };
  waveManager: {
    update(time: number, delta: number, progress: number, site?: Flyby): void;
    updateBossAdds(delta: number): void;
    getDuelHull(): { hp: number; maxHp: number } | null;
  };
  levelManager: {
    progress: number;
    hasBossSpawned(): boolean;
    isComplete(): boolean;
    update(delta: number): void;
    getLevelConfig(): Parameters<typeof getActiveSection>[0];
    shouldSpawnBoss(): boolean;
  };
  scoreManager: {
    getChainState(time: number): ChainState;
  };
  events: {
    emit(event: string, ...args: unknown[]): void;
  };
  hud: {
    showBossBar(name: string): void;
    hideBossBar(): void;
    updateBossHp(hp: number, maxHp: number): void;
    setSwapHint(visible: boolean): void;
  };
  bulletPool: Pick<MainGunVolley, 'fire'>;
  /** The nearest live enemy to a point, for seeking shots. */
  findBulletTarget: BulletTargetFinder;
  effectsManager: {
    createMuzzleFlash(x: number, y: number): void;
    updateLighting(delta: number): void;
  };
  getBoss(): Boss | null;
  updateHud(): void;
  shotDirection: Phaser.Math.Vector2;
  shotOrigin: Phaser.Math.Vector2;
  muzzleFlashOrigin: Phaser.Math.Vector2;
}

export interface GameSceneGameplayFrameBehavior extends GameSceneFrameDelegate {
  getLastFireTime(): number;
}

/**
 * Respawn and transition locks keep particles moving on the scene clock, so lights keep fading with
 * them; only a true pause freezes lighting alongside the gameplay clocks.
 */
function updateLockedFrameLighting(delegate: GameSceneGameplayFrameDelegate, delta: number): void {
  if (!delegate.pauseStateController?.isGameplayPaused()) delegate.effectsManager.updateLighting(delta);
}

export function createGameSceneGameplayFrameBehavior(
  delegate: GameSceneGameplayFrameDelegate
): GameSceneGameplayFrameBehavior {
  type ActiveSection = ReturnType<typeof getActiveSection>;

  let lastFireTime = 0;
  let volleyIndex = 0;
  let cachedLevelConfig: Parameters<typeof getActiveSection>[0] | null = null;
  let cachedSection: ActiveSection = null;
  let lastPresentedSection: ActiveSection | undefined;
  let lastPresentedSectionProgress: number | undefined;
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

  const updatePausedFrame = (delta: number): void => {
    // A swap pressed while paused, dead or mid-transition is dropped, not saved for later; a hit-stop
    // is too short to drop a press, so it waits for the next gameplay frame.
    if (isPausedOrLockedFrame()) delegate.inputManager.consumeGunSwapRequest();
    delegate.flow.sampleRespawnTransitionFrame(delta);
    updateLockedFrameLighting(delegate, delta);
    delegate.updateHud();
  };

  const updateGunSwap = (delta: number): void => {
    const shipSystems = delegate.shipSystems;
    if (delegate.inputManager.consumeGunSwapRequest() && delegate.player.isAlive) {
      const outcome = shipSystems.trySwapGun();
      const gun = shipSystems.getGun();
      if (outcome === 'swapped' && gun) delegate.gunSwapFeedback.swapped(gun);
      else if (outcome === 'low-charge') delegate.gunSwapFeedback.denied();
    }
    if (shipSystems.updateGunCharge(delta)) delegate.gunSwapFeedback.swapped('lance');
    // Until the first swap of sector 3, pulse the on-screen key and also show Q for keyboard players.
    const hint = shipSystems.isSwapHintPending();
    const touchHint = hint && (delegate.mobileControls?.showsTouchHints() ?? false);
    delegate.mobileControls?.setGunChargeState(shipSystems.getGun(), shipSystems.getGunCharge(), hint);
    delegate.hud.setSwapHint(hint && !touchHint);
  };

  const updatePlayerFiring = (time: number): void => {
    const shipSystems = delegate.shipSystems;
    if (!delegate.inputManager.isFiring() || !delegate.player.isAlive) {
      return;
    }

    const systems = shipSystems.getSystems();
    const gun = shipSystems.getGun();
    const fireCooldown = resolveMainGunCooldownMs(
      delegate.player.fireRate,
      delegate.scoreManager.getChainState(time).multiplier,
      gun,
      systems
    );
    if (time <= lastFireTime + fireCooldown) {
      return;
    }

    lastFireTime = time;

    const shotSpeed = Math.abs(BULLET_SPEED);
    const shotDirection = delegate.player.getFireDirection(delegate.shotDirection);
    const shotOrigin = delegate.player.getMuzzlePosition(20, delegate.shotOrigin);
    const muzzleFlashOrigin = delegate.player.getMuzzlePosition(24, delegate.muzzleFlashOrigin);

    volleyIndex += 1;
    fireMainGunVolley({
      gun,
      systems,
      volleyIndex,
      origin: shotOrigin,
      direction: shotDirection,
      speed: shotSpeed,
      findTarget: delegate.findBulletTarget,
      fire: (x, y, velocityX, velocityY, behaviour, look) =>
        delegate.bulletPool.fire(x, y, velocityX, velocityY, behaviour, look),
    });
    delegate.effectsManager.createMuzzleFlash(muzzleFlashOrigin.x, muzzleFlashOrigin.y);
    audioManager.playSfx('playerShot');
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
    if (musicContextChanged || musicIntensityChanged) {
      audioManager.setMusicIntensity(musicIntensity);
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
      delegate.events.emit(GAME_SCENE_EVENTS.eliteWave, 'RIVAL DUEL');
      delegate.hud.showBossBar('RIVAL');
    }
    // Two rivals share one bar; it keeps the full duel's hull as its scale when one falls.
    duelHull = Math.max(duelHull, duel.maxHp);
    delegate.hud.updateBossHp(duel.hp, duelHull);
    return true;
  };

  const updateEncounterAndLevelProgress = (time: number, delta: number): void => {
    if (updateDuel()) return;

    if (!delegate.levelManager.hasBossSpawned()) {
      delegate.waveManager.update(time, delta, delegate.levelManager.progress, delegate.updateRoute(delta));
    } else if (delegate.levelManager.getLevelConfig().bossAddWaves) {
      delegate.waveManager.updateBossAdds(delta);
    }

    const prevComplete = delegate.levelManager.isComplete();
    delegate.levelManager.update(delta);

    syncSectionPresentation();
    emitProgressionEvents(prevComplete);
  };

  const updateBossHudIfNeeded = (): void => {
    const boss = delegate.getBoss();

    if (boss && boss.active) {
      delegate.hud.updateBossHp(boss.hp, boss.maxHp);
    }
  };

  const updateGameplayFrame = (time: number, delta: number): void => {
    delegate.parallax.update(delta);
    delegate.player.update(delegate.inputManager, delta);
    delegate.effectsManager.updateLighting(delta);
    delegate.getLastLifeHelperWing()?.update(time, delta);
    delegate.getPicketTurrets()?.update(time);
    delegate.shipSystems.update();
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
