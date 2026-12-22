import {
  getPendingShipSystemSlot,
  getShipSystemSlot,
  setShipSystem,
  type ShipSystemSlotDef,
} from '../config/shipSystems';
import { openFleet } from '@/ui/fleet';
import { getShipHull, isShipHullUnlocked } from '@/config/shipHulls';
import { recoveredDrive } from '@/systems/expedition/rewards';
import { advanceToNextLevel } from '@/systems/expedition/progression';
import { checkpoint } from './shared/checkpoint';
import { queueWeather } from '@/systems/weather/weather';
import { offerSpecialisation, createSystemPickDialog, offerDrive } from './planetIntermission/systemPickDialog';
import { createSpecialGunIntroCard, isSpecialGunIntroDue } from './planetIntermission/specialGunIntro';
import { getGameplayDifficultyTier } from '@/config/gameplayDifficulty';
import Phaser from 'phaser';

import { SECTOR_PATHS } from '@/config/flightPaths';
import { createRunVariation } from '@/systems/runVariation';
import { getLevelConfig, isLastLevel } from '@/config/LevelsConfig';
import { refitOptions, type UpgradeEvaluation, type UpgradeKey } from '@/config/UpgradesConfig';
import { audioManager } from '@/systems/AudioManager';
import { getPlayerState, setPlayerState, getAvailableCredits, type PlayerStateData } from '@/systems/PlayerState';
import { isTouchMobileDevice } from '@/utils/device';
import { shouldShowTouchHints } from '@/systems/hardwareKeyboardDetection';
import { rebindSceneLifecycleHandlers } from '@/utils/sceneLifecycle';

import { queuePlanetPortrait } from './planetIntermission/planetPortraits';
import { getPlanetIntermissionProfile } from '@/config/planetSelectors';
import { createHangar } from './planetIntermission/hangar';
import { queueFilm } from './passage/vista';
import { createIntermissionBackdrop } from './planetIntermission/planetVisuals';
import { openFlightLog } from './planetIntermission/flightLogView';
import { createRefitView, type RefitView } from './planetIntermission/refitView';
import { registerRestartOnResize } from './shared/registerRestartOnResize';
import { prepareScene } from './sceneRegistry';
import { preparingFlight } from './transfer';
import { endRun } from './shared/endRun';
import { deckShipyard, finishShipyardLoading, queueShipyardAssets } from '@/utils/shipyardAssets';

/** Keys that navigate or modify rather than mean "carry on". */
const NON_PROCEED_KEYS = new Set([
  'Tab',
  'ShiftLeft',
  'ShiftRight',
  'ControlLeft',
  'ControlRight',
  'AltLeft',
  'AltRight',
  'MetaLeft',
  'MetaRight',
]);

export class PlanetIntermissionScene extends Phaser.Scene {
  private roster!: ReturnType<typeof deckShipyard>;
  private state!: PlayerStateData;
  private hangar?: ReturnType<typeof createHangar>;
  private view?: RefitView;
  /** The pick dialog or the special-gun card, whichever is open over the bay. */
  private dialog?: { destroy: () => void };
  /**
   * Set once the special-gun card is closed, so a resize restart of this visit does not show it again;
   * cleared on leaving, so the next run that reaches this bay sees it once more.
   */
  private specialGunIntroClosed = false;
  private returnToLand = false;
  private drivePick?: boolean;
  private transitioning = false;
  private pointerdownHandler?: () => void;
  private keydownHandler?: (event: KeyboardEvent) => void;

  constructor() {
    super({ key: 'PlanetIntermission' });
  }

  init(entry?: { stage?: string; drive?: boolean }): void {
    if (entry?.stage === 'refit') {
      this.drivePick = entry.drive;
      // Phaser reuses this object on resize, equipment changes and return from the planet.
      delete entry.stage;
    }
    if (this.returnToLand) this.saveRefit();
  }

  private saveRefit() {
    checkpoint(this, 'refit', this.drivePick);
  }

  preload(): void {
    // Usually cached from flight. Direct starts and failed downloads need a fresh request.
    const { level, hull } = getPlayerState(this.registry);
    this.roster = queueShipyardAssets(this, deckShipyard(hull, 'helper-ship', 'orbital', 'frontier', 'fittings'));
    queueFilm(this, hull);
    queueWeather(this, level);
    if (!this.textures.exists('deck')) this.load.image('deck', '/assets/planets/deck.webp');
    queuePlanetPortrait(this, level);
    // A resumed bay may never have flown the passage that caches the next sphere.
    queuePlanetPortrait(this, level + 1);
  }

