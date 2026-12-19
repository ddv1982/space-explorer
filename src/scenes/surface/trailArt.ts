import type { Headlight } from './vehicle';
import { trailEffects } from './trailEffects';
import { viaduct } from './viaduct';
import type Phaser from 'phaser';
import type { Journey } from '@/systems/exploration/journey';
import { flags } from '@/config/discoveries';
import type { Light } from './light';
export function trailArt(scene: Phaser.Scene, journey: Journey, ports: number) {
  const deck = journey.plan.path === 'bridge' ? viaduct(scene, journey) : undefined;
  let effects: ReturnType<typeof trailEffects> | undefined;
  let wasVisible = false;
  return (left: number, base: number, z: number, sky: Light, mask: number, power: number, lamp: Headlight) => {
    deck?.(left, base, z, sky.day);
    const awake = journey.completed || !!(mask & flags.wonder);
    if (!power && !wasVisible) return;
    wasVisible = power > 0;
    if (power) effects ??= trailEffects(scene, journey, ports);
    effects?.(left, base, z, sky, power, awake, lamp);
  };
}
