import type { Headlight } from './vehicle';
import { trailEffects } from './trailEffects';
import { viaduct } from './viaduct';
import type Phaser from 'phaser';
import type { Journey } from '@/systems/exploration/journey';
import { surfaceShaders } from '@/config/surfaceShaders';
import { flags } from '@/config/discoveries';
import type { Light } from './light';
// The two falls are fixed in the world even after the player changes
// direction. Draw a transparent pixel during descent to warm the program.
function curtains(scene: Phaser.Scene, journey: Journey) {
  const radius = -journey.plan.steps[0][0];
  let cold = true;
  const sheets = [-1, 1].map((side) => {
    const x = journey.heart + side * radius;
    const floor = journey.rover.surface(x);
    const water = scene.add
      .shader(
        { name: 'SurfaceFalls', fragmentSource: surfaceShaders.waterfall, initialUniforms: { uAir: 0 } },
        0,
        0,
        1,
        1,
        ['surface-air']
      )
      .setDepth(8.5);
    return { x, floor, water, fall: [0, 1, 0, 0] };
  });
  return (left: number, base: number, z: number, sky: Light, power: number) => {
    for (const { x, floor, water, fall } of sheets) {
      const px = (x - left) * z;
      const h = base - (floor - 38) * z;
      const visible = power > 0 && px > -200 * z && px < scene.scale.width + 200 * z && h > 0;
      water.setVisible(cold || visible);
      if (!cold && !visible) continue;
      fall[0] = sky.time;
      fall[1] = h / z;
      fall[2] = power;
      // The spray closes behind a passing vehicle. Slowing opens a wider view.
      fall[3] = Math.max(0, 1 - Math.abs(journey.rover.x - x) / 280) * (1 - journey.rover.wonder.response);
      water
        .setUniform('uFall', fall)
        .setPosition(visible ? px : 1, visible ? h / 2 : 1)
        .setScale(visible ? 400 * z : 1, visible ? h : 1);
    }
    cold = false;
  };
}

export function trailArt(scene: Phaser.Scene, journey: Journey) {
  const falls = journey.rover.world.event === 'shoal' ? curtains(scene, journey) : undefined;
  const deck = journey.plan.path === 'bridge' ? viaduct(scene, journey) : undefined;
  let effects: ReturnType<typeof trailEffects> | undefined;
  // The crystals and sail use the site shader. Give them an initial
  // draw and a hide frame at landing, before an encounter is visible.
  const event = journey.rover.world.event;
  let prime = event === 'choir' || event === 'sails';
  let wasVisible = false;
  return (left: number, base: number, z: number, sky: Light, mask: number, power: number, lamp: Headlight) => {
    falls?.(left, base, z, sky, power);
    deck?.(left, base, z, sky.day, sky.time);
    const awake = journey.completed || !!(mask & flags.wonder);
    if (!power && !wasVisible && !prime) return;
    wasVisible = power > 0 || prime;
    prime = false;
    effects ??= trailEffects(scene, journey, sky.returning);
    effects(left, base, z, sky, power, awake, lamp);
  };
}
