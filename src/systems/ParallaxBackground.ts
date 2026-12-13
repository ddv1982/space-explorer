import { getFrameDampingAlpha } from '../utils/frameDamping';
import Phaser from 'phaser';
import { resolveRunVariation, type SkyVariation } from './runVariation';
import { getLevelConfig, type LevelSectionConfig, type ScriptedHazardConfig } from '../config/LevelsConfig';
import { SECTOR_PATHS } from '../config/flightPaths';
import { getBackgroundMotion } from '../config/motionSettings';
import { Starfield, type StarOptics } from './parallax/Starfield';
import { resolveSectionAtmosphereTargets } from './parallax/atmosphereProfile';
import { updateHazardOverlay as updateHazardOverlayRuntime } from './parallax/hazardOverlayRuntime';

export class ParallaxBackground {
  optics?: StarOptics;
  private stars: Starfield | null = null;
  private dust: Phaser.GameObjects.Image | null = null;
  sky!: SkyVariation;
  private level = 1;
  private accentColor = 0xffffff;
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
    this.level = level;
    this.sky = sky;
    const { accentColor, planetPalette } = getLevelConfig(level);
    this.accentColor = accentColor;
    this.stars = new Starfield(scene, planetPalette[1], -20, sky.starOffsets);
    const skyKey = scene.textures.exists(`nebula-${level}`) ? `nebula-${level}` : 'stellar-dust';
    if (scene.textures.exists(skyKey)) {
      this.dust = scene.add
        .image(0, 0, skyKey)
        .setDepth(-21)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setFlip(sky.mirrored, level % 3 === 0)
        .setTint(sky.tint)
        .setAlpha(0.65);
    }
    this.resize(scene.cameras.main.width, scene.cameras.main.height);

    // Additive layered strokes deliver neon hazard glow without a full-screen Glow blur FBO pass.
    this.hazardOverlay = scene.add.graphics().setDepth(-5).setBlendMode(Phaser.BlendModes.ADD).setVisible(false);
  }

  resize(width: number, height: number): void {
    if (!this.stars || width <= 0 || height <= 0) return;
    this.currentWidth = width;
    this.currentHeight = height;
    this.stars.resize(width, height);
    const span = Math.max(width, height * 1.5) * (1.08 + this.sky.pathIndex * 0.13);
    const [u, v] = this.sky.starOffsets[0];
    this.dust
      ?.setPosition(width / 2 + (span - width) * (u - 0.5), height / 2 + (span / 1.5 - height) * (v - 0.5))
      .setDisplaySize(span, span / 1.5);
  }

  destroy(): void {
    this.stars?.destroy();
    this.stars = null;
    this.optics = undefined;
    this.dust?.destroy();
    this.dust = null;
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
      if (delta <= 250) this.stars?.scroll(delta * this.atmosphereDrift, this.optics);
    }
    this.hazardOverlayAlpha = this.updateHazardOverlay(delta);
  }

  private updateAtmosphereState(delta: number): void {
    const alpha = getFrameDampingAlpha(0.08, delta);
    this.atmosphereAlpha = Phaser.Math.Linear(this.atmosphereAlpha, this.targetAtmosphereAlpha, alpha);
    this.atmosphereDrift = Phaser.Math.Linear(this.atmosphereDrift, this.targetAtmosphereDrift, alpha);
    this.landmarkAlpha = Phaser.Math.Linear(this.landmarkAlpha, this.targetLandmarkAlpha, alpha);
  }

  private updateHazardOverlay(delta: number): number {
    return updateHazardOverlayRuntime({
      overlay: this.hazardOverlay,
      width: this.currentWidth,
      height: this.currentHeight,
      time: this.elapsed,
      delta,
      accentColor: this.accentColor,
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
