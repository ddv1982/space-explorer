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
  const { event, colour } = world;
  const flock = wildlifeView(scene, tools);
  const { forks, props } = journey.plan;
  const { heart } = journey;
  const light = () => scene.add.image(0, 0, PARTICLE_ATLAS, PARTICLE.flare).setBlendMode(1).setDepth(4);
  let deck: ReturnType<typeof viaduct> | undefined;
  const guide = light().setTint(0xffdf96);
  const gates = forks.map((x) => ({ x, y: terrain(world, x), lamps: [light(), light()] }));
  const [sheet, ...frames] = props;
  const count = !frames.length
    ? 0
    : event === 'dawn'
      ? 14
      : event === 'choir'
        ? journey.plan.steps.length
        : event === 'nursery'
          ? 17
          : 7;
  const art = Array.from({ length: count }, (_, i) => {
    const x =
      event === 'choir'
        ? journey.stepX(i)
        : heart + (i - (count - 1) * 0.5) * (event === 'nursery' ? 154 : event === 'dawn' ? 90 : 320);
    const size =
      event === 'clock' ? 190 + (i % 3) * 49 : event === 'nursery' ? 62 + (i % 4) * 18 : 116 + ((i * 37) % 140);
    return {
      x,
      y: terrain(world, x),
      size,
      sprite: scene.add
        .image(0, 0, 'surface-' + sheet, frames[i % frames.length])
        .setDepth(-1)
        .setVisible(false),
      glow: light().setVisible(false),
    };
  });
  const travellers =
    event === 'beacon' || event === 'garden' || event === 'windows' || event === 'dawn'
      ? Array.from({ length: 3 }, (_, i) =>
          scene.add
            .image(0, 0, 'transit', i % 2)
            .setDepth(-0.5)
            .setVisible(false)
        )
      : [];
  let effects: ReturnType<typeof trailEffects> | undefined;
  let wasVisible = false;
  return (left: number, base: number, z: number, sky: Light, mask: number, pass: boolean) => {
    const power = journey.inside;
    if (rover.bridge) deck ??= viaduct(scene, journey);
    deck?.(left, base, z, sky.day);
    guide.setVisible(!pass && power > 0 && !journey.completed);
    if (guide.visible) {
      const size = (0.82 + 0.18 * Math.cos(sky.time * 3)) * z;
      const y = base - (rover.surface(journey.goal) + rover.spec.lift + 48) * z;
      // The ceiling slides in from above as the trail opens, just like rockFace.
      const markerY = journey.plan.path === 'inversion' ? scene.scale.height * power - y : y;
      guide
        .setPosition((journey.goal - left) * z, markerY)
        .setDisplaySize(36 * size, 115 * size)
        .setAlpha(power * 0.86);
    }
    const awake = journey.completed || !!(mask & flags.wonder);
    const { width: w, height: h } = scene.scale;
    flock(left, base, z, sky, power, !!(mask & flags.wildlife));
    const opened = journey.open(sky.hour, mask);
    for (const gate of gates) {
      const x = offsetTo(left, gate.x) * z;
      for (let j = 0; j < 2; j++) {
        const lamp = gate.lamps[j];
        lamp.setVisible(!pass && power === 0 && x > -90 * z && x < w + 90 * z);
        if (lamp.visible)
          lamp
            .setPosition(x + (j ? 32 : -32) * z, base - (gate.y + 31) * z)
            .setTint(awake ? 0x66ffcb : opened ? 0xffdd94 : 0x7890b9)
            .setDisplaySize(16 * z, 70 * z)
            .setAlpha(opened ? 0.75 + 0.19 * Math.sin(sky.time * 2 + j) : 0.32);
      }
    }
    if (!power && !wasVisible) return;
    wasVisible = power > 0;
    if (power) effects ??= trailEffects(scene, journey);
    effects?.(left, base, z, sky, power, awake);
    const { time } = sky;
    for (let i = 0; i < art.length; i++) {
      const { x, y, size, sprite, glow } = art[i];
      const px = (x - left) * z;
      const visible = power > 0 && px > -size * z && px < w + size * z;
      sprite.setVisible(visible);
      glow.setVisible(visible);
      if (!visible) continue;
      const near = Math.max(0, 1 - Math.abs(x - rover.x) / 390);
      const reached = journey.stepsDone > 0 && Math.abs(x - journey.stepX(journey.stepsDone - 1)) < 300;
      const lit =
        event === 'dawn'
          ? Number(i < ports)
          : awake || reached
            ? 1
            : event === 'choir'
              ? Number(x === journey.goal)
              : near;
      const depth = Math.min(1, Math.abs(px - w * 0.5) / w);
      const haze = (1 - depth * 0.3) * (0.72 + sky.day * 0.28);
      const sway = Math.sin(time * 1.3 + i);
      let py = base - (y + size * 0.39) * z,
        scale = 1,
        angle = 0;
      if (event === 'clock') angle = (i % 2 ? -1 : 1) * 0.15 * Math.sin(time * (awake ? 2 : 0.55));
      if (event === 'suns') py += size * 0.08 * z;
      if (event === 'windows') py -= (awake ? 42 : 16) * z;
      if (event === 'sails') {
        py = h * (0.33 + 0.046 * sway);
        scale = lit ? 0.24 + 0.76 * lit : 0.13;
        if (journey.stepsDone) angle = 0.38 * Math.sin(time * 0.6 + i);
      }
      if (event === 'garden') {
        py -= z * (85 + 14 * sway);
        angle = 0.1 * Math.sin(time * 0.7 + i);
      }
      if (event === 'nursery') {
        py -= z * (6 + 4 * sway);
        scale = 0.32 + 0.68 * lit;
        angle = 0.07 * sway;
      }
      if (event === 'dawn') py = base - (y + size * 0.34) * z;
      const span = size * z;
      sprite
        .setPosition(px, py)
        .setDisplaySize(span * scale, span)
        .setRotation(angle)
        .setTint(event === 'sails' || event === 'embers' ? 0xffcc88 : sky.day > 0.3 ? 0xe1eaff : 0x858bbf)
        .setAlpha(power * haze * (0.51 + 0.37 * lit));
      glow
        .setPosition(px, py - span * 0.28)
        .setDisplaySize(span * 0.84, span * 0.38)
        .setAlpha(power * lit * (0.46 + 0.16 * sway))
        .setTint(colour);
    }
    for (let i = 0; i < travellers.length; i++) {
      const ship = travellers[i];
      ship.setVisible(awake && power > 0);
      if (ship.visible)
        ship
          .setPosition(((time * 0.041 + i * 0.3) % 1) * w, h * (0.42 + 0.04 * i))
          .setDisplaySize(52 * z, 36 * z)
          .setAlpha(0.84 * power);
    }
  };
}
