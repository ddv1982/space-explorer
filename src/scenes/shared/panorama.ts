import { SECTOR_PATHS, type SkyObject } from '@/config/flightPaths';
import Phaser from 'phaser';
import { getBackgroundMotion } from '@/config/motionSettings';
import { getVisualQualityProfile } from '@/config/visualQuality';
import { shouldRenderRuntimeSecondaryEffects } from '@/systems/RuntimePerformanceBudget';
import { createSeededRandom } from '@/utils/seededRandom';
import { ease } from '@/systems/flight/passage';
import { PARTICLE, PARTICLE_ATLAS, generateEffectsParticleTextures } from '@/systems/effects/particleTextureFactory';

// Distant traffic uses the existing atlas, never the active pools, collision bodies or gameplay RNG.
const craft = {
  ark: ['transit', '0'],
  hauler: ['transit', '1'],
  ferry: ['transit', '2'],
  ice: ['transit', '3'],
  ore: ['transit', '4'],
  scaffold: ['frontier', '0'],
  hulk: ['frontier', '1'],
  foundry: ['frontier', '2'],
  dock: ['orbital', '1'],
  dish: ['orbital', '2'],
} as const satisfies Record<SkyObject, readonly [string, string]>;

/** Project the same formation on every screen. Wider horizons reveal the trailing ships. */
export function createPanorama(scene: Phaser.Scene, level: number, seed: number, side: -1 | 1) {
  generateEffectsParticleTextures(scene);
  const [lead, companion, colour] = SECTOR_PATHS[level - 1].traffic;
  const random = createSeededRandom('outbound-' + level + '-' + seed);
  const sparse = getVisualQualityProfile().tier === 'low';
  const formation = Array.from({ length: sparse ? 3 : 6 }, (_, i) => {
    const kind = i ? companion : lead;
    const [texture, frame] = craft[kind];
    const hull = scene.add
      .image(0, 0, texture, frame)
      .setDepth(-15.2)
      .setFlipX(side < 0);
    const debris = kind === 'ice' || kind === 'ore' || kind === 'hulk';
    const tilt = debris ? random() * Math.PI : (random() - 0.5) * 0.38;
    const scale = i ? 0.045 + random() * 0.06 : debris ? 0.24 : 0.29;
    const lift = (i % 2 ? 1 : -1) * random() * 0.12;
    hull.setTint(debris ? 0x8795ac : 0xb9cbe1);
    return { hull, scale, tilt, lift, debris };
  });
  const lamp = (frame: string) =>
    scene.add.image(0, 0, PARTICLE_ATLAS, frame).setDepth(-16).setBlendMode(Phaser.BlendModes.ADD).setTint(colour);
  const wake = lamp(PARTICLE.flare);
  const lights = lamp(PARTICLE.glow);
  const heading = level % 2 ? 1 : -1;
  return (progress: number, visibility = 1) => {
    const { width, height } = scene.scale;
    const span = Math.min(width, height);
    const reveal = ease((width / height - 1.05) / 1.35);
    const edge = scene.cameras.main.scrollX + (side === 1 ? width : 0);
    const travel = heading * (progress - 0.5);
    const x = edge - side * span * (0.105 + 0.27 * reveal - 0.145 * travel);
    const y = height * (0.46 + 0.29 * travel);
    const opacity = visibility * (0.49 + reveal * 0.42);
    const extra = shouldRenderRuntimeSecondaryEffects();
    for (let i = 0; i < formation.length; i++) {
      const { hull, scale, tilt, lift, debris } = formation[i];
      const distance = i ? (i % 2 ? 1 : -1) * Math.ceil(i / 2) : 0;
      const extent = Math.min(hull.frame.cutWidth, span * scale * (0.7 + 0.56 * progress));
      const px = x + side * distance * span * 0.156;
      const py = y + span * (lift - distance * 0.075 + travel * distance * 0.04);
      const distanceFromCentre = Math.abs(px - scene.cameras.main.scrollX - width / 2);
      const show = visibility > 0 && (i < 3 || extra) && distanceFromCentre < width / 2 + extent / 2;
      hull.setVisible(show);
      if (!show) continue;
      hull
        .setPosition(px, py)
        .setDisplaySize(extent, (extent * hull.height) / hull.width)
        .setRotation(tilt + side * travel * (debris ? 1.5 : 0.23))
        .setAlpha(opacity * ease((distanceFromCentre / width - 0.18) / 0.15) * (i ? 0.86 : 1));
    }
    const leadVisible = formation[0].hull.visible;
    lights.setVisible(leadVisible);
    wake.setVisible(leadVisible);
    if (!leadVisible) return;
    const size = formation[0].hull.displayWidth;
    const signal = 0.36 + 0.64 * Math.pow(Math.cos(progress * 22), 12);
    lights
      .setPosition(x, y)
      .setDisplaySize(size * 1.52, size * 0.74)
      .setAlpha(opacity * 0.21);
    wake
      .setPosition(x, y)
      .setDisplaySize(size * 1.11, size * 0.064)
      .setAlpha(opacity * signal * 0.67)
      .setAngle(-side * 13);
  };
}

/** A slow pass behind the interface, independent of the combat clock. */
export function ambientTraffic(scene: Phaser.Scene, level: number, side: -1 | 1) {
  const draw = createPanorama(scene, level, 0, side);
  let elapsed = 0;
  draw(0.5, 0.6);
  return (delta: number) => {
    if (delta && getBackgroundMotion() === 'still') return;
    elapsed += Math.min(delta, 100);
    draw(0.5 + Math.sin(elapsed / 24000) * 0.46, 0.6);
  };
}