  create(): void {
    if (!finishShipyardLoading(this, this.roster)) return;
    rebindSceneLifecycleHandlers(this, { onShutdown: this.handleSceneShutdown, context: this });
    registerRestartOnResize(this, () => !this.transitioning);
    audioManager.init();
    audioManager.startMusic('ambient');
    audioManager.setMusicIntensity(0.35);
    audioManager.flight.prepare('release');
    audioManager.flight.prepare('launch');
    this.state = getPlayerState(this.registry);
    this.transitioning = false;
    this.cameras.main.setBackgroundColor('#000011');

    const { level } = this.state;
    if (isLastLevel(level)) {
      this.transitioning = true;
      void endRun(this, 'Epilogue');
      return;
    }
    const credits = getAvailableCredits(this.state);
    const levelConfig = getLevelConfig(level);
    const profile = getPlanetIntermissionProfile(level);
    this.view = createRefitView({
      levelConfig,
      profile,
      state: this.state,
      onLand: () => this.transition('Surface'),
      returnToLand: this.returnToLand,
      onFleet: () => {
        this.view?.setInert(true);
        this.dialog = openFleet({
          active: getShipHull(this.state.hull),
          refit: this.state,
          hot: this.drivePick,
          equip: (ship, discipline) => {
            if (!isShipHullUnlocked(ship.id)) return false;
            if (this.state.level === 2 && ship.id !== getShipHull(this.state.hull).id)
              this.specialGunIntroClosed = false;
            setPlayerState(this.registry, { ...this.state, hull: ship.id, discipline });
            this.saveRefit();
            this.scene.restart();
            return true;
          },
          close: () => {
            this.closeDialog();
            this.view?.setInert(false);
          },
        });
      },
      onLog: () => {
        this.view?.setInert(true);
        this.dialog = openFlightLog(this.state, () => {
          this.closeDialog();
          this.view?.setInert(false);
        });
      },
      onTune:
        recoveredDrive(this.state) || (level === 1 && getGameplayDifficultyTier() === 'normal')
          ? () => this.tuneDrive()
          : undefined,
      credits,
      nextApproach: SECTOR_PATHS[level].paths[createRunVariation(this.state.runSeed, level + 1).sky.pathIndex].name,
      summary: `Level ${level} complete. ${credits} credits available for upgrades.`,
      evaluations: this.evaluate(),
      onBuy: (key) => this.tryBuyUpgrade(key),
      onSwapSystem: (slot) => this.openSystemPick(getShipSystemSlot(slot)),
      onContinue: () => this.transition('Game'),
    });

    this.returnToLand = false;
    const grid = createIntermissionBackdrop(this, levelConfig, level);
    this.hangar = createHangar(this, this.state, this.view.planetSlot, profile.light, grid);
    this.bindContinueInputs();
    this.offerSpecialGunIntro();
  }

  /** Before the first sector with a swap, a card explains the special guns before the shop opens. */
  private offerSpecialGunIntro(): void {
    if (this.specialGunIntroClosed || !isSpecialGunIntroDue(this.state.level)) {
      this.offerShipSystemPick();
      return;
    }
    this.view?.setInert(true);
    const touch = shouldShowTouchHints(isTouchMobileDevice());
    this.dialog = createSpecialGunIntroCard(touch, getShipHull(this.state.hull).homeGun, () => {
      this.closeDialog();
      this.specialGunIntroClosed = true;
      audioManager.playUi();
      this.offerShipSystemPick();
    });
  }

  /**
   * A free ship-system pick is offered before the shop whenever one is due; the run waits for it. Once
   * none is due, the bay lists the run's picks so the player can swap them.
   */
  private offerShipSystemPick(): void {
    const slot = getPendingShipSystemSlot(this.state.level, this.state.systems);
    if (slot) {
      this.openSystemPick(slot);
      return;
    }
    if (this.drivePick === undefined && recoveredDrive(this.state)) {
      this.tuneDrive();
      return;
    }
    this.view?.showSystems(this.state.systems, !!this.drivePick);
    this.view?.setInert(false);
  }

  private tuneDrive() {
    this.view?.setInert(true);
    this.dialog = offerDrive(
      (hot) => {
        this.drivePick = hot;
        this.saveRefit();
        this.closeDialog();
        audioManager.playUi('uiConfirm');
        this.offerShipSystemPick();
      },
      this.drivePick,
      this.state.level === 1
    );
  }

