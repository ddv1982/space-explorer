import {
  getPendingShipSystemSlot,
  getShipSystemSlot,
  setShipSystem,
  type ShipSystemSlotDef,
} from '../config/shipSystems';
import { hasSurvey, surveyBit } from '@/config/expedition';
import { createSystemPickDialog, offerDrive } from './planetIntermission/systemPickDialog';
import { createSpecialGunIntroCard, isSpecialGunIntroDue } from './planetIntermission/specialGunIntro';
import { getGameplayDifficultyTier } from '@/config/gameplayDifficulty';
import Phaser from 'phaser';

import { SECTOR_PATHS } from '@/config/flightPaths';
import { createRunVariation } from '@/systems/runVariation';
import { getLevelConfig, getTotalLevels, isLastLevel } from '@/config/LevelsConfig';
import { evaluateUpgrades, type UpgradeEvaluation, type UpgradeKey } from '@/config/UpgradesConfig';
import { audioManager } from '@/systems/AudioManager';
import {
  advanceToNextLevel,
  getPlayerState,
  getRunSummary,
  setPlayerState,
  getAvailableCredits,
  type PlayerStateData,
} from '@/systems/PlayerState';
import { AUTOSAVE_SLOT_ID, createSaveSlotRecord, writeSaveSlot } from '@/systems/SaveSlotStorage';
import { WarpTransition } from '@/systems/WarpTransition';
import { measureInGame } from '@/ui/dom';
import { isTouchMobileDevice } from '@/utils/device';
import { isHardwareKeyboardDetected } from '@/systems/hardwareKeyboardDetection';
import { rebindSceneLifecycleHandlers } from '@/utils/sceneLifecycle';

