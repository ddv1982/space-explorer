import { veins } from '@/config/surfaces';
import type Phaser from 'phaser';
import type { SurveyTools } from '@/systems/exploration/surveyTools';
import { offsetTo, onDeck } from '@/systems/exploration/survey';
import { terrain } from '@/systems/exploration/terrain';
import { site, flags } from '@/config/discoveries';
import { PARTICLE_ATLAS, PARTICLE } from '@/systems/effects/particleTextureFactory';
import type { Light } from './light';

// Keep the drawing in local road units. The winding seams, ice fractures
// and broken reflections follow the same profile as the moving vehicle.
export function surveyLights(scene: Phaser.Scene, tools: SurveyTools, points: number[]) {
  const { journey } = tools;
  const { rover } = journey;
  const { world } = rover;
  const water = world.vehicle === 'Skimming';
  const sites = points.map((x, i) => {
    const raised = onDeck(journey.plan, x);
    const y = terrain(world, x);
    const mineral = i === site.sampleA || i === site.sampleB;
    const [colour, reach, spacing] = mineral ? veins[world.samples[i - site.sampleA]] : [world.colour, 106, 3];
    const glow = scene.add.image(0, 0, PARTICLE_ATLAS, PARTICLE.glow).setBlendMode(1).setDepth(4).setTint(colour);
    const glint = raised && mineral;
    if (glint) glow.setFrame(PARTICLE.flare);
    const seam = i < site.sampleA || raised ? undefined : scene.add.graphics().setDepth(3.95).setBlendMode(1);
    const ripple = water && world.event !== 'leviathan';
    if (seam)
      for (let side = -1; side <= 1; side += 2) {
        let ax = 0,
          ay = 3;
        for (let n = 1; n <= 12; n++) {
          const dx = (n * side * reach) / 12;
          const grain = Math.sin(n * 17 + side + x);
          const depth = ripple ? n * 2.7 : 4 + n * (mineral ? 1.35 : 0.65) + grain * (mineral ? 3 : 5);
          const dy = y - terrain(world, x + dx) + depth;
          const alpha = 1 - n / 13;
          if (ripple) {
            const start = grain * dx;
            seam.lineStyle(1.6, colour, alpha).lineBetween(start, dy, start + side * (8 + 10 * alpha), dy);
          } else {
            seam.lineStyle(mineral ? 1.7 : 2.6, colour, alpha).lineBetween(ax, ay, dx, dy);
            if (n % spacing === 0)
              seam.lineStyle(1, colour, alpha * 0.8).lineBetween(dx, dy, dx + side * 13, dy + 7 + grain * 6);
            ax = dx;
            ay = dy;
          }
        }
      }
    return { x, y, glow, seam, mineral, raised, glint };
  });
  // Prime the shape program with an existing stroke off camera during descent.
  let cold = true;
  return (left: number, base: number, z: number, light: Light, mask: number, deploy: number) => {
    const power = Math.sin(tools.sweep * Math.PI);
    const width = scene.scale.width;
    for (let i = 0; i < sites.length; i++) {
      const { x, y, glow, seam, mineral, raised, glint } = sites[i];
      const px = offsetTo(left, x) * z;
      const visible = deploy === 1 && px >= -120 * z && px < width + 120 * z;
      if (visible !== glow.visible) glow.setVisible(visible);
      if (seam) {
        if (cold && !visible) seam.setPosition(-200, 0);
        const draw = visible || cold;
        if (seam.visible !== draw) seam.setVisible(draw);
        cold = false;
      }
      if (!visible) continue;
      const distance = Math.abs(offsetTo(rover.x, x));
      const near = Math.max(0, 1 - distance / tools.range);
      const found = !!(mask & (1 << i));
      const restored = i === site.station && !!(mask & flags.station);
      const shimmer = 0.83 + 0.17 * Math.sin(light.time * 2 + i);
      const energy = Math.min(1, near * power + (restored ? 0.62 : found ? 0.08 : mineral ? 0.72 : 0.4) * shimmer);
      const inverted = world.event === 'gravity' && (i === site.station || i === site.second);
      const road = base - (raised || rover.wonder.wave[1] ? rover.surface(x) : y) * z;
      const py = inverted ? scene.scale.height - road : road;
      const drift = water ? Math.sin(light.time * 1.25 + i) * 7 : 0;
      glow
        .setPosition(px + drift * z, py + 4 * z)
        .setAlpha(energy * (glint ? 1 : 0.6))
        .setDisplaySize((glint ? 54 : restored ? 185 : 112) * z, (glint ? 12 : water ? 16 : 31) * z);
      seam
        ?.setPosition(px + drift * z, py)
        .setScale(z, inverted ? -z : z)
        .setAlpha(energy);
    }
  };
}
