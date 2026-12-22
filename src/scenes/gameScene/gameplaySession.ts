import { signatureControl } from '@/ui/signatureControl';
import { bindRenderMotion } from '@/systems/flight/renderMotion';
import { transmissions } from './transmissions';
import Phaser from 'phaser';
import { getActiveSection, getSectionProgress, isLastLevel } from '@/config/LevelsConfig';
import { getGameplayDifficultyTier } from '@/config/gameplayDifficulty';
import { getMainGunProfile } from '@/config/shipSystems';
import { Player } from '@/entities/Player';
import { savePolicy, storyFlight } from '@/systems/expedition/modes';
import type { EnemyBase } from '@/entities/enemies/EnemyBase';
import type { Boss } from '@/entities/enemies/Boss';
import { audioManager } from '@/systems/AudioManager';
import { EffectsManager } from '@/systems/EffectsManager';
import { HitStop } from '@/systems/HitStop';
import { HUD } from '@/systems/HUD';
import { InputManager } from '@/systems/InputManager';
import { LevelManager } from '@/systems/LevelManager';
import { MobileControls } from '@/systems/MobileControls';
import { ParallaxBackground } from '@/systems/ParallaxBackground';
import { noteRunDifficulty, getPlayerState, updatePlayerState } from '@/systems/PlayerState';
import { checkpoint as saveCheckpoint } from '../shared/checkpoint';
import { createShipLabel } from '@/systems/effects/ephemeralOverlayTweens';
import { onHardwareKeyboardDetected, onKeyboardHints } from '@/systems/hardwareKeyboardDetection';
import { createRunVariation } from '@/systems/runVariation';
import { runBestEffort } from '@/utils/runBestEffort';
import { endRun } from '../shared/endRun';
import { ensureSceneRegistered, advanceScene } from '../sceneRegistry';
import { NEON_TEXT } from '@/ui/neonTheme';
import { GameSceneFlowController, type GameSceneFlowContext } from './GameSceneFlowController';
import { bindSceneEvents, createCombatHandlers } from './combatFeedbackHandlers';
import { createPauseController } from './createPauseController';
import { createPoolsAndGameplaySystems } from './createPoolsAndGameplaySystems';
import { createSignatureLight } from './spectacle/signatureLight';
import { createFlightLandscape } from './flightLandscape';
import { CampaignDirector } from '@/systems/narrative/CampaignDirector';
import { Battlefield } from '@/systems/battle/Battlefield';
import { createGameplayFrame } from './gameplayFrameBehavior';
import { showControlsHint } from './showControlsHint';
import { GameplayClock, runGameSceneUpdateFrame } from './updateFrame';
import { syncPlayerBounds, syncSceneViewport } from './flightViewport';
import { getPlayerSpawnPoint } from '@/utils/layout';

