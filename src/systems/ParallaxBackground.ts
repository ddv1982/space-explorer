import { DUST_ALPHA, farSky, nebula } from './flight/farSky';
import { getFrameDampingAlpha } from '../utils/frameDamping';
import Phaser from 'phaser';
import { resolveRunVariation, type SkyVariation } from './runVariation';
import { getLevelConfig, type LevelSectionConfig, type ScriptedHazardConfig } from '../config/LevelsConfig';
import { SECTOR_PATHS } from '../config/flightPaths';
import { getBackgroundMotion } from '../config/motionSettings';
import { Starfield, type StarOptics } from './parallax/Starfield';
import { updateHazardOverlay as updateHazardOverlayRuntime } from './parallax/hazardOverlay';

const { Clamp, Linear } = Phaser.Math;

interface SectionAtmosphereTargets {
  atmosphereAlpha: number;
  atmosphereDrift: number;
  landmarkAlpha: number;
  hazardOverlayAlpha: number;
  activeHazards: ScriptedHazardConfig[];
}

function getSectionPhaseAtmosphereBias(phase: LevelSectionConfig['phase']): { alpha: number; drift: number } {
  switch (phase) {
    case 'build':
      return { alpha: 0.04, drift: 0.03 };
    case 'hazard':
      return { alpha: 0.07, drift: 0.06 };
    case 'climax':
      return { alpha: 0.1, drift: 0.08 };
    case 'boss-approach':
      return { alpha: -0.04, drift: -0.03 };
    case 'intro':
    default:
      return { alpha: -0.02, drift: -0.01 };
  }
}

export function resolveSectionAtmosphereTargets(
  section: LevelSectionConfig | null,
  sectionProgress: number
): SectionAtmosphereTargets {
  if (!section) {
    return {
      atmosphereAlpha: 1,
      atmosphereDrift: 1,
      landmarkAlpha: 1,
      hazardOverlayAlpha: 0,
      activeHazards: [],
    };
  }

  const progress = Clamp(sectionProgress, 0, 1);
  const musicIntensity = section.musicIntensity ?? 0.5;
  const tension = Clamp(section.tension ?? 0.4, 0, 1);
  const visualModifiers = section.visualModifiers;
  const atmosphereScale = visualModifiers?.atmosphereAlpha ?? 1;
  const driftScale = visualModifiers?.driftScale ?? 1;
  const landmarkScale = visualModifiers?.landmarkAlpha ?? 1;
  const hazardResponseScale = visualModifiers?.hazardResponseScale ?? 1;
  const activeHazards = section.hazardEvents ?? [];
  const phaseBias = getSectionPhaseAtmosphereBias(section.phase);

  let atmosphereAlpha =
    Clamp(0.94 + musicIntensity * 0.14 + tension * 0.08 + progress * 0.04 + phaseBias.alpha, 0.82, 1.14) *
    atmosphereScale;
  atmosphereAlpha = Clamp(atmosphereAlpha, 0.8, 1.18);

  let atmosphereDrift = Clamp(0.95 + musicIntensity * 0.08 + tension * 0.08 + phaseBias.drift, 0.9, 1.16) * driftScale;
  atmosphereDrift = Clamp(atmosphereDrift, 0.88, 1.2);

  const landmarkAlpha = Clamp((0.94 + tension * 0.12 + progress * 0.05) * landmarkScale, 0.78, 1.22);

  const hazardIntensity =
    activeHazards.length === 0
      ? 0
      : Clamp(activeHazards.reduce((sum, hazard) => sum + (hazard.intensity ?? 0.5), 0) / activeHazards.length, 0, 1.2);
  const hazardOverlayAlpha = Clamp(hazardIntensity * 0.18 * hazardResponseScale, 0, 0.22);

  return {
    atmosphereAlpha,
    atmosphereDrift,
    landmarkAlpha,
    hazardOverlayAlpha,
    activeHazards,
  };
}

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
  private travel = 0;
  private drift = 0;
  private inset = 0;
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

  create(scene: Phaser.Scene, level: number, sky = resolveRunVariation(scene).sky, inset = 0): void {
    this.destroy();
    this.level = level;
    this.sky = sky;
    const { accentColor, planetPalette } = getLevelConfig(level);
    this.accentColor = accentColor;
    this.stars = new Starfield(scene, planetPalette[1], -20, sky.starOffsets);
    this.dust = nebula(scene, level, sky);
    this.resize(scene.cameras.main.width, scene.cameras.main.height, inset);

    // Additive layered strokes deliver neon hazard glow without a full-screen Glow blur FBO pass.
    this.hazardOverlay = scene.add.graphics().setDepth(-5).setBlendMode(Phaser.BlendModes.ADD).setVisible(false);
  }

  resize(width: number, height: number, inset = 0): void {
    if (!this.stars || width <= 0 || height <= 0) return;
    this.currentWidth = width - 2 * inset;
    this.currentHeight = height;
    this.stars.resize(width, height, -inset);
    this.inset = inset;
    // A second resize event can leave the orbital pose cached in Still.
    this.pan(this.travel);
  }

  // Move only within the overscan already paid for by the nebula texture.
  // The planet advances faster. Neither layer follows the player's steering.
  pan(travel: number) {
    this.travel = travel;
    if (this.dust)
      farSky(this.dust, this.sky, this.currentWidth + 2 * this.inset, this.currentHeight, travel, this.inset);
  }

  handoff() {
    return { travel: this.travel, alpha: this.atmosphereAlpha * DUST_ALPHA, drift: this.drift };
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
    this.travel = 0;
    this.drift = 0;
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
      this.dust?.setAlpha(DUST_ALPHA * this.atmosphereAlpha);
      if (delta <= 250) {
        // Sweep fastest at the belt, then match the crossing's cruising speed.
        const speed = 1.8 + 6.4 * this.travel * (1 - this.travel);
        const step = delta * this.atmosphereDrift * speed;
        this.drift += step;
        this.stars?.scroll(step, this.optics);
      }
    }
    this.hazardOverlayAlpha = this.updateHazardOverlay(delta);
  }

  private updateAtmosphereState(delta: number): void {
    const alpha = getFrameDampingAlpha(0.08, delta);
    this.atmosphereAlpha = Linear(this.atmosphereAlpha, this.targetAtmosphereAlpha, alpha);
    this.atmosphereDrift = Linear(this.atmosphereDrift, this.targetAtmosphereDrift, alpha);
    this.landmarkAlpha = Linear(this.landmarkAlpha, this.targetLandmarkAlpha, alpha);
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

  get hasNebula() {
    for (const hazard of this.activeHazards) {
      if (hazard.type === 'nebula-ambush' && hazard.intensity !== 0) return true;
    }
    return false;
  }

  snapshot() {
    const sector = SECTOR_PATHS[this.level - 1];
    return {
      world: sector.world,
      path: sector.paths[this.sky.pathIndex].name,
      // The top-right vertex keeps the run tint. The top-left also blends in the planet's palette.
      sky: { mirrored: this.dust?.flipX, tint: this.dust?.tintTopRight, starOffsets: this.sky.starOffsets },
    };
  }
}
