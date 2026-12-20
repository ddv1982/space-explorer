import Phaser from 'phaser';
import type { MobileControls } from './MobileControls';
import { getAutoFireSettings } from '../config/autoFireSettings';

type FlightKey = Pick<Phaser.Input.Keyboard.Key, 'timeDown' | 'isDown' | 'altKey' | 'metaKey' | 'ctrlKey'>;
interface FlightScene {
  input: {
    keyboard: { addKey(code: number): FlightKey } | null;
    activePointer: Pick<Phaser.Input.Pointer, 'id' | 'isDown'>;
  };
}
type TouchControls = Pick<
  MobileControls,
  | 'isTouchSteeringActive'
  | 'isSteeringFingerDown'
  | 'isControlPointer'
  | 'getDragDesiredVelocity'
  | 'consumeGunSwapPress'
>;

// A complete tap can fall between frames. Phaser keeps timeDown after release and ignores key repeats.
function pressReader(key: FlightKey) {
  let last = key.timeDown;
  return () => {
    const pressed = key.timeDown !== 0 && key.timeDown !== last;
    last = key.timeDown;
    return pressed && !key.altKey && !key.metaKey && !key.ctrlKey;
  };
}

/** Both flight views use the same eight keys, without capturing unrelated modifiers. */
export function bindFlightKeys(scene: FlightScene) {
  const keyboard = scene.input.keyboard!;
  const code = Phaser.Input.Keyboard.KeyCodes;
  const direction = (a: number, b: number) => {
    const arrow = keyboard.addKey(a),
      letter = keyboard.addKey(b);
    return () => arrow.isDown || letter.isDown;
  };
  return {
    isLeft: direction(code.LEFT, code.A),
    isRight: direction(code.RIGHT, code.D),
    isUp: direction(code.UP, code.W),
    isDown: direction(code.DOWN, code.S),
  };
}

/** Keyboard and pointer intent for gameplay; touch steering comes from MobileControls. */
export class InputManager {
  isLeft!: () => boolean;
  isRight!: () => boolean;
  isUp!: () => boolean;
  isDown!: () => boolean;
  private space!: FlightKey;
  consumePauseToggleRequest!: () => boolean;
  private consumeSwapKey!: () => boolean;
  private scene!: FlightScene;
  private mobileControls: TouchControls | null = null;

  create(scene: FlightScene, mobileControls: TouchControls | null = null): void {
    this.scene = scene;
    this.mobileControls = mobileControls;
    Object.assign(this, bindFlightKeys(scene));
    this.space = scene.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE);
    this.consumePauseToggleRequest = pressReader(scene.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.ESC));
    this.consumeSwapKey = pressReader(scene.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.Q));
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

  /** One request per press of Q or the touch swap button; the caller decides whether a swap is allowed. */
  consumeGunSwapRequest(): boolean {
    const keyPressed = this.consumeSwapKey();
    const buttonPressed = this.mobileControls?.consumeGunSwapPress() ?? false;
    return keyPressed || buttonPressed;
  }
}
