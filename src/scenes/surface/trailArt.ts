import type { Headlight } from './vehicle';
import { trailEffects } from './trailEffects';
import { viaduct } from './viaduct';
import { offsetTo } from '@/systems/exploration/survey';
import type Phaser from 'phaser';
import type { SurveyTools } from '@/systems/exploration/surveyTools';
import { terrain } from '@/systems/exploration/terrain';
import { flags } from '@/config/discoveries';
import { PARTICLE, PARTICLE_ATLAS } from '@/systems/effects/particleTextureFactory';
import { wildlifeView } from './wildlife';
import type { Light } from './light';
export function trailArt(scene: Phaser.Scene, tools: SurveyTools, ports: number) {
  const { journey } = tools;
  const { rover } = journey;
  const { world } = rover;
  const flock = wildlifeView(scene, tools);
  const { forks } = journey.plan;
  const light = () => scene.add.image(0, 0, PARTICLE_ATLAS, PARTICLE.flare).setBlendMode(1).setDepth(4);
  let deck: ReturnType<typeof viaduct> | undefined;
  // Keep the entrances recognisable at night. Each lamp sits on its
  // own terrain sample, even when the approach slopes sharply.
  const gates = forks.flatMap((x) => [-32, 32].map((dx) => ({ x: x + dx, y: terrain(world, x + dx), lamp: light() })));
  let effects: ReturnType<typeof trailEffects> | undefined;
  let wasVisible = false;
  return (left: number, base: number, z: number, sky: Light, mask: number, pass: boolean, lamp: Headlight) => {
    const power = journey.inside;
    if (rover.bridge) deck ??= viaduct(scene, journey);
    deck?.(left, base, z, sky.day);
    const awake = journey.completed || !!(mask & flags.wonder);
    const w = scene.scale.width;
    flock(left, base, z, sky, power, !!(mask & flags.wildlife));
    const opened = journey.open(sky.hour, mask);
    for (const { x, y, lamp } of gates) {
      const px = offsetTo(left, x) * z;
      lamp.setVisible(!pass && power === 0 && px > -30 * z && px < w + 30 * z);
      if (lamp.visible)
        lamp
          .setPosition(px, base - (y + 4) * z)
          .setTint(awake ? 0x66ffcb : opened ? 0xffdd94 : 0x9ab8ed)
          .setDisplaySize(36 * z, 15 * z)
          .setAlpha(opened ? 0.8 + 0.15 * Math.sin(sky.time * 2 + x) : 0.5);
    }
    if (!power && !wasVisible) return;
    wasVisible = power > 0;
    if (power) effects ??= trailEffects(scene, journey, ports);
    effects?.(left, base, z, sky, power, awake, lamp);
  };
}
