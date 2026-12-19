import { groundedArt } from './landmarks';
import type { Headlight } from './vehicle';
import Phaser from 'phaser';
import type { Journey } from '@/systems/exploration/journey';
import type { Light } from './light';
import { PARTICLE, PARTICLE_ATLAS } from '@/systems/effects/particleTextureFactory';

// Local effects share the field clock and atlas. The landscape pass handles
// the far response. Only the active trail owns these sprites.
export function trailEffects(scene: Phaser.Scene, journey: Journey, ports: number) {
  const { rover, heart, plan } = journey;
  const { event, colour } = rover.world;
  const ice = event === 'leviathan';
  const ash = event === 'embers';
  const dust = event === 'beacon';
  const spray = event === 'shoal' || event === 'garden' || event === 'suns';
  const buried = dust || event === 'dawn';
  const vessel = buried
    ? scene.add
        .image(0, 0, dust ? 'surface-wreck' : 'transit', dust ? undefined : '0')
        .setDepth(-0.6)
        .setAngle(dust ? 9 : 31)
    : undefined;
  const travellers =
    event === 'clock' ||
    event === 'sails' ||
    event === 'beacon' ||
    event === 'garden' ||
    event === 'windows' ||
    event === 'dawn'
      ? Array.from({ length: 3 }, (_, i) =>
          scene.add
            .image(0, 0, 'transit', i % 2)
            .setDepth(-0.5)
            .setVisible(false)
        )
      : [];
  const cracks = ice ? scene.add.graphics().setDepth(3.2) : undefined;
  if (cracks) {
    // Pre-bake the fissures in local coordinates. Only the opacity pulses.
    for (let i = -6; i <= 6; i++) {
      let x = i * 149,
        y = -rover.surface(heart + x);
      for (let j = 0; j < 7; j++) {
        const side = Math.sin(i * 31 + j * 19);
        const dx = side * 33;
        const dy = 6 + Math.abs(side) * 4;
        cracks.lineStyle(1.5, 0xc0f4ff, 0.52 - j * 0.062).lineBetween(x, y, x + dx, y + dy);
        if (j % 2) cracks.lineStyle(1, 0x88dcff, 0.31).lineBetween(x, y, x - dx * 0.81, y + 14);
        x += dx;
        y += dy;
      }
    }
  }
  // The choir needs three playable crystals. The last sail follows the
  // approach direction, while the distant fleet lights stay on the horizon.
  function instrument(i: number, frame: 'crystal' | number, size: number) {
    const draw = groundedArt(scene, rover.world, frame, size);
    let x = NaN,
      y = 0,
      slope = 0;
    return (left: number, base: number, z: number, sky: Light, lamp: Headlight, power: number, awake: boolean) => {
      // Only a new approach from the opposite direction can move the sail.
      const at = journey.stepX(i);
      if (x !== at) {
        x = at;
        y = rover.surface(x);
        slope = (rover.surface(x + 32) - rover.surface(x - 32)) / 64;
      }
      const charge =
        awake || i < journey.stepsDone ? 1 : i === journey.stepsDone ? 0.48 + 0.23 * Math.cos(sky.time * 2.6) : 0;
      draw((x - left) * z, base - y * z, z, sky, lamp, charge, power, slope);
    };
  }
  const instruments =
    event === 'choir'
      ? plan.steps.map((_, i) => instrument(i, 'crystal', 104 + i * 14))
      : event === 'sails'
        ? [instrument(plan.steps.length - 1, 9, 126)]
        : [];
  const replies =
    event === 'dawn'
      ? Array.from({ length: ports }, () =>
          scene.add.image(0, 0, PARTICLE_ATLAS, PARTICLE.glow).setBlendMode(1).setDepth(-2).setTint(0xffdb94)
        )
      : [];
  const cue = scene.add.image(0, 0, PARTICLE_ATLAS, PARTICLE.glow).setBlendMode(1).setDepth(4);
  const frame = ash ? PARTICLE.fire : dust || spray ? PARTICLE.smoke : PARTICLE.spark;
  const tint = ash ? 0xff822c : spray ? 0xc1faff : dust ? 0xffc690 : colour;
  const motes = Array.from({ length: 24 }, (_, i) => ({
    side: Math.sin(i * 37),
    sprite: scene.add
      .image(0, 0, PARTICLE_ATLAS, frame)
      .setTint(tint)
      .setDepth(4)
      .setBlendMode(dust ? 0 : 1),
  }));
  return (left: number, base: number, z: number, sky: Light, power: number, awake: boolean, lamp: Headlight) => {
    cracks
      ?.setVisible(power > 0)
      .setPosition((heart - left) * z, base)
      .setScale(z)
      .setAlpha(power * (0.34 + 0.4 * journey.progress + 0.2 * Math.sin(sky.time * 2)));
    const t = sky.time;
    const { width: w, height: h } = scene.scale;
    for (let i = 0; i < travellers.length; i++) {
      const ship = travellers[i];
      ship.setVisible(awake && power > 0);
      if (ship.visible)
        ship
          .setPosition(((t * 0.041 + i * 0.3) % 1) * w, h * (0.42 + 0.04 * i))
          .setDisplaySize(52 * z, 36 * z)
          .setAlpha(0.84 * power);
    }
    const goal = journey.goal;
    const gx = (goal - left) * z;
    for (const draw of instruments) draw(left, base, z, sky, lamp, power, awake);
    for (let i = 0; i < replies.length; i++) {
      const u = (i + 0.5) / replies.length;
      replies[i]
        .setPosition(scene.scale.width * (0.08 + u * 0.84), scene.scale.height * (0.5 + 0.05 * Math.sin(i * 4.3)))
        .setDisplaySize(17 * z, 11 * z)
        .setAlpha(power * (0.64 + 0.3 * Math.sin(t * 1.6 - i)));
    }
    cue.setVisible(power > 0 && !journey.riding && !journey.completed && gx > -60 * z && gx < w + 60 * z);
    if (cue.visible) {
      const y = base - (rover.surface(goal) + 6) * z;
      cue
        .setPosition(gx, plan.path === 'inversion' ? scene.scale.height * power - y : y)
        .setTint(0xffdc92)
        .setDisplaySize(106 * z, 27 * z)
        .setAlpha(power * (0.69 + 0.14 * Math.cos(t * 2)));
    }
    const mid = (heart - left) * z;
    vessel?.setVisible(power > 0 && mid > -300 * z && mid < w + 300 * z);
    const progress = journey.progress;

    const focus = journey.completed ? journey.stepX(plan.steps.length - 1) : journey.goal;
    const cx = (focus - left) * z;
    const visible = power && cx > -340 * z && cx < scene.scale.width + 340 * z;
    const n = visible ? (sky.detail ? motes.length : 9) : 0;
    const ground = visible ? base - rover.surface(focus) * z : 0;

    for (let i = 0; i < motes.length; i++) {
      const { sprite: mote, side } = motes[i];
      mote.setVisible(i < n);
      if (!mote.visible) continue;
      const f = (t * (ash ? 0.61 : spray ? 0.44 : 0.26) + i * 0.618) % 1;
      const spread = spray || dust ? 160 : 85;
      const x = cx + z * (side * spread * (0.5 + f) + f * sky.storm * 60);
      let y = ground - z * (10 + f * (ash ? 235 : dust ? 80 : 120));
      if (event === 'gravity') y = scene.scale.height * power - y;
      if (event === 'garden') y = ground - (1 - f) * 310 * z;
      if (event === 'suns') y = base - (rover.surface(left + x / z) + Math.sin(f * Math.PI) * 18) * z;
      const size =
        z * (event === 'suns' ? 22 + 25 * f : spray || dust ? 45 + 83 * f : ash ? 28 - 19 * f : 6 + 4 * side);
      mote
        .setPosition(x, y)
        .setDisplaySize(size, size * (spray ? 1.55 : 1))
        .setAlpha(power * Math.sin(Math.PI * f) * (spray || dust ? 0.095 : ash ? 0.8 : 0.59));
    }
    if (vessel?.visible) {
      const lift = awake ? 1 : progress;
      vessel
        .setPosition(mid, base - (rover.surface(heart) + lift * 124 - 28) * z)
        .setDisplaySize((dust ? 454 : 320) * z, (dust ? 415 : 265) * z)
        .setTint(
          dust ? Phaser.Display.Color.GetColor(133 + 122 * sky.day, 151 + 62 * sky.day, 188 - 23 * sky.day) : 0xffe6ac
        )
        .setAlpha(power * (0.62 + 0.34 * lift) * (dust ? 0.6 + 0.4 * sky.shade : 1));
    }
  };
}
