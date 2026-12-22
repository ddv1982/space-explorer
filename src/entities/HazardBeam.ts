import { combatWidth } from '@/utils/flightFrame';
import Phaser from 'phaser';
import { despawnEntity, isArcadeSimulationPaused, spawnEntity } from '../utils/entityUtils';
import { BEAM_DEPTH } from '@/utils/drawOrder';
import { ensureBeamTexture } from '../utils/SpriteFactory';
import { BEAM_HIT_FRACTION, BEAM_TEXTURE_HEIGHT, BEAM_TEXTURE_WIDTH, LATTICE_CORE_SPACING } from './hazardBeamGeometry';

export type HazardBeamLaunchConfig = {
  x: number;
  y: number;
  width: number;
  height: number;
  tint: number;
  telegraphMs: number;
  activeMs: number;
  velocityX?: number;
  /** Signed distances to the safe opening. Preserve room for a fixed-size ship when narrowing. */
  gapX?: number;
  gapY?: number;
  curtainFill?: boolean;
  clearsBullets?: boolean;
  damage?: number;
};

const WARNING_ALPHA = 0.65;

type BeamPhase = 'idle' | 'telegraph' | 'active';

export class HazardBeam extends Phaser.Physics.Arcade.Sprite {
  private phase: BeamPhase = 'idle';
  private telegraphRemainingMs: number = 0;
  private activeRemainingMs: number = 0;
  private launchConfig: HazardBeamLaunchConfig | null = null;
  private damageActive: boolean = false;
  private latticeScale = 1;
  private warningScale = 1;
  private clearsBulletsFlag: boolean = false;
  private beamDamage: number = 1;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    ensureBeamTexture(scene);

    super(scene, x, y, 'hazard-beam', 'warning');
    scene.add.existing(this);
    scene.physics.add.existing(this);

    despawnEntity(this);
    // Keep the pilot visible when crossing an active curtain.
    this.setDepth(BEAM_DEPTH);
  }

  launch(config: HazardBeamLaunchConfig): void {
    const vertical = config.height >= config.width;
    this.setFrame(vertical ? 'warning' : 'crossWarning');
    spawnEntity(this, config.x, config.y);
    this.setScale(config.width / BEAM_TEXTURE_WIDTH, config.height / BEAM_TEXTURE_HEIGHT);
    this.setTint(config.tint);
    this.warningScale = config.curtainFill ? 0.56 : 1;
    this.setAlpha(WARNING_ALPHA * this.warningScale);
    this.setVelocity(0, 0);
    this.damageActive = false;
    this.clearsBulletsFlag = config.clearsBullets ?? false;
    this.beamDamage = config.damage ?? 1;

    const body = this.body as Phaser.Physics.Arcade.Body | null;
    if (body) {
      // Vertical beams hurt only across their visible core; crossbeams span their full length.
      body.setSize(vertical ? BEAM_TEXTURE_WIDTH * BEAM_HIT_FRACTION : BEAM_TEXTURE_WIDTH, BEAM_TEXTURE_HEIGHT);
      body.enable = false;
    }

    // The telegraph/active windows count down in preUpdate rather than via
    // scene.time.delayedCall, because the scene clock keeps running while the
    // game is paused; counting gameplay delta keeps the full beam duration
    // on the other side of a pause instead of letting it expire for free.
    this.launchConfig = config;
    this.latticeScale = 1;
    this.telegraphRemainingMs = config.telegraphMs;
    this.activeRemainingMs = config.activeMs;
    this.phase = 'telegraph';
  }

  reframe(scaleX: number, scaleY: number) {
    const config = this.launchConfig;
    if (!config) return;
    let width = this.displayWidth * scaleX;
    const height = this.displayHeight * scaleY;
    if (config.gapX) {
      // Project from the launch pose: keep the marked opening wide enough on shrink
      // and widen the visible cores on growth so the ordinary spaces never exceed 16 px.
      // The sprite has already moved with the new left edge. Undo the scaled gap adjustment
      // from the last resize before applying the new one.
      this.x -= config.gapX * Math.max(0, 1 - this.latticeScale) * scaleX;
      this.latticeScale *= scaleX;
      const ratio = this.latticeScale;
      this.x += config.gapX * Math.max(0, 1 - ratio);
      const extraCore = Math.max(0, ratio - 1) * LATTICE_CORE_SPACING;
      width = config.width * ratio + extraCore / BEAM_HIT_FRACTION;
    }
    if (config.gapY) {
      const ratio = height / config.height;
      this.y = config.y * ratio + config.gapY * Math.max(0, 1 - ratio);
    }
    this.setDisplaySize(width, height);
    if (config.velocityX) {
      config.velocityX *= scaleX;
      if (this.damageActive) this.setVelocityX(config.velocityX);
    }
  }

  private activate(): void {
    const config = this.launchConfig;
    if (!this.active || !config) {
      return;
    }

    this.phase = 'active';
    this.setFrame(
      config.curtainFill ? 'fill' : config.gapY ? 'flare' : config.height >= config.width ? 'active' : 'crossActive'
    );
    // The curtain stays see-through, so its two rails mark the opening and ships behind it still show.
    this.setAlpha(config.curtainFill ? 0.5 : 0.95);
    this.damageActive = true;

    const body = this.body as Phaser.Physics.Arcade.Body | null;
    if (body) {
      body.enable = true;
    }

    this.setVelocityX(config.velocityX ?? 0);
  }

  isDamageActive(): boolean {
    return this.damageActive;
  }

  getClearsBullets(): boolean {
    return this.clearsBulletsFlag;
  }

  getDamage(): number {
    return this.beamDamage;
  }

  kill(): void {
    this.phase = 'idle';
    this.launchConfig = null;
    this.damageActive = false;
    despawnEntity(this);
  }

  preUpdate(time: number, delta: number): void {
    super.preUpdate(time, delta);
    if (isArcadeSimulationPaused(this.scene)) {
      return;
    }

    if (!this.active) {
      return;
    }

    if (this.phase === 'telegraph') {
      this.telegraphRemainingMs -= delta;
      if (this.telegraphRemainingMs > 0) {
        this.setAlpha(
          this.warningScale * (WARNING_ALPHA + 0.28 * (1 - this.telegraphRemainingMs / this.launchConfig!.telegraphMs))
        );
      } else {
        // Carry frame overshoot into the active window to preserve total beam duration.
        this.activeRemainingMs += this.telegraphRemainingMs;
        this.activate();
      }
      return;
    }

    if (this.phase !== 'active') {
      return;
    }

    this.activeRemainingMs -= delta;
    if (this.activeRemainingMs <= 0) {
      this.kill();
      return;
    }

    const width = combatWidth(this.scene.cameras.main);
    if (this.x < -160 || this.x > width + 160) {
      this.kill();
    }
  }
}
