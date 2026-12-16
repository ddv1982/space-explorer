import Phaser from 'phaser';
import { regionAt, offsetTo } from '@/systems/exploration/survey';
import type { SurveyTools } from '@/systems/exploration/surveyTools';
import { PARTICLE, PARTICLE_ATLAS } from '@/systems/effects/particleTextureFactory';
import { terrain } from '@/systems/exploration/terrain';
import { phase } from '@/systems/exploration/fieldTrip';
import type { Light } from './light';

// Only one of the three sites can be within a camera span. Position its
// light from the terrain, keeping the skyline clear of floating UI.
export function overlook(scene: Phaser.Scene, tools: SurveyTools) {
  const { rover } = tools.journey;
  const { sights } = tools;
  const heights = sights.places.map(([x]) => terrain(rover.world, x));
  const pool = scene.add.image(0, 0, PARTICLE_ATLAS, PARTICLE.glow).setBlendMode(1).setDepth(4);
  const shards = Array.from({ length: 14 }, () =>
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
    const y = base - (heights[region] + rover.spec.lift + 10) * z;
    const t = light.time;
    if (visible)
      pool
        .setPosition(x, y)
        .setTint(tint)
        .setAlpha(0.49 + 0.12 * Math.sin(t * 2))
        .setDisplaySize(167 * z, 42 * z);
    shards.forEach((s, i) => {
      s.setVisible(visible && (light.detail || i < 7));
      if (!s.visible) return;
      const p = (t * 0.27 + i * 0.618) % 1;
      const dx = region === 2 ? (i % 2 ? 1 : -1) * 60 * Math.sqrt(1 - p * p) : Math.sin(i * 2.7 + t * 0.72) * 36;
      const h = region === 0 ? 37 + 17 * Math.sin(i + t) : p * 95;
      s.setTint(tint)
        .setPosition(x + dx * z, y - h * z)
        .setAlpha(Math.sin(p * Math.PI) * (awake ? 0.96 : 0.44))
        .setDisplaySize(((i % 3) + 3) * z, (region === 1 ? 22 : 8) * z);
    });
  };
}