  /** The pick dialog for `slot`: its first pick, or a free swap when the slot already has one. */
  private openSystemPick(slot: ShipSystemSlotDef): void {
    const current = this.state.systems[slot.slot];
    this.view?.setInert(true);
    this.dialog = createSystemPickDialog(slot, this.state.systems, (id) => {
      this.closeDialog();
      if (id !== current) {
        this.state.systems = setShipSystem(this.state.systems, slot.slot, id);
        this.hangar?.install();
        setPlayerState(this.registry, this.state);
        this.saveRefit();
        audioManager.playUi('uiConfirm');
      } else audioManager.playUi();
      // A late start can owe more than one pick: offer the next before the shop opens.
      this.offerShipSystemPick();
    });
  }

  private closeDialog(): void {
    this.dialog?.destroy();
    this.dialog = undefined;
  }

  private evaluate(): UpgradeEvaluation[] {
    return refitOptions(
      this.state.level,
      getAvailableCredits(this.state),
      this.state.upgrades,
      getGameplayDifficultyTier(),
      this.state.branches
    );
  }

  /**
   * A tap on the canvas (anywhere but a card or CONTINUE) carries on. Escape and any plain key carry on
   * too; arrows, Enter and Space pick and buy upgrades instead. Keys a focused control uses never get here.
   */
  private bindContinueInputs(): void {
    this.pointerdownHandler = () => this.transition('Game');
    this.keydownHandler = (event: KeyboardEvent) => {
      if (
        this.transitioning ||
        this.dialog ||
        event.repeat ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        NON_PROCEED_KEYS.has(event.code)
      )
        return;
      if (event.target instanceof Element && event.target.closest('input, select, textarea')) return;
      if (!this.view?.handleUnfocusedKey(event.code)) this.transition('Game');
    };
    this.input.on('pointerdown', this.pointerdownHandler);
    this.input.keyboard?.on('keydown', this.keydownHandler);
  }

  update(_time: number, delta: number) {
    this.hangar?.update(delta);
  }

  private handleSceneShutdown(): void {
    this.closeDialog();
    this.view?.destroy();
    this.view = undefined;
    this.hangar?.destroy();
    this.hangar = undefined;
    if (this.pointerdownHandler) this.input.off('pointerdown', this.pointerdownHandler);
    if (this.keydownHandler) this.input.keyboard?.off('keydown', this.keydownHandler);
    this.pointerdownHandler = this.keydownHandler = undefined;
    this.transitioning = false;
  }

  private tryBuyUpgrade(upgradeKey: UpgradeKey): void {
    const evaluation = this.evaluate().find((entry) => entry.upgrade.key === upgradeKey);
    if (this.transitioning || !evaluation?.canPurchase) return;

    if (evaluation.branch) {
      this.view?.setInert(true);
      this.dialog = offerSpecialisation(evaluation, this.state.hull ?? 'vanguard', this.state.branches, (part) => {
        this.closeDialog();
        this.view?.setInert(false);
        if (!part) return;
        this.state.branches = { ...this.state.branches, [upgradeKey]: part.id };
        this.install(evaluation, part.name + ' installed.');
      });
      return;
    }
    const rank = ++this.state.upgrades[upgradeKey];
    this.install(evaluation, `${evaluation.upgrade.name} upgraded to level ${rank}.`);
  }

  private install(evaluation: UpgradeEvaluation, message: string) {
    this.state.creditsSpent += evaluation.cost;
    this.hangar?.install();
    setPlayerState(this.registry, this.state);
    this.saveRefit();
    audioManager.playUi('uiConfirm');
    const credits = getAvailableCredits(this.state);
    this.view?.refresh(credits, this.evaluate(), evaluation.upgrade.key, `${message} ${credits} credits remaining.`);
  }

  private async transition(key: 'Game' | 'Surface') {
    if (this.transitioning || this.dialog || !this.hangar) return;
    this.transitioning = true;
    this.view?.setInert(true);
    audioManager.playUi();
    const stopLoading = key === 'Game' && preparingFlight(this);
    const ready = await prepareScene(this, key);
    if (stopLoading) stopLoading();
    if (ready === undefined) return;
    if (!ready) {
      this.transitioning = false;
      this.view?.setInert(false);
      return;
    }
    if (key === 'Surface') {
      this.returnToLand = true;
      return this.scene.start(key, { bay: true });
    }
    this.specialGunIntroClosed = false;
    this.input.keyboard?.resetKeys();
    this.view?.leave();

    this.hangar.launch(() => {
      advanceToNextLevel(this.registry, this.drivePick);
      this.drivePick = undefined;
      checkpoint(this);
      this.scene.start(key, { from: this.state.level });
    });
  }
}
