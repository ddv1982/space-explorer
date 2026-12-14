import Phaser from 'phaser';
import { isTouchMobileDevice, prefersReducedMotion } from '../utils/device';
import { isHardwareKeyboardDetected } from './hardwareKeyboardDetection';
import { getViewportBounds } from '../utils/layout';
import {
  PAUSE_BUTTON_SIZE,
  createControlKey,
  createSwapControlKey,
  createSwapHintRing,
  setControlKeyVisible,
  drawPause,
  drawSwap,
  type ControlKey,
  type SwapControlKey,
} from './input/controlKeys';
import { beginDrag, dragDesiredVelocity, dragTarget, type DragState } from './input/relativeDrag';
import type { MainGunId } from '../config/shipSystems';

const PAUSE_BUTTON_TOP_INSET = 84;
const PAUSE_BUTTON_RIGHT_INSET = 22;
/** The gun-swap key sits under pause: on the edge, clear of the steering thumb and the lane centre. */
const SWAP_BUTTON_GAP = 14;
/** The charge bar redraws in steps, not every frame. */
const SWAP_CHARGE_STEPS = 20;
/** The hint ring sits this far outside the swap key and breathes over one period. */
const SWAP_HINT_PULSE_MS = 700;
/** Keeps the dragged ship clear of the very edge so it stays fully visible. */
const DRAG_EDGE_MARGIN = 18;

/**
 * Pointer buttons for every device, with touch controls for momentum flight: drag anywhere and the ship follows the finger's movement,
 * while the main gun autofires. A pause button stays available in the top-right corner, and from sector 3
 * a swap button sits under it that borrows a special gun and shows the charge.
 */
export class MobileControls {
  private scene: Phaser.Scene | null = null;
  private pauseKey: ControlKey | null = null;
  private swapKey: SwapControlKey | null = null;
  private enabledForTouchDevice: boolean = false;
  private blocked: boolean = false;
  /** Set once a hardware keyboard is in use; cleared by the next touch. */
  private touchSteeringSuppressed: boolean = false;
  private pauseButtonPointerId: number | null = null;
  private pauseButtonX: number = 0;
  private pauseButtonY: number = 0;
  private pauseButtonHandler: (() => void) | null = null;
  private swapButtonPointerId: number | null = null;
  private swapButtonY: number = 0;
  private swapAvailable: boolean = false;
  /** A special gun is out and burning the charge. */
  private swapDraining: boolean = false;
  /** Special-gun charge, in `SWAP_CHARGE_STEPS` (the full count = full). */
  private swapChargeStep: number = SWAP_CHARGE_STEPS;
  private swapPressPending: boolean = false;
  /** A ring pulses around the swap key until the player first uses it (sector 3). */
  private swapHint: boolean = false;
  private swapHintRing: Phaser.GameObjects.Image | null = null;
  private swapHintPulse: Phaser.Tweens.Tween | null = null;
  private dragPointerId: number | null = null;
  private dragState: DragState | null = null;
  private dragFingerX: number = 0;
  private dragFingerY: number = 0;
  /** Touch-down point, used for the first anchor so movement before the next ship update still counts. */
  private dragDownX: number = 0;
  private dragDownY: number = 0;
  private dragAnchorGeneration: number | null = null;

  private readonly handlePointerDown = (pointer: Phaser.Input.Pointer): void => {
    // Drag steering is a touch control: trackpad or mouse presses on hybrid devices never start it.
    // Suppression is not checked here because this listener runs before the bootstrap's touch restore.
    if (
      !pointer.wasTouch ||
      !this.enabledForTouchDevice ||
      !this.isEnabled() ||
      this.dragPointerId !== null ||
      this.isOverControlKey(pointer)
    ) {
      return;
    }

    this.dragPointerId = pointer.id;
    this.dragFingerX = pointer.x;
    this.dragFingerY = pointer.y;
    this.dragDownX = pointer.x;
    this.dragDownY = pointer.y;
    // Anchored against the ship on the first velocity query, when the ship position is known.
    this.dragState = null;
    this.dragAnchorGeneration = null;
  };

