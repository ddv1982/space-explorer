import { idleWarmup } from '@/utils/idleWarmup';
import { prepareOpening } from './shared/openingFilm';
import Phaser from 'phaser';
import { getSelectedShipHull } from '@/config/shipHulls';
import { deckShipyard, queueShipyardAssets, finishShipyardLoading } from '@/utils/shipyardAssets';
import { getLevelConfig } from '../config/LevelsConfig';
import { menuActions } from './menuScene/actions';
import { listSaveSlots, ownAutosave, ownsAutosave, readSaveSlot } from '@/systems/SaveSlotStorage';
import { ParallaxBackground } from '../systems/ParallaxBackground';
import {
  getPlayerMaxHp,
  getPlayerState,
  resetPlayerState,
  resetRunSummary,
  setPlayerState,
  setRunSummary,
  type PlayerStateData,
} from '../systems/PlayerState';
import { audioManager } from '../systems/AudioManager';
import { startFreshRun, startPreparedRun, startExpedition } from './shared/startRun';
import { ensureSceneRegistered, startRegisteredScene, prepareScene } from './sceneRegistry';
import { createRunSeed } from '../systems/runVariation';
import { rebindSceneLifecycleHandlers } from '../utils/sceneLifecycle';
import { onSceneResize } from './shared/registerRestartOnResize';
import { resolveDevLevelJump } from './menuScene/devLevelJump';
import { createMenuHero, placeMenuHero, queueHeroPortrait, type MenuHero } from './menuScene/hero';
import { createMenuVista, type MenuVista } from './menuScene/vista';
import { createMenuView, type MenuView } from './menuScene/menuView';
import { measureInGame } from '../ui/dom';

export class MenuScene extends Phaser.Scene {
  private parallax!: ParallaxBackground;
  private view: MenuView | null = null;
  private hero: MenuHero | null = null;
  private vista: MenuVista | null = null;
  private devLevelJumpConsumed = false;
  private cancelIdleWarmup?: () => void;

  constructor() {
    super({ key: 'Menu' });
  }

  private roster!: ReturnType<typeof deckShipyard>;
  preload() {
    this.roster = queueShipyardAssets(this, deckShipyard(getSelectedShipHull()));
    queueHeroPortrait(this);
  }

  create(entry: { focus?: 'atlas' | 'hangar' }): void {
    if (!finishShipyardLoading(this, this.roster)) return;
    const menuConfig = getLevelConfig(1);
    rebindSceneLifecycleHandlers(this, { onShutdown: this.handleSceneShutdown, context: this });
    this.cameras.main.setBackgroundColor(menuConfig.bgColor);
    audioManager.init();
    audioManager.startMusic('ambient');
    audioManager.setMusicIntensity(0.9);
    this.parallax = new ParallaxBackground();
    this.parallax.create(this, 1);
    const deck = menuActions({
      click: (confirm) => {
        audioManager.init();
        audioManager.playUi(confirm ? 'uiConfirm' : 'uiClick');
      },
      status: (message, error) => this.refreshSaveSlots(message, error),
      showHull: () => this.scene.restart({ focus: 'hangar' }),
      launch: () => startFreshRun(this),
      atlas: () => startRegisteredScene(this, 'Surface', undefined, {}),
      expedition: (mode, seed) => startExpedition(this, mode, seed),
      resume: async ({ playerState, runSummary, stage, drive, id, savedAt }) => {
        const key = stage === 'refit' ? 'PlanetIntermission' : stage ? 'Passage' : 'Game';
        ownAutosave(this.registry);
        // Resolve shared flight dependencies through the bounded loader before a cold crossing.
        let ready = await prepareScene(this, 'Game');
        if (ready && stage) ready = await prepareScene(this, key);
        if (!ready) return ready;
        if (readSaveSlot(id)?.savedAt !== savedAt || !ownsAutosave(this.registry)) {
          this.refreshSaveSlots('Checkpoint changed. Select it again.', true);
          return false;
        }
        setPlayerState(this.registry, playerState);
        setRunSummary(this.registry, runSummary);
        this.scene.start(key, { stage, drive });
        return true;
      },
    });
    // Keep the live menu, open dialogs and native keyboard focus across breakpoints.
    onSceneResize(this, deck.canRestart, () => {
      this.parallax.resize(this.scale.width, this.scale.height);
      this.vista?.resize();
      this.placeHero();
    });
    this.vista = createMenuVista(this);
    this.view = createMenuView(deck.handlers, entry?.focus);
    this.view.refreshSlots(listSaveSlots());
    this.view.setStatus('');
    this.placeHero();
    this.input.keyboard?.on('keydown-ESC', this.closePanel, this);
    if (!import.meta.env.DEV) this.scheduleSceneWarmup();
    if (import.meta.env.DEV && !this.devLevelJumpConsumed) {
      const jump = resolveDevLevelJump(window.location.search);
      if (jump)
        deck.start(() => {
          this.devLevelJumpConsumed = true;
          resetPlayerState(this.registry);
          resetRunSummary(this.registry);
          const baseState = getPlayerState(this.registry);
          const jumpState: PlayerStateData = {
            ...baseState,
            ...(jump.hull ? { hull: jump.hull } : {}),
            level: jump.level,
            upgrades: jump.upgrades,
            systems: jump.systems,
            ...(jump.branches ? { branches: jump.branches } : {}),
            runSeed: jump.runSeed ?? createRunSeed(),
            currentShields: jump.upgrades.shield,
            remainingLives: 3,
          };
          jumpState.currentHp = getPlayerMaxHp(jumpState);
          setPlayerState(this.registry, jumpState);
          ownAutosave(this.registry);
          return startPreparedRun(this);
        });
    }
  }

  /** The hero ship flies in the band the HTML layout leaves empty between the title and the launch controls. */
  private placeHero() {
    if (!this.view) return;
    this.hero?.destroy();
    const slot = this.view.heroSlot;
    const maxShipHeight = Number(getComputedStyle(slot).getPropertyValue('--hero-max')) || 230;
    this.hero = createMenuHero(this, placeMenuHero(measureInGame(this, slot), maxShipHeight));
  }

  private closePanel(): void {
    this.view?.closePanel();
  }

  update(_time: number, delta: number): void {
    this.parallax?.update(delta);
    this.hero?.update(delta);
    this.vista?.update(delta);
  }

  private refreshSaveSlots(message: string, isError = false) {
    if (this.view?.refreshSlots(listSaveSlots())) this.placeHero();
    this.view?.setStatus(message, isError);
  }

  /** Fetches the prologue, its film and the game while the menu is idle, so launch never waits for them. */
  private scheduleSceneWarmup(): void {
    this.cancelIdleWarmup?.();
    this.cancelIdleWarmup = idleWarmup(() => {
      this.cancelIdleWarmup = undefined;
      void ensureSceneRegistered(this, 'Prologue')
        // The pilot may have left for the Atlas or a sector by now.
        .then(() => (this.view ? prepareOpening() : undefined))
        .catch(() => {});
      void ensureSceneRegistered(this, 'Game').catch(() => {});
    });
  }

  private handleSceneShutdown(): void {
    this.cancelIdleWarmup?.();
    this.cancelIdleWarmup = undefined;
    this.input.keyboard?.off('keydown-ESC', this.closePanel, this);
    this.view?.destroy();
    this.view = null;
    this.parallax?.destroy();
    this.hero?.destroy();
    this.hero = null;
    this.vista?.destroy();
    this.vista = null;
  }
}