import { queuePlanetPortrait } from './planetIntermission/planetPortraits';
import { getPlanetIntermissionProfile } from './planetIntermission/planetProfiles';
import { createHangar } from './planetIntermission/hangar';
import { queueFilm } from './passage/vista';
import { createIntermissionBackdrop } from './planetIntermission/planetVisuals';
import { createRefitView, type RefitView } from './planetIntermission/refitView';
import { registerRestartOnResize } from './shared/registerRestartOnResize';
import { startRegisteredScene } from './sceneRegistry';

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
  private state!: PlayerStateData;
  private hangar?: ReturnType<typeof createHangar>;
  private warpTransition!: WarpTransition;
  private view?: RefitView;
  /** The pick dialog or the special-gun card, whichever is open over the bay. */
  private dialog?: { destroy: () => void };
  /**
   * Set once the special-gun card is closed, so a resize restart of this visit does not show it again;
   * cleared on leaving, so the next run that reaches this bay sees it once more.
   */
  private specialGunIntroClosed = false;
  private drivePick?: boolean;
  private transitioning = false;
  private pointerdownHandler?: () => void;
  private keydownHandler?: (event: KeyboardEvent) => void;

  constructor() {
    super({ key: 'PlanetIntermission' });
  }

  preload(): void {
    // Usually cached from flight. Direct starts and failed downloads need a fresh request.
    queueFilm(this);
    if (!this.textures.exists('deck')) this.load.image('deck', '/assets/planets/deck.webp');
    queuePlanetPortrait(this, getPlayerState(this.registry).level);
  }

  create(): void {
    rebindSceneLifecycleHandlers(this, { onShutdown: this.handleSceneShutdown, context: this });
    registerRestartOnResize(this, () => !this.transitioning);
    audioManager.init();
    audioManager.startMusic('ambient');
    audioManager.setMusicIntensity(0.35);
    audioManager.playSfx('levelComplete');
    this.state = getPlayerState(this.registry);
    this.transitioning = false;
    this.cameras.main.setBackgroundColor('#000011');

    const { level } = this.state;
    if (isLastLevel(level)) {
      startRegisteredScene(this, 'Epilogue');
      return;
    }
    const credits = getAvailableCredits(this.state);
    const levelConfig = getLevelConfig(level);
    const profile = getPlanetIntermissionProfile(level);
    const nextLevelName = getLevelConfig(level + 1).name;
    this.view = createRefitView({
      levelConfig,
      profile,
      level,
      totalLevels: getTotalLevels(),
      surveys: this.state.surveys ?? 0,
      passages: this.state.passages ?? 0,
      credits,
      nextApproach: SECTOR_PATHS[level].paths[createRunVariation(this.state.runSeed, level + 1).sky.pathIndex].name,
      continueLabel: `Continue to ${nextLevelName}`,
      summary: `Level ${level} complete. ${credits} credits available for upgrades.`,
      evaluations: this.evaluate(),
      onBuy: (key) => this.tryBuyUpgrade(key),
      onSwapSystem: (slot) => this.openSystemPick(getShipSystemSlot(slot)),
      onContinue: () => this.continueToNextLevel(),
    });

    // The bay shares the same reserved space in portrait and landscape.
    const slot = measureInGame(this, this.view.planetSlot);
    createIntermissionBackdrop(this, levelConfig, level);
    const x = slot.left + slot.width / 2,
      y = slot.top + slot.height / 2,
      d = Math.min(slot.width, slot.height);
    this.hangar = createHangar(this, this.state, x, y, d, profile.light);
    this.warpTransition = new WarpTransition();
    this.warpTransition.create(this);
    this.warpTransition.setAccentColor(profile.light);
    this.bindContinueInputs();
    this.offerSpecialGunIntro();
  }

  /** Before the first sector that flies Lance, a card explains the special guns before the shop opens. */
  private offerSpecialGunIntro(): void {
    if (this.specialGunIntroClosed || !isSpecialGunIntroDue(this.state.level)) {
      this.offerShipSystemPick();
      return;
    }
    this.view?.setInert(true);
    const touch = isTouchMobileDevice() && !isHardwareKeyboardDetected();
    this.dialog = createSpecialGunIntroCard(touch, () => {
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
    if (
      this.drivePick === undefined &&
      this.state.level >= 3 &&
      hasSurvey(this.state.passages ?? 0, surveyBit(this.state.level, 2))
    ) {
      this.view?.setInert(true);
      this.dialog = offerDrive((hot) => {
        this.drivePick = hot;
        this.closeDialog();
        audioManager.playUi('uiConfirm');
        this.offerShipSystemPick();
      });
      return;
    }
    this.view?.showSystems(this.state.systems);
    this.view?.setInert(false);
  }

  /** The pick dialog for `slot`: its first pick, or a free swap when the slot already has one. */
  private openSystemPick(slot: ShipSystemSlotDef): void {
    const current = this.state.systems[slot.slot];
    this.view?.setInert(true);
    this.dialog = createSystemPickDialog(slot, current, (id) => {
      this.closeDialog();
      if (id !== current) {
        this.state.systems = setShipSystem(this.state.systems, slot.slot, id);
        setPlayerState(this.registry, this.state);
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
    return evaluateUpgrades(
      this.state.level,
      getAvailableCredits(this.state),
      this.state.upgrades,
      getGameplayDifficultyTier() === 'high'
    );
  }

  /**
   * A tap on the canvas (anywhere but a card or CONTINUE) carries on. Escape and any plain key carry on
   * too; arrows, Enter and Space pick and buy upgrades instead. Keys a focused control uses never get here.
   */
  private bindContinueInputs(): void {
    this.pointerdownHandler = () => this.continueToNextLevel();
    this.keydownHandler = (event: KeyboardEvent) => {
      if (this.transitioning || this.dialog || event.repeat || NON_PROCEED_KEYS.has(event.code)) return;
      if (event.target instanceof Element && event.target.closest('input, select, textarea')) return;
      if (!this.view?.handleUnfocusedKey(event.code)) this.continueToNextLevel();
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
    this.hangar = undefined;
    if (this.pointerdownHandler) this.input.off('pointerdown', this.pointerdownHandler);
    if (this.keydownHandler) this.input.keyboard?.off('keydown', this.keydownHandler);
    this.pointerdownHandler = this.keydownHandler = undefined;
    this.transitioning = false;
  }

  private tryBuyUpgrade(upgradeKey: UpgradeKey): void {
    const evaluation = this.evaluate().find((entry) => entry.upgrade.key === upgradeKey);
    if (this.transitioning || !evaluation?.canPurchase) return;

    this.state.creditsSpent += evaluation.cost;
    this.state.upgrades[upgradeKey] += 1;
    this.hangar?.install();
    setPlayerState(this.registry, this.state);
    audioManager.playUi('uiConfirm');
    const credits = getAvailableCredits(this.state);
    this.view?.refresh(
      credits,
      this.evaluate(),
      upgradeKey,
      `${evaluation.upgrade.name} upgraded to level ${this.state.upgrades[upgradeKey]}. ${credits} credits remaining.`
    );
  }

  private continueToNextLevel(): void {
    if (this.transitioning || this.dialog) return;
    this.transitioning = true;
    this.specialGunIntroClosed = false;
    audioManager.playUi();
    this.view?.leave();

    this.warpTransition.play(() => {
      advanceToNextLevel(this.registry);
      if (this.drivePick) {
        const next = getPlayerState(this.registry);
        setPlayerState(this.registry, { ...next, hotLaunch: true, currentHp: next.currentHp - 1 });
      }
      this.drivePick = undefined;
      // Saving progress is manual from the pause panel, so closing the tab would lose this refit's
      // picks and purchases without it. Best effort: a failed write must not block the next sector.
      if (!this.state.voyage)
        writeSaveSlot(
          createSaveSlotRecord(AUTOSAVE_SLOT_ID, getPlayerState(this.registry), getRunSummary(this.registry))
        );
      startRegisteredScene(this, 'Game');
    }, this.hangar?.launch());
  }
}
