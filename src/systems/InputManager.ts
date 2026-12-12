import Phaser from 'phaser';
import type { MobileControls } from './MobileControls';
import { getAutoFireSettings } from '../config/autoFireSettings';

/** Keyboard and pointer intent for gameplay; touch steering comes from `MobileControls` drag. */
export class InputManager {
  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private wasd!: {
    W: Phaser.Input.Keyboard.Key;
    A: Phaser.Input.Keyboard.Key;
    S: Phaser.Input.Keyboard.Key;
    D: Phaser.Input.Keyboard.Key;
  };
  private space!: Phaser.Input.Keyboard.Key;
  private escape!: Phaser.Input.Keyboard.Key;
  private swapGun!: Phaser.Input.Keyboard.Key;
  private lastPausePressAt = 0;
  private lastSwapPressAt = 0;
  private scene!: Phaser.Scene;
  private mobileControls: MobileControls | null = null;

  create(scene: Phaser.Scene, mobileControls: MobileControls | null = null): void {
    this.scene = scene;
    this.mobileControls = mobileControls;
    this.cursors = scene.input.keyboard!.createCursorKeys();
    this.space = scene.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE);
    this.escape = scene.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.ESC);
    this.swapGun = scene.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.Q);
    this.lastPausePressAt = this.escape.timeDown;
    this.lastSwapPressAt = this.swapGun.timeDown;

    this.wasd = {
      W: scene.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.W),
      A: scene.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.A),
      S: scene.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.S),
      D: scene.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.D),
    };
  }

  isPrecisionFlying(): boolean {
    return this.cursors.shift.isDown;
  }

  isLeft(): boolean {
    return this.cursors.left.isDown || this.wasd.A.isDown;
  }

  isRight(): boolean {
    return this.cursors.right.isDown || this.wasd.D.isDown;
  }

  isUp(): boolean {
    return this.cursors.up.isDown || this.wasd.W.isDown;
  }

  isDown(): boolean {
    return this.cursors.down.isDown || this.wasd.S.isDown;
  }

  isFiring(): boolean {
    // Touch flight autofires by default; with it off, the gun fires while the steering finger is down.
    // The finger is tracked by id: Phaser's activePointer follows whichever finger moved last.
    const autoFire = getAutoFireSettings();
    const mobileControls = this.mobileControls;
    if (mobileControls?.isTouchSteeringActive() === true) {
      return autoFire.touch || mobileControls.isSteeringFingerDown();
    }

    // Keyboard and mouse play can opt in to autofire from settings.
    const pointer = this.scene.input.activePointer;
    return autoFire.keyboard || this.space.isDown || (pointer.isDown && !mobileControls?.isControlPointer(pointer));
  }

  /** Touch drag steering velocity for the ship at (x, y), or null when no finger is steering. */
  getTouchDesiredVelocity(
    shipX: number,
    shipY: number,
    anchorGeneration: number,
    maxSpeed: number
  ): { vx: number; vy: number } | null {
    return this.mobileControls?.getDragDesiredVelocity(shipX, shipY, anchorGeneration, maxSpeed) ?? null;
  }

  consumePauseToggleRequest(): boolean {
    const pressedAt = this.escape.timeDown;
    const pressed = pressedAt !== 0 && pressedAt !== this.lastPausePressAt;
    this.lastPausePressAt = pressedAt;
    return pressed;
  }

  /** One request per press of Q or the touch swap button; the caller decides whether a swap is allowed. */
  consumeGunSwapRequest(): boolean {
    const pressedAt = this.swapGun.timeDown;
    const keyPressed = pressedAt !== 0 && pressedAt !== this.lastSwapPressAt;
    this.lastSwapPressAt = pressedAt;
    const buttonPressed = this.mobileControls?.consumeGunSwapPress() ?? false;
    return keyPressed || buttonPressed;
  }
}
