import type { Headlight } from './vehicle';
import { trailEffects } from './trailEffects';
import { viaduct } from './viaduct';
import type Phaser from 'phaser';
import type { SurveyTools } from '@/systems/exploration/surveyTools';
import { flags } from '@/config/discoveries';
import { wildlifeView } from './wildlife';
import type { Light } from './light';
export function trailArt(scene: Phaser.Scene, tools: SurveyTools, ports: number) {
  const { journey } = tools;
  const flock = wildlifeView(scene, tools);
  const deck = journey.plan.path === 'bridge' ? viaduct(scene, journey) : undefined;
  let effects: ReturnType<typeof trailEffects> | undefined;
  let wasVisible = false;
  return (left: number, base: number, z: number, sky: Light, mask: number, power: number, lamp: Headlight) => {
    deck?.(left, base, z, sky.day);
    const awake = journey.completed || !!(mask & flags.wonder);
    flock(left, base, z, sky, power, !!(mask & flags.wildlife));
    if (!power && !wasVisible) return;
    wasVisible = power > 0;
    if (power) effects ??= trailEffects(scene, journey, ports);
    effects?.(left, base, z, sky, power, awake, lamp);
  };
}
