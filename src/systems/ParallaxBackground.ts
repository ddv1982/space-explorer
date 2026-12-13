import Phaser from 'phaser';
import { resolveRunVariation, type SkyVariation } from './runVariation';
import {
  getLevelConfig,
  type LevelConfig,
  type LevelSectionConfig,
  type ScriptedHazardConfig,
} from '../config/LevelsConfig';
import { SECTOR_PATHS } from '../config/flightPaths';
import { getBackgroundMotion } from '../config/motionSettings';
import { Starfield } from './parallax/Starfield';
import { resolveSectionAtmosphereTargets } from './parallax/atmosphereProfile';
import { updateHazardOverlay as updateHazardOverlayRuntime } from './parallax/hazardOverlayRuntime';

export class ParallaxBackground {
  private scene: Phaser.Scene | null = null;
  private stars: Starfield | null = null;
  private dust: Phaser.GameObjects.Image | null = null;
  sky!: SkyVariation;
  private level = 1;
  private levelConfig?: LevelConfig;
  private elapsed = 0;
  private currentWidth = 0;
  private currentHeight = 0;
  private atmosphereAlpha = 1;
  private targetAtmosphereAlpha = 1;
  private atmosphereDrift = 1;
  private targetAtmosphereDrift = 1;
  private landmarkAlpha = 1;
  private targetLandmarkAlpha = 1;
  private hazardOverlayAlpha = 0;
  private targetHazardOverlayAlpha = 0;
  private activeHazards: ScriptedHazardConfig[] = [];
  private hazardOverlay: Phaser.GameObjects.Graphics | null = null;

  create(scene: Phaser.Scene, level: number, sky = resolveRunVariation(scene).sky): void {
    this.destroy();
    this.scene = scene;
    this.level = level;
    this.sky = sky;
    this.levelConfig = getLevelConfig(level);
    this.stars = new Starfield(scene, this.levelConfig.planetPalette[1], -20, sky.starOffsets);
    if (scene.textures.exists('stellar-dust')) {
      this.dust = scene.add
        .image(0, 0, 'stellar-dust')
        .setDepth(-21)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setFlip(sky.mirrored, level % 3 === 0)
        .setTint(sky.tint)
        .setAlpha(0.65);
    }
    this.resize(scene.cameras.main.width, scene.cameras.main.height);
    this.createHazardOverlay(scene);
  }

  private createHazardOverlay(scene: Phaser.Scene): void {
    this.hazardOverlay = scene.add.graphics();
    // Additive layered strokes deliver neon hazard glow without a full-screen Glow blur FBO pass.
    this.hazardOverlay.setDepth(-5).setBlendMode(Phaser.BlendModes.ADD).setVisible(false);
  }

  resize(width: number, height: number): void {
    if (!this.scene || width <= 0 || height <= 0) return;
    this.currentWidth = width;
    this.currentHeight = height;
    this.stars?.resize(width, height);
    const span = Math.max(width, height * 1.5) * (1.08 + this.sky.pathIndex * 0.13);
    const [u, v] = this.sky.starOffsets[0];
    this.dust
      ?.setPosition(width / 2 + (span - width) * (u - 0.5), height / 2 + (span / 1.5 - height) * (v - 0.5))
      .setDisplaySize(span, span / 1.5);
  }

  destroy(): void {
    this.stars?.destroy();
    this.stars = null;
    this.dust?.destroy();
    this.dust = null;
    this.scene = null;
    this.levelConfig = undefined;
    this.resetRuntimeFieldState();
    this.hazardOverlay?.destroy();
    this.hazardOverlay = null;
  }

  setSectionAtmosphere(section: LevelSectionConfig | null, sectionProgress: number): void {
    const targets = resolveSectionAtmosphereTargets(section, sectionProgress);

    this.targetAtmosphereAlpha = targets.atmosphereAlpha;
    this.targetAtmosphereDrift = targets.atmosphereDrift;
    this.targetLandmarkAlpha = targets.landmarkAlpha;
    this.targetHazardOverlayAlpha = targets.hazardOverlayAlpha;
    this.activeHazards = targets.activeHazards;
  }

  private resetRuntimeFieldState(): void {
    this.elapsed = 0;
    this.currentWidth = 0;
    this.currentHeight = 0;
    this.atmosphereAlpha = 1;
    this.targetAtmosphereAlpha = 1;
    this.atmosphereDrift = 1;
    this.targetAtmosphereDrift = 1;
    this.landmarkAlpha = 1;
    this.targetLandmarkAlpha = 1;
    this.hazardOverlayAlpha = 0;
    this.targetHazardOverlayAlpha = 0;
    this.activeHazards = [];
  }

  update(delta: number): void {
    this.elapsed += delta;
    if (getBackgroundMotion() === 'glide') {
      this.updateAtmosphereState(delta);
      this.dust?.setAlpha(0.65 * this.atmosphereAlpha);
      if (delta <= 250) this.stars?.scroll(delta * this.atmosphereDrift);
    }
    this.hazardOverlayAlpha = this.updateHazardOverlay(delta);
  }

  private getFrameDampingAlpha(frameAlpha: number, delta: number): number {
    if (!Number.isFinite(delta) || delta <= 0) {
      return 0;
    }

    return Phaser.Math.Clamp(1 - Math.pow(1 - frameAlpha, delta / (1000 / 60)), 0, 1);
  }

  private updateAtmosphereState(delta: number): void {
    const alpha = this.getFrameDampingAlpha(0.08, delta);
    this.atmosphereAlpha = Phaser.Math.Linear(this.atmosphereAlpha, this.targetAtmosphereAlpha, alpha);
    this.atmosphereDrift = Phaser.Math.Linear(this.atmosphereDrift, this.targetAtmosphereDrift, alpha);
    this.landmarkAlpha = Phaser.Math.Linear(this.landmarkAlpha, this.targetLandmarkAlpha, alpha);
  }

  private updateHazardOverlay(delta: number): number {
    return updateHazardOverlayRuntime({
      overlay: this.hazardOverlay,
      scene: this.scene,
      width: this.currentWidth,
      height: this.currentHeight,
      time: this.elapsed,
      delta,
      levelConfig: this.levelConfig,
      overlayAlpha: this.hazardOverlayAlpha,
      targetOverlayAlpha: this.targetHazardOverlayAlpha,
      activeHazards: this.activeHazards,
    });
  }

  get lightLevel() {
    return this.landmarkAlpha;
  }

  snapshot() {
    const sector = SECTOR_PATHS[this.level - 1];
    return {
      world: sector.world,
      path: sector.paths[this.sky.pathIndex].name,
      sky: { mirrored: this.dust?.flipX, tint: this.dust?.tintTopLeft, starOffsets: this.sky.starOffsets },
    };
  }
}
