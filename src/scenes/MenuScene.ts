import Phaser from 'phaser';
import { getSelectedShipHull } from '@/config/shipHulls';
import { shipyardFor } from '@/config/shipyardSprites';
import { queueShipyardAssets, finishShipyardLoading } from '@/utils/shipyardAssets';
import { getLevelConfig } from '../config/LevelsConfig';
import { menuActions } from './menuScene/actions';
import { listSaveSlots } from '@/systems/SaveSlotStorage';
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
import { ensureSceneRegistered, startRegisteredScene } from './sceneRegistry';
import { createRunSeed } from '../systems/runVariation';
import { rebindSceneLifecycleHandlers } from '../utils/sceneLifecycle';
import { registerRestartOnResize } from './shared/registerRestartOnResize';
import { resolveDevLevelJump } from './menuScene/devLevelJump';
import { createMenuHero, placeMenuHero, type MenuHero } from './menuScene/hero';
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

  private roster = shipyardFor();
  preload() {
    this.roster = shipyardFor(null, getSelectedShipHull());
    queueShipyardAssets(this, this.roster);
  }

  create(): void {
    if (!finishShipyardLoading(this, this.roster)) return;
    const menuConfig = getLevelConfig(1);
    rebindSceneLifecycleHandlers(this, { onShutdown: this.handleSceneShutdown, context: this });
    this.cameras.main.setBackgroundColor(menuConfig.bgColor);
    audioManager.init();
    audioManager.startMusic('ambient');
    audioManager.setMusicIntensity(0.9);
    this.parallax = new ParallaxBackground();
    this.parallax.create(this, 1);
    // The canvas art (parallax, vista, hero) is sized to the viewport, so a resize rebuilds the scene;
    // blocked while a Game transition load is in flight so a late ensure COMPLETE is not orphaned.
    const deck = menuActions({
      click: () => {
        audioManager.init();
        audioManager.playUi();
      },
      status: (message, error) => this.refreshSaveSlots(message, error),
      showHull: () => this.scene.restart(),
      launch: () => startFreshRun(this),
      atlas: () => startRegisteredScene(this, 'Surface', undefined, {}),
      expedition: (mode, seed) => startExpedition(this, mode, seed),
      resume: ({ playerState, runSummary }) => {
        setPlayerState(this.registry, playerState);
        setRunSummary(this.registry, runSummary);
        startPreparedRun(this);
      },
    });
    registerRestartOnResize(this, deck.canRestart);
    this.vista = createMenuVista(this);
    this.view = createMenuView(deck.handlers);
    this.view.refreshSlots(listSaveSlots());
    this.view.setStatus('');
    this.hero = createMenuHero(this, this.measureHeroBand(this.view.heroSlot));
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
            runSeed: jump.runSeed ?? createRunSeed(),
            currentShields: jump.upgrades.shield,
            remainingLives: 3,
          };
          jumpState.currentHp = getPlayerMaxHp(jumpState);
          setPlayerState(this.registry, jumpState);
          startPreparedRun(this);
        });
    }
  }

  /** The hero ship flies in the band the HTML layout leaves empty between the title and the launch controls. */
  private measureHeroBand(slot: HTMLElement) {
    const maxShipHeight = Number(getComputedStyle(slot).getPropertyValue('--hero-max')) || 230;
    return placeMenuHero(measureInGame(this, slot), maxShipHeight);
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
    if (this.view?.refreshSlots(listSaveSlots())) {
      this.hero?.destroy();
      this.hero = createMenuHero(this, this.measureHeroBand(this.view.heroSlot));
    }
    this.view?.setStatus(message, isError);
  }

  /** Pre-registers Prologue and Game while idle on the production menu so launch never stalls on chunk evaluation. */
  private scheduleSceneWarmup(): void {
    this.cancelIdleWarmup?.();
    const warm = () => {
      this.cancelIdleWarmup = undefined;
      void ensureSceneRegistered(this, 'Prologue').catch(() => {});
      void ensureSceneRegistered(this, 'Game').catch(() => {});
    };
    if (typeof window !== 'undefined' && typeof window.requestIdleCallback === 'function') {
      const id = window.requestIdleCallback(warm, { timeout: 600 });
      this.cancelIdleWarmup = () => window.cancelIdleCallback(id);
      return;
    }
    if (typeof window !== 'undefined') {
      const id = window.setTimeout(warm, 150);
      this.cancelIdleWarmup = () => window.clearTimeout(id);
    }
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