  private readonly handlePointerMove = (pointer: Phaser.Input.Pointer): void => {
    if (pointer.id === this.dragPointerId) {
      this.dragFingerX = pointer.x;
      this.dragFingerY = pointer.y;
    }
  };

  private readonly handlePointerUp = (pointer: Phaser.Input.Pointer): void => {
    if (pointer.id === this.dragPointerId) {
      this.releaseDrag();
    }
    if (pointer.id === this.pauseButtonPointerId) {
      this.releasePauseButton();
    }
    if (pointer.id === this.swapButtonPointerId) {
      this.releaseSwapButton();
    }
  };

  create(scene: Phaser.Scene): this {
    this.destroy();

    this.scene = scene;
    this.enabledForTouchDevice = isTouchMobileDevice();
    this.blocked = false;

    const extraPointers = Math.max(0, 3 - scene.input.manager.pointersTotal);
    if (extraPointers > 0) {
      scene.input.addPointer(extraPointers);
    }

    this.updateControlAnchors();

    this.pauseKey = createControlKey(scene);
    this.pauseKey.hitArea.on('pointerdown', this.handlePauseButtonDown, this);
    this.swapKey = createSwapControlKey(scene);
    this.swapKey.hitArea.on('pointerdown', this.handleSwapButtonDown, this);
    this.swapHintRing = createSwapHintRing(scene);

    scene.input.on('pointerdown', this.handlePointerDown);
    scene.input.on('pointermove', this.handlePointerMove);
    scene.input.on('pointerup', this.handlePointerUp);
    scene.input.on('pointerupoutside', this.handlePointerUp);

    this.refreshVisibility();
    this.updateKeyVisuals();

    return this;
  }

  destroy(): void {
    if (this.scene) {
      this.scene.input.off('pointerdown', this.handlePointerDown);
      this.scene.input.off('pointermove', this.handlePointerMove);
      this.scene.input.off('pointerup', this.handlePointerUp);
      this.scene.input.off('pointerupoutside', this.handlePointerUp);
    }

    this.releaseActiveTouches();
    this.pauseKey?.sprite.destroy();
    this.pauseKey?.hitArea.destroy();
    this.swapKey?.sprite.destroy();
    this.swapKey?.barBg.destroy();
    this.swapKey?.barFill.destroy();
    this.swapKey?.hitArea.destroy();
    this.swapHintPulse?.remove();
    this.swapHintRing?.destroy();

    this.scene = null;
    this.pauseKey = null;
    this.swapKey = null;
    this.enabledForTouchDevice = false;
    this.blocked = false;
    this.touchSteeringSuppressed = false;
    this.pauseButtonHandler = null;
    this.swapAvailable = false;
    this.swapDraining = false;
    this.swapChargeStep = SWAP_CHARGE_STEPS;
    this.swapPressPending = false;
    this.swapHint = false;
    this.swapHintRing = null;
    this.swapHintPulse = null;
  }

  relayout(): void {
    if (!this.scene) {
      return;
    }

    this.updateControlAnchors();
    this.releaseActiveTouches();
    this.refreshVisibility();
    this.updateKeyVisuals();
  }

  setBlocked(blocked: boolean): void {
    this.blocked = blocked;

    if (blocked) {
      this.releaseActiveTouches();
      this.swapPressPending = false;
    }

    this.refreshVisibility();
    this.updateKeyVisuals();
  }

  /** A hardware keyboard takes over steering and firing; the next touch hands control back. */
  setTouchSteeringSuppressed(suppressed: boolean): void {
    this.touchSteeringSuppressed = suppressed;
    if (suppressed) {
      this.releaseDrag();
    }
  }

  isEnabled(): boolean {
    return !this.blocked && this.scene !== null;
  }

  /** True while touch is the active input; the gun then autofires unless touch autofire is off. */
  isTouchSteeringActive(): boolean {
    return this.enabledForTouchDevice && this.isEnabled() && !this.touchSteeringSuppressed;
  }

