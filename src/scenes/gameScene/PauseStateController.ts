import type Phaser from 'phaser';
import { noteRunDifficulty } from '@/systems/PlayerState';
import type { ShipSystemsRuntime } from '@/systems/ShipSystemsRuntime';
import { NO_SHIP_SYSTEMS, type ShipSystemSlot } from '@/config/shipSystems';
import { difficultyNames, setGameplayDifficultyTier, type GameplayDifficultyTier } from '@/config/gameplayDifficulty';
import { qualityNames, setVisualQualityTier, type VisualQualityTier } from '@/config/visualQuality';
import { audioManager } from '@/systems/AudioManager';
import type { SaveSlotId, SaveSlotViewModel } from '@/systems/SaveSlotStorage';
import { PauseOverlay } from './PauseOverlay';
import type { PauseOverlayHandlers, PauseOverlayState } from './pauseOverlay/types';

type SaveSlotActionResult = { ok: true; message: string } | { ok: false; message: string };

export interface PauseSaveSlotAdapter {
  isAvailable: () => boolean;
  list: () => SaveSlotViewModel[];
  save: (slotId: SaveSlotId) => SaveSlotActionResult;
  load: (slotId: SaveSlotId) => SaveSlotActionResult;
  delete: (slotId: SaveSlotId) => SaveSlotActionResult;
  canSave: () => boolean;
}

/** The run's current ship systems, which the pause panel shows and can cycle. */
export type PauseShipSystemsPort = Pick<ShipSystemsRuntime, 'getSystems' | 'cycleSystem' | 'getGun' | 'campaign'>;

interface PauseOverlayPort {
  setState(nextState: Partial<PauseOverlayState>): void;
  destroy(): void;
}

interface PauseStateControllerConfig {
  scene: Phaser.Scene;
  stopPlayerMotion: () => void;
  setMobileControlsBlocked: (blocked: boolean) => void;
  onReturnToMenu: () => void;
  saveSlotAdapter?: PauseSaveSlotAdapter;
  shipSystems?: PauseShipSystemsPort;
  createOverlay?: (scene: Phaser.Scene, handlers: PauseOverlayHandlers) => PauseOverlayPort;
  playClick?: () => void;
  cleanup?: () => void;
  onPauseChange?: (paused: boolean) => void;
}

const createUnavailableSaveSlotAdapter = (): PauseSaveSlotAdapter => ({
  isAvailable: () => false,
  list: () => [],
  save: () => ({ ok: false, message: 'Checkpoint storage unavailable.' }),
  load: () => ({ ok: false, message: 'Checkpoint storage unavailable.' }),
  delete: () => ({ ok: false, message: 'Checkpoint storage unavailable.' }),
  canSave: () => false,
});

export class PauseStateController {
  private scene: Phaser.Scene | null = null;
  private pauseOverlay: PauseOverlayPort | null = null;
  private stopPlayerMotion: (() => void) | null = null;
  private setMobileControlsBlocked: ((blocked: boolean) => void) | null = null;
  private onReturnToMenu: (() => void) | null = null;
  private saveSlotAdapter: PauseSaveSlotAdapter = createUnavailableSaveSlotAdapter();
  private shipSystems: PauseShipSystemsPort | null = null;
  private playClick: (() => void) | null = null;
  private cleanup?: () => void;
  private onPauseChange: ((paused: boolean) => void) | null = null;

  private manualPauseRequested = false;
  private gameplayPaused = false;
  private statusMessage = '';
  private statusOk = true;
  static create(config: PauseStateControllerConfig): PauseStateController {
    return new PauseStateController().create(config);
  }

  create(config: PauseStateControllerConfig): this {
    this.destroy();

    this.scene = config.scene;
    this.stopPlayerMotion = config.stopPlayerMotion;
    this.setMobileControlsBlocked = config.setMobileControlsBlocked;
    this.onReturnToMenu = config.onReturnToMenu;
    this.saveSlotAdapter = config.saveSlotAdapter ?? createUnavailableSaveSlotAdapter();
    this.shipSystems = config.shipSystems ?? null;
    this.playClick = config.playClick ?? (() => audioManager.playUi());
    this.cleanup = config.cleanup;
    this.onPauseChange = config.onPauseChange ?? ((paused) => audioManager.setPaused('gameplay', paused));

    this.manualPauseRequested = false;
    this.gameplayPaused = false;
    this.statusMessage = '';
    this.statusOk = true;

    const createOverlay =
      config.createOverlay ??
      ((scene: Phaser.Scene, handlers: PauseOverlayHandlers) => PauseOverlay.create(scene, handlers));
    this.pauseOverlay = createOverlay(config.scene, {
      onResume: () => this.handlePauseResumeRequested(),
      onMainMenu: () => this.handleMainMenuRequested(),
      onSaveSlot: (id, savedAt) => this.checkpoint('save', id, savedAt),
      onLoadSlot: (id, savedAt) => this.checkpoint('load', id, savedAt),
      onDeleteSlot: (id, savedAt) => this.checkpoint('delete', id, savedAt),
      onSelectDifficulty: (tier) => this.handleDifficultyRequested(tier),
      onSelectQuality: (tier) => this.handleQualityRequested(tier),
      onCycleSystem: (slot) => this.handleCycleSystemRequested(slot),
    });

    this.syncGameplayPauseState();

    return this;
  }

