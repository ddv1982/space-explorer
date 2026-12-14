import Phaser from 'phaser';
import { shakeCamera } from '@/systems/effects/cameraShake';

const SHIELD_TINT = 0x77ccff;

interface BossTintHost {
  readonly scene: Phaser.Scene;
  isActive(): boolean;
  setTint(color: number): unknown;
  setTintMode(mode: number): unknown;
  clearTint(): unknown;
  restoreHullTint(): void;
  clearHitFlash(): void;
}

/** Owns boss shield state and timed tint flashes for shield impacts and phase changes. */
export class BossTintController {
  private shieldActive = false;
  private flashToken = 0;

  constructor(private readonly host: BossTintHost) {}

  get isShieldActive(): boolean {
    return this.shieldActive;
  }

  invalidate(): void {
    this.flashToken += 1;
  }

  reset(): void {
    this.shieldActive = false;
    this.host.clearTint();
  }

  setShieldActive(active: boolean): void {
    if (this.shieldActive === active) return;

    this.shieldActive = active;
    this.host.clearHitFlash();
    if (active) {
      this.host.setTint(SHIELD_TINT);
      this.host.setTintMode(Phaser.TintModes.MULTIPLY);
      return;
    }

    this.host.clearTint();
  }

  applyBaseTint(): boolean {
    if (!this.shieldActive) return false;
    this.host.setTint(SHIELD_TINT);
    this.host.setTintMode(Phaser.TintModes.MULTIPLY);
    return true;
  }

  flashShieldImpact(): void {
    const token = ++this.flashToken;
    this.host.setTint(0x356195);
    this.host.setTintMode(Phaser.TintModes.SCREEN);
    this.host.scene.time.delayedCall(70, this.restoreShieldAfterImpact, [token], this);
  }

  flashPhaseChange(): void {
    const token = ++this.flashToken;
    this.host.clearHitFlash();
    this.host.setTint(0xff0000);
    this.host.setTintMode(Phaser.TintModes.MULTIPLY);
    shakeCamera(this.host.scene, 300, 0.02);
    this.host.scene.time.delayedCall(300, this.restoreAfterPhaseFlash, [token], this);
  }

  private restoreShieldAfterImpact(token: number): void {
    if (this.host.isActive() && this.shieldActive && token === this.flashToken) {
      this.host.setTint(SHIELD_TINT);
      this.host.setTintMode(Phaser.TintModes.MULTIPLY);
    }
  }

  private restoreAfterPhaseFlash(token: number): void {
    if (!this.host.isActive() || token !== this.flashToken) return;
    this.host.restoreHullTint();
  }
}