  /** True while the steering finger is on the screen, whatever other fingers tap meanwhile. */
  isSteeringFingerDown(): boolean {
    return this.dragPointerId !== null;
  }

  isControlPointer(pointer: Pick<Phaser.Input.Pointer, 'id'>): boolean {
    return (
      this.scene !== null &&
      (pointer.id === this.pauseButtonPointerId ||
        pointer.id === this.swapButtonPointerId ||
        pointer.id === this.dragPointerId)
    );
  }

  setPauseButtonHandler(handler: (() => void) | null): void {
    this.pauseButtonHandler = handler;
  }

  /** True on a touch device with no hardware keyboard in use: hints then point at the touch keys. */
  showsTouchHints(): boolean {
    return this.enabledForTouchDevice && !isHardwareKeyboardDetected();
  }

  /**
   * Shows the swap button only while there is a gun to swap (sector 3 on), with the special-gun charge
   * along its foot: amber and draining while a special gun is out, cyan and refilling on Lance. `hint`
   * pulses a ring around it to point it out.
   */
  setGunChargeState(gun: MainGunId | null, charge: number, hint: boolean, homeGun: MainGunId = 'lance'): void {
    if (hint !== this.swapHint) {
      this.swapHint = hint;
      this.syncSwapHintPulse();
      this.refreshVisibility();
    }
    const available = gun !== null;
    const draining = available && gun !== homeGun;
    const steps = Math.max(0, Math.min(1, charge)) * SWAP_CHARGE_STEPS;
    // Rounded down on Lance, so the key never looks ready before the charge allows leaving; up while
    // draining, so a special gun never shows an empty bar.
    const step = draining ? Math.ceil(steps) : Math.floor(steps);
    if (available === this.swapAvailable && draining === this.swapDraining && step === this.swapChargeStep) return;
    const visibilityChanged = available !== this.swapAvailable;
    this.swapAvailable = available;
    this.swapDraining = draining;
    this.swapChargeStep = step;
    if (visibilityChanged) this.refreshVisibility();
    this.updateSwapButtonVisual();
  }

  /** True once per tap of the swap button. */
  consumeGunSwapPress(): boolean {
    const pressed = this.swapPressPending;
    this.swapPressPending = false;
    return pressed;
  }

  /**
   * Desired ship velocity from the active drag, or null when no finger is steering.
   * `anchorGeneration` changes whenever the ship moved without the drag (respawn, keyboard steering),
   * so a held finger re-anchors to the ship's current position.
   */
  getDragDesiredVelocity(
    shipX: number,
    shipY: number,
    anchorGeneration: number,
    maxSpeed: number
  ): { vx: number; vy: number } | null {
    if (!this.scene || !this.isEnabled() || this.dragPointerId === null) {
      return null;
    }

    if (this.dragState === null) {
      this.dragState = beginDrag(this.dragDownX, this.dragDownY, shipX, shipY);
      this.dragAnchorGeneration = anchorGeneration;
    } else if (this.dragAnchorGeneration !== anchorGeneration) {
      // The ship moved without the drag (respawn, keyboard): re-anchor where the finger is now.
      this.dragState = beginDrag(this.dragFingerX, this.dragFingerY, shipX, shipY);
      this.dragAnchorGeneration = anchorGeneration;
    }

    const viewport = getViewportBounds(this.scene);
    const target = dragTarget(this.dragState, this.dragFingerX, this.dragFingerY, {
      left: viewport.left + DRAG_EDGE_MARGIN,
      top: viewport.top + DRAG_EDGE_MARGIN,
      right: viewport.right - DRAG_EDGE_MARGIN,
      bottom: viewport.bottom - DRAG_EDGE_MARGIN,
    });
    return dragDesiredVelocity(shipX, shipY, target.x, target.y, maxSpeed);
  }

  private handlePauseButtonDown(pointer: Phaser.Input.Pointer): void {
    if (!this.isEnabled()) {
      return;
    }

    this.pauseButtonPointerId = pointer.id;
    this.updatePauseButtonVisual();
    this.pauseButtonHandler?.();
  }

