import { veins } from '@/config/surfaces';
import type Phaser from 'phaser';
import type { SurveyTools } from '@/systems/exploration/surveyTools';
import { offsetTo, onDeck } from '@/systems/exploration/survey';
import { terrain } from '@/systems/exploration/terrain';
import { site } from '@/config/discoveries';
import { PARTICLE_ATLAS, PARTICLE } from '@/systems/effects/particleTextureFactory';
import type { Light } from './light';

/** Width and strength of each stroke along a crack, from its glow to its core. */
const BLOOM = [
  [13, 0.05],
  [8, 0.08],
  [4, 0.18],
  [1.3, 0.8],
] as const;

// Keep the drawing in local road units. The winding seams, ice fractures
// and broken reflections follow the same profile as the moving vehicle.
export function surveyLights(scene: Phaser.Scene, tools: SurveyTools, points: number[]) {
  const { journey } = tools;
  const { rover } = journey;
  const { world } = rover;
  const water = world.vehicle === 'Skimming';
  const liquid = water && world.event !== 'leviathan';
  // Daylight washes out the station against mirrored skies and sunlit basalt.
  const daylightBoost = liquid ? 0.3 : world.event === 'embers' ? 0.16 : 0;
  const sites = points.map((x, i) => {
    const raised = onDeck(journey.plan, x);
    const y = terrain(world, x);
    const mineral = i === site.sampleA || i === site.sampleB;
    const [colour, reach, spacing] = mineral ? veins[world.samples[i - site.sampleA]] : [world.colour, 106, 3];
    const glow = liquid
      ? undefined
      : scene.add.image(0, 0, PARTICLE_ATLAS, PARTICLE.glow).setBlendMode(1).setDepth(4).setTint(colour);
    const glint = raised && mineral;
    if (glint) glow?.setFrame(PARTICLE.flare);
    const seam = !glow || i < site.sampleA || raised ? undefined : scene.add.graphics().setDepth(3.95).setBlendMode(1);
    if (seam)
      for (let side = -1; side <= 1; side += 2) {
        let ax = 0,
          ay = 3;
        for (let n = 1; n <= 12; n++) {
          const grain = Math.sin(n * n * 17 + side + x);
          const dx = ((n + 0.39 * grain) * side * reach) / 12;
          const depth = 4 + n * (mineral ? 1.35 : 0.65) + grain * (mineral ? 2.4 : 1.8);
          const dy = y - terrain(world, x + dx) + depth;
          const alpha = 1 - n / 13;
          // Light wells up out of the crack: a wide bloom, a warm throat and a thin bright line.
          for (const [wide, strength] of BLOOM) {
            seam.lineStyle(wide * (0.4 + alpha), colour, alpha * strength).lineBetween(ax, ay, dx, dy);
            if (n % spacing === 0)
              seam
                .lineStyle(wide * 0.6 * alpha, colour, alpha * strength * 0.7)
                .lineBetween(dx, dy, dx + side * 13, dy + 5 + grain * 3);
          }
          ax = dx;
          ay = dy;
        }
      }
    return { x, y, glow, seam, mineral, raised, glint, colour };
  });
  return (left: number, base: number, z: number, light: Light, mask: number, deploy: number) => {
    const power = Math.sin(tools.sweep * Math.PI);
    const width = scene.scale.width;
    // At the widest zoom two sites can share the water, including across the seam.
    let count = 0;
    light.sites[0][3] = light.sites[1][3] = -256;
    for (let i = 0; i < sites.length; i++) {
      const { x, y, glow, seam, mineral, raised, glint, colour } = sites[i];
      const offset = offsetTo(left, x);
      const px = offset * z;
      const visible = deploy === 1 && px >= -120 * z && px < width + 120 * z;
      if (glow && visible !== glow.visible) glow.setVisible(visible);
      if (seam && seam.visible !== visible) seam.setVisible(visible);
      if (!visible) continue;
      const distance = Math.abs(offsetTo(rover.x, x));
      const near = Math.max(0, 1 - distance / tools.range);
      const found = !!(mask & (1 << i));
      const shimmer = 0.83 + 0.17 * Math.sin(light.time * 2 + i);
      const station = i === site.station;
      const fresh = mineral ? 0.72 : station ? 0.4 + daylightBoost * light.day : 0.4;
      const resting = found ? (station ? 0.14 : 0.08) : fresh * shimmer;
      const energy = Math.min(1, near * power + resting);
      if (!glow) {
        if (count === light.sites.length) break;
        const signal = light.sites[count++];
        signal[0] = ((colour >> 16) * energy) / 255;
        signal[1] = (((colour >> 8) & 255) * energy) / 255;
        signal[2] = ((colour & 255) * energy) / 255;
        signal[3] = offset;
        continue;
      }
      const inverted = world.event === 'gravity' && (i === site.station || i === site.second);
      const road = base - (raised || rover.wonder.wave[1] ? rover.surface(x) : y) * z;
      const py = inverted ? scene.scale.height - road : road;
      glow
        .setPosition(px, py + 4 * z)
        .setAlpha(energy * (glint ? 1 : 0.6))
        .setDisplaySize((glint ? 54 : 112) * z, (glint ? 12 : water ? 16 : 31) * z);
      seam
        ?.setPosition(px, py)
        .setScale(z, inverted ? -z : z)
        .setAlpha(energy);
    }
  };
}