function createSector(scene: Phaser.Scene, getGameplayNow: () => number) {
  const state = noteRunDifficulty(scene.registry, getGameplayDifficultyTier());
  const flow = new GameSceneFlowController();
  flow.reset(state.remainingLives);
  const levelManager = new LevelManager();
  levelManager.init(state.level, state.voyage, state);
  const levelConfig = levelManager.getLevelConfig();
  const variation = createRunVariation(state.runSeed, state.level);
  const section = getActiveSection(levelConfig, 0);
  const progress = section ? getSectionProgress(section, 0) : 0;
  audioManager.init();

  scene.cameras.main.setBackgroundColor(levelConfig.bgColor);
  const { inset } = syncSceneViewport(scene);
  const spawn = getPlayerSpawnPoint(scene);
  const parallax = new ParallaxBackground();
  parallax.create(scene, state.level, variation.sky, inset);
  parallax.setSectionAtmosphere(section, progress);
  const effectsManager = new EffectsManager(scene);

  const mobileControls = new MobileControls();
  mobileControls.create(scene);
  const inputManager = new InputManager();
  inputManager.create(scene, mobileControls);
  const player = new Player(scene, spawn.x, spawn.y);
  player.applyState(state);
  effectsManager.signature = createSignatureLight(scene, player);
  syncPlayerBounds(player);
  const systems = createPoolsAndGameplaySystems({
    scene,
    player,
    effectsManager,
    levelConfig,
    state,
    mirrored: variation.mirrored,
    isTerminalTransitionActive: () => flow.isTerminalTransitionActive(),
    getGameplayNow,
  });
  const fleet: EnemyBase[] = [];
  const landscape = createFlightLandscape(
    scene,
    levelManager,
    parallax,
    effectsManager,
    systems.scoreManager,
    player,
    state,
    () => systems.enemyPool.getHulls(fleet)
  );
  const hud = new HUD();
  hud.create(scene, levelConfig);
  const voyage = state.voyage;
  const prefix =
    voyage?.mode === 'daily'
      ? `DAY ${voyage.leg}/3`
      : voyage?.mode === 'frontier'
        ? `WAVE ${voyage.leg}`
        : voyage
          ? 'NG+'
          : '';
  hud.showLevelAnnouncement(prefix ? prefix + ' · ' + levelConfig.name : levelConfig.name, state.level);

  hud.updateShields(player.shields);
  return {
    scene,
    voyage,
    campaign: storyFlight(voyage),
    flow,
    levelManager,
    parallax,
    effectsManager,
    mobileControls,
    inputManager,
    player,
    landscape,
    hud,
    ...systems,
  };
}

export type Flight = ReturnType<typeof createSector>;

function bindFlightControls(
  { scene, mobileControls, parallax, hud, picketTurrets, landscape, player, effectsManager, waveManager }: Flight,
  getBoss: () => Boss | null
) {
  const resize = () => {
    const { width, height, inset, scaleX, scaleY } = syncSceneViewport(scene, player);
    effectsManager.reframeWarnings(scaleX, scaleY);
    waveManager.reframePendingSpawns(scaleX, scaleY);
    parallax.resize(width, height, inset);
    const boss = getBoss();
    boss?.layout();
    if (boss?.twin?.active) boss.twin.layout();
    mobileControls.relayout();
    hud.relayout();
    picketTurrets.relayout();
    landscape.layout();
  };
  // Only a real touch hands control back after a keypress, even on hybrid devices.
  const suppress = () => mobileControls.setTouchSteeringSuppressed(true);
  const restore = (pointer: Phaser.Input.Pointer) => {
    if (pointer.wasTouch) mobileControls.setTouchSteeringSuppressed(false);
  };
  const unsubscribe = onHardwareKeyboardDetected(suppress);
  const unsubscribeHints = onKeyboardHints(() => mobileControls.showKeyboardHints());
  const keydown = (event: KeyboardEvent) => {
    // After resume or blur Phaser has reset its held keys and treats a repeat as a fresh press.
    if (event.repeat && (event.code === 'Escape' || event.code === 'KeyQ')) event.stopPropagation();
  };
  window.addEventListener('keydown', keydown, true);
  scene.input.on('pointerdown', restore);
  scene.input.keyboard?.on('keydown', suppress);
  scene.scale.on(Phaser.Scale.Events.RESIZE, resize);
  return () => {
    unsubscribe();
    unsubscribeHints();
    window.removeEventListener('keydown', keydown, true);
    scene.input.off('pointerdown', restore);
    scene.input.keyboard?.off('keydown', suppress);
    scene.scale.off(Phaser.Scale.Events.RESIZE, resize);
    scene.game.canvas.parentElement?.style.removeProperty('--flight-inset');
  };
}

export type GameplaySession = ReturnType<typeof createGameplaySession>;

