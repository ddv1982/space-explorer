import { SmoothStep } from './math';
import type Phaser from 'phaser';
import { regionAt, offsetTo } from '@/systems/exploration/survey';
import type { SurveyTools } from '@/systems/exploration/surveyTools';
import { PARTICLE, PARTICLE_ATLAS } from '@/systems/effects/particleTextureFactory';
import { sightRange } from '@/systems/exploration/sights';
import { phase } from '@/systems/exploration/fieldTrip';
import type { Light } from './light';

// Only one of the three sites can be within a camera span. Position its
// light on the driving surface, keeping the skyline clear of floating UI.
export function overlook(scene: Phaser.Scene, tools: SurveyTools) {
  const { rover } = tools.journey;
  const { sights } = tools;
  const pool = scene.add.image(0, 0, PARTICLE_ATLAS, PARTICLE.glow).setBlendMode(1).setDepth(4);
  const shards = Array.from({ length: 7 }, () =>
    scene.add.image(0, 0, PARTICLE_ATLAS, PARTICLE.flare).setBlendMode(1).setDepth(4)
  );
  return (left: number, base: number, z: number, light: Light, hidden: boolean) => {
    const region = regionAt(rover.x);
    const [at, when] = sights.places[region];
    const x = offsetTo(left, at) * z;
    const visible = !hidden && x > -130 * z && x < scene.scale.width + 130 * z;
    if (!visible && !pool.visible) return;
    pool.setVisible(visible);
    const found = !!(sights.recorded & (1 << region));
    const awake = found || phase(light.hour) === when;
    const tint = found ? 0x71ffd6 : awake ? 0xffde86 : 0xa5ccff;
    const inverted = rover.world.event === 'gravity' && region === 1;
    const road = base - (rover.surface(at) + 2) * z;
    const y = inverted ? scene.scale.height - road : road;
    // The light gathers as the vehicle approaches. A recorded sight settles.
    const proximity = found ? 0 : 1 - SmoothStep(Math.abs(offsetTo(rover.x, at)), sightRange, 720);
    const t = light.time;
    if (visible)
      pool
        .setPosition(x, y)
        .setTint(tint)
        .setAlpha((found ? 0.2 : 0.29 + proximity * 0.18) + 0.06 * Math.sin(t * 2))
        .setDisplaySize(130 * z, 23 * z);
    shards.forEach((s, i) => {
      s.setVisible(visible && (light.detail || i < 4));
      if (!s.visible) return;
      const p = (t * 0.27 + i * 0.618) % 1;
      const dx = Math.sin(i * 17 + t * 0.24) * (48 + (1 - proximity) * 40);
      const water = rover.world.vehicle === 'Skimming';
      const rise = water ? -p * 21 : 4 + p * 23;
      s.setTint(tint)
        .setPosition(x + dx * z, y + (inverted ? rise : -rise) * z)
        .setAlpha(Math.sin(p * Math.PI) * (found ? 0.44 : (awake ? 0.66 : 0.34) + 0.22 * proximity))
        .setDisplaySize((water ? 22 : 6) * z, (water ? 3 : 6) * z);
    });
  };
}