  private handleSwapButtonDown(pointer: Phaser.Input.Pointer): void {
    if (!this.isEnabled() || !this.swapAvailable) {
      return;
    }

    this.swapButtonPointerId = pointer.id;
    this.swapPressPending = true;
    this.updateSwapButtonVisual();
  }

  private refreshVisibility(): void {
    const pauseVisible = this.scene !== null;
    // The pause panel covers the field, so the swap key hides with it.
    const swapVisible = pauseVisible && this.swapAvailable && !this.blocked;
    setControlKeyVisible(this.pauseKey, pauseVisible, pauseVisible && !this.blocked);
    setControlKeyVisible(this.swapKey, swapVisible, swapVisible);
    this.swapHintRing?.setVisible(swapVisible && this.swapHint);
  }

  /** The hint ring breathes while shown; with reduced motion it holds still. */
  private syncSwapHintPulse(): void {
    const ring = this.swapHintRing;
    if (!ring || !this.scene) return;
    this.swapHintPulse?.remove();
    this.swapHintPulse = null;
    ring.setAlpha(1);
    if (!this.swapHint || prefersReducedMotion()) return;
    this.swapHintPulse = this.scene.tweens.add({
      targets: ring,
      alpha: { from: 1, to: 0.3 },
      duration: SWAP_HINT_PULSE_MS,
      ease: 'Sine.easeInOut',
      yoyo: true,
      repeat: -1,
    });
  }

  private releaseActiveTouches(): void {
    this.pauseButtonPointerId = this.swapButtonPointerId = null;
    this.releaseDrag();
  }

  private releaseDrag(): void {
    this.dragPointerId = null;
    this.dragState = null;
    this.dragAnchorGeneration = null;
  }

  private releasePauseButton(): void {
    this.pauseButtonPointerId = null;
    this.updatePauseButtonVisual();
  }

  private releaseSwapButton(): void {
    this.swapButtonPointerId = null;
    this.updateSwapButtonVisual();
  }

  private isOverControlKey(pointer: Phaser.Input.Pointer): boolean {
    const half = PAUSE_BUTTON_SIZE / 2;
    const overColumn = Math.abs(pointer.x - this.pauseButtonX) <= half;
    const overPause = Math.abs(pointer.y - this.pauseButtonY) <= half;
    const overSwap = this.swapAvailable && Math.abs(pointer.y - this.swapButtonY) <= half;
    return overColumn && (overPause || overSwap);
  }

  private updateControlAnchors(): void {
    if (!this.scene) {
      return;
    }

    const viewport = getViewportBounds(this.scene);
    this.pauseButtonX = viewport.right - PAUSE_BUTTON_RIGHT_INSET - PAUSE_BUTTON_SIZE / 2;
    this.pauseButtonY = viewport.top + PAUSE_BUTTON_TOP_INSET + PAUSE_BUTTON_SIZE / 2;
    this.swapButtonY = this.pauseButtonY + PAUSE_BUTTON_SIZE + SWAP_BUTTON_GAP;
  }

  private updateKeyVisuals(): void {
    this.updatePauseButtonVisual();
    this.updateSwapButtonVisual();
    this.swapHintRing?.setPosition(this.pauseButtonX, this.swapButtonY);
  }

  private updatePauseButtonVisual(): void {
    if (this.pauseKey) {
      drawPause(
        this.pauseKey,
        this.pauseButtonX,
        this.pauseButtonY,
        this.pauseButtonPointerId !== null && this.isEnabled()
      );
    }
  }

  private updateSwapButtonVisual(): void {
    if (this.swapKey) {
      drawSwap(
        this.swapKey,
        this.pauseButtonX,
        this.swapButtonY,
        this.swapButtonPointerId !== null && this.isEnabled(),
        this.swapChargeStep / SWAP_CHARGE_STEPS,
        this.swapDraining
      );
    }
  }
}