/** Everything below lives for one entry into a sector, including a retry or a loaded checkpoint. */
export function createGameplaySession(scene: Phaser.Scene) {
  const gameplayClock = new GameplayClock();
  const unbindMotion = bindRenderMotion(scene);
  const flight = createSector(scene, () => gameplayClock.now);
  const checkpoint = getPlayerState(scene.registry);
  const calls = transmissions(flight);
  const sector = { ...flight, calls, director: new CampaignDirector(scene.registry, calls) };
  const {
    player,
    flow,
    levelManager,
    hud,
    shipSystems,
    grazeSurge,
    effectsManager,
    mobileControls,
    scoreManager,
    collisionManager,
    lastLifeHelperWing,
    picketTurrets,
    parallax,
    landscape,
    enemyPool,
  } = sector;
  let boss: Boss | null = null;
  const getBoss = () => boss;
  const stopPlayerMotion = () => {
    const body = player.body as Phaser.Physics.Arcade.Body | null;
    if (!body) return;
    player.isMovingUp = false;
    player.thrustX = player.thrustY = 0;
    player.setAcceleration(0, 0);
    body.stop();
  };
  const pauseStateController = createPauseController({
    scene,
    hull: player.hull,
    mobileControls,
    stopPlayerMotion,
    canSaveCurrentRun: () => savePolicy(sector.voyage) !== 'none' && !flow.isGameplayLocked() && player.isAlive,
    checkpoint,
    shipSystems,
  });
  mobileControls.setPauseButtonHandler(() => pauseStateController.togglePauseRequest(flow.isGameplayLocked()));
  const unbindControls = bindFlightControls(sector, getBoss);
  const battle = new Battlefield(sector, getBoss);
  const opening = sector.campaign && levelManager.currentLevel === 1;
  const gunSwap = shipSystems.getGun() !== null;
  showControlsHint(scene, sector.inputManager, {
    mobile: () => mobileControls.showsTouchHints(),
    gunSwap,
    incoming: () => battle.incomingCount > 0,
    firstContact: opening ? () => battle.hasContacts : undefined,
    ability: player.hull.ability,
  });
  effectsManager.attachEngine(player);

  const pauseScene = () => scene.physics.world.pause();
  const resumeScene = () => scene.physics.world.resume();
  const hitStop = new HitStop({
    isPaused: () => scene.physics.world.isPaused,
    pause: pauseScene,
    resume() {
      // A missed display frame at release would otherwise feed a large delta
      // into both following steps. Flush only the smoothing window so physics
      // and the gameplay clock resume on the same delivered intervals.
      const loop = scene.game.loop;
      const normal = loop.panicMax;
      loop.panicMax = loop.deltaSmoothingMax;
      loop.resetDelta();
      loop.panicMax = normal;
      resumeScene();
    },
    isHeldElsewhere: () => pauseStateController.isGameplayPaused() || flow.isRespawnScenePaused(),
  });
  let dueling = false;

  const signature = signatureControl(
    player.hull.ability,
    shipSystems.signature,
    () => pauseStateController.isGameplayPaused() || flow.isGameplayLocked() || !player.isAlive,
    gunSwap
  );
  /** What the pilot sees as the sector closes. The crossing opens from the same colour. */
  let veil: number | undefined;
  const flowContext: GameSceneFlowContext = {
    ...sector,
    registry: scene.registry,
    stopPlayerMotion,
    runBestEffort,
    pauseScene,
    resumeScene: () => {
      if (!pauseStateController.isGameplayPaused()) resumeScene();
    },
    leaveSector: (complete) => {
      // Departure settles the convoy, pilot observation and escort outcome.
      battle.depart();
      persistHelperWingState();
      saveCheckpoint(scene, isLastLevel(levelManager.currentLevel) ? 'escape' : 'orbit');
      collisionManager.clearPlayerHazards();
      audioManager.startMusic('ambient');
      // Use the existing departure fade to load the crossing. The normal start
      // path retries a failed import and owns the error banner.
      void ensureSceneRegistered(scene, 'Passage').catch(() => {});
      const { hold, fade, colour } = landscape.depart();
      let left = false;
      const leave = (after: number) => {
        if (left) return;
        left = true;
        veil = colour;
        scene.cameras.main.fadeOut(after, colour >> 16, (colour >> 8) & 255, colour & 255);
        scene.time.delayedCall(after, complete);
      };
      scene.time.delayedCall(hold, () => leave(fade));
      // The wreck is worth watching once. Enter moves on.
      scene.input.keyboard?.once('keydown-ENTER', () => leave(180));
    },
    startScene: (key) =>
      key === 'GameOver'
        ? endRun(scene, key)
        : advanceScene(scene, key, { elapsed: landscape.forecast?.elapsed, sky: parallax.handoff(), veil }),
    getPlayerRespawnPosition: () => getPlayerSpawnPoint(scene),
  };
  const persistHelperWingState = () =>
    updatePlayerState(scene.registry, { helperWing: lastLifeHelperWing.capturePersistentState() });
  const syncLastLifeHelperWingState = () => lastLifeHelperWing.updateLastLifeState(flow.getRemainingLives());
  const handlers = createCombatHandlers({
    ...sector,
    handlePlayerDeath: (source) => flow.handlePlayerDeath(flowContext, source),
    queueLevelComplete: () => flow.queueLevelComplete(flowContext),
    isPlayerDeathTransitionActive: () => flow.isPlayerDeathTransitionActive(),
    getBoss,
    setBoss: (next) => {
      boss = next;
    },
    persistHelperWingState,
    syncLastLifeHelperWingState,
    getGameplayNow: () => gameplayClock.now,
    hitStop: (duration) => hitStop.trigger(duration),
  });
  const unbindEvents = bindSceneEvents(scene.events, handlers);
  // A checkpoint on its last life can emit a helper-wing announcement immediately.
  syncLastLifeHelperWingState();

  const frame = createGameplayFrame({
    branches: checkpoint.branches,
    ...sector,
    pauseStateController,
    getBoss,
    updateRoute: landscape.update,
    drift: landscape.drift,
    updateTactics: (time, delta, duel) => {
      dueling = duel;
      if (duel || levelManager.hasBossSpawned()) landscape.weather(delta);
      return battle.update(time, delta, duel, signature.consume());
    },
    gunSwapFeedback: {
      swapped: (gun) => {
        createShipLabel(scene, player.x, player.y, getMainGunProfile(gun).name, NEON_TEXT.cyan);
        audioManager.playSfx('gunSwap');
      },
      denied: () => audioManager.playSfx('uiClick'),
    },
    events: scene.events,
    findBulletTarget: (x, y) => {
      const flare = enemyPool.seekerDecoy;
      if (flare && flare.y < y && Math.abs(x - flare.x) < 145) return flare;
      const target = enemyPool.findNearestEnemyAhead(x, y);
      if (target) target.seekerUntil = gameplayClock.now + 500;
      return target;
    },
    updateHud: () => {
      hud.update(player.hp, player.maxHp, scoreManager.getScore(), levelManager.progress, flow.getRemainingLives());
      hud.updateChainMeter(scoreManager.getChainState(gameplayClock.now));
      hud.updateSurge(grazeSurge.getGaugeRatio());
      hud.updateGunCharge(shipSystems.getGun(), shipSystems.getGunCharge(), shipSystems.getHomeGun());
      hud.updateShields(player.shields);
    },
    shotDirection: new Phaser.Math.Vector2(),
    shotOrigin: new Phaser.Math.Vector2(),
    muzzleFlashOrigin: new Phaser.Math.Vector2(),
  });

  return {
    ...sector,
    gameplayClock,
    pauseStateController,
    getBoss,
    getLastFireTime: frame.getLastFireTime,
    update(delta: number) {
      const before = gameplayClock.now;
      runGameSceneUpdateFrame(frame, delta, gameplayClock, hitStop);
      signature.sync(opening && battle.incomingCount >= 6, gameplayClock.now);
      calls?.update(
        gameplayClock.now - before,
        pauseStateController.isGameplayPaused() || flow.isGameplayLocked(),
        levelManager.hasBossSpawned() || dueling
      );
    },
    destroy() {
      calls?.destroy();
      signature.destroy();
      battle.destroy();
      unbindEvents();
      unbindControls();
      unbindMotion();
      pauseStateController.destroy();
      mobileControls.destroy();
      persistHelperWingState();
      lastLifeHelperWing.destroy();
      picketTurrets.destroy();
      parallax.destroy();
      effectsManager.destroy();
      flow.shutdown(collisionManager);
    },
  };
}