  destroy(): void {
    if (this.gameplayPaused) {
      this.onPauseChange?.(false);
    }
    this.cleanup?.();
    this.cleanup = undefined;
    this.pauseOverlay?.destroy();

    this.pauseOverlay = null;
    this.scene = null;
    this.stopPlayerMotion = null;
    this.setMobileControlsBlocked = null;
    this.onReturnToMenu = null;
    this.saveSlotAdapter = createUnavailableSaveSlotAdapter();
    this.shipSystems = null;
    this.playClick = null;
    this.onPauseChange = null;
    this.manualPauseRequested = false;
    this.gameplayPaused = false;
    this.statusMessage = '';
    this.statusOk = true;
  }

  isGameplayPaused(): boolean {
    return this.gameplayPaused;
  }

  togglePauseRequest(gameplayLocked: boolean): void {
    if (gameplayLocked) {
      return;
    }

    this.manualPauseRequested = !this.manualPauseRequested;
    if (this.manualPauseRequested) {
      this.statusMessage = '';
      this.statusOk = true;
    }
    this.playClick?.();
    this.syncGameplayPauseState();
  }

  private handlePauseResumeRequested(): void {
    if (!this.manualPauseRequested) {
      return;
    }

    this.playClick?.();
    this.manualPauseRequested = false;
    this.statusMessage = '';
    this.syncGameplayPauseState();
  }

  private handleMainMenuRequested(): void {
    this.playClick?.();
    this.onReturnToMenu?.();
  }

  private checkpoint(action: 'save' | 'load' | 'delete', id: SaveSlotId, savedAt: string | null): void {
    if (!this.manualPauseRequested) return;
    this.playClick?.();
    const adapter = this.saveSlotAdapter;
    this.statusOk = false;
    if (!adapter.isAvailable()) {
      this.statusMessage = 'Checkpoint storage unavailable.';
    } else if (action === 'save' && !adapter.canSave()) {
      this.statusMessage = 'Cannot save during transitions or while the ship is offline.';
    } else if (adapter.list().find((slot) => slot.id === id)?.savedAt !== savedAt) {
      this.statusMessage = 'Checkpoint changed. Select it again.';
    } else {
      const result = adapter[action](id);
      this.statusMessage = result.message;
      this.statusOk = result.ok;
    }
    this.syncGameplayPauseState();
  }

  /** The change takes effect at once; the frozen clock means it is felt on resume. */
  private handleCycleSystemRequested(slot: ShipSystemSlot): void {
    if (!this.manualPauseRequested || !this.shipSystems) return;
    this.playClick?.();
    this.shipSystems.cycleSystem(slot);
    this.syncGameplayPauseState();
  }

  private handleDifficultyRequested(tier: GameplayDifficultyTier): boolean {
    this.playClick?.();
    const ok = setGameplayDifficultyTier(tier);
    if (ok && this.scene) noteRunDifficulty(this.scene.registry, tier);
    this.statusMessage = ok
      ? `Difficulty set to ${difficultyNames[tier].toUpperCase()}.`
      : 'Unable to save difficulty in this browser context.';
    this.statusOk = ok;
    this.syncGameplayPauseState();
    return ok;
  }

  private handleQualityRequested(tier: VisualQualityTier): boolean {
    this.playClick?.();
    const ok = setVisualQualityTier(tier);
    this.statusMessage = ok
      ? `Quality: ${qualityNames[tier].toUpperCase()}. Restart required.`
      : 'Unable to save visual quality in this browser context.';
    this.statusOk = ok;
    this.syncGameplayPauseState();
    return ok;
  }

  private syncGameplayPauseState(): void {
    const shouldPause = this.manualPauseRequested;
    if (!shouldPause) {
      this.statusMessage = '';
      this.statusOk = true;
    }

    const storageAvailable = shouldPause && this.saveSlotAdapter.isAvailable();
    const overlayState: PauseOverlayState = {
      visible: shouldPause,
      canResume: this.manualPauseRequested,
      canSave: storageAvailable && this.saveSlotAdapter.canSave(),
      storageAvailable,
      saveSlots: shouldPause ? this.saveSlotAdapter.list() : [],
      campaign: this.shipSystems?.campaign ?? true,
      systems: this.shipSystems?.getSystems() ?? NO_SHIP_SYSTEMS,
      specialGuns: Boolean(this.shipSystems?.getGun()),
      statusMessage: this.statusMessage,
      statusOk: this.statusOk,
    };

    if (this.gameplayPaused !== shouldPause) {
      this.gameplayPaused = shouldPause;
      this.onPauseChange?.(shouldPause);

      if (shouldPause) {
        this.stopPlayerMotion?.();
      }
    }

    if (shouldPause && this.scene && !this.scene.physics.world.isPaused) {
      this.scene.physics.world.pause();
    } else if (!shouldPause && this.scene?.physics.world.isPaused) {
      this.scene.physics.world.resume();
    }

    this.publishPausePresentation(overlayState, shouldPause);
  }

  private publishPausePresentation(overlayState: PauseOverlayState, mobileControlsBlocked: boolean): void {
    this.pauseOverlay?.setState(overlayState);
    this.setMobileControlsBlocked?.(mobileControlsBlocked);
  }
}
