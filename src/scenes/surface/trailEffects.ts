import type Phaser from 'phaser';
import type { Journey } from '@/systems/exploration/journey';
import type { Light } from './light';
import { PARTICLE, PARTICLE_ATLAS } from '@/systems/effects/particleTextureFactory';
import { filmImage } from '@/systems/flight/filmSprites';

// Local effects share the field clock and atlas. The landscape pass handles
// the far response. Only the active trail owns these sprites.
export function trailEffects(scene: Phaser.Scene, journey: Journey) {
  const { rover, heart, plan } = journey;
  const { event, colour } = rover.world;
  const ice = event === 'leviathan';
  const ash = event === 'embers';
  const dust = event === 'beacon';
  const spray = event === 'shoal' || event === 'garden' || event === 'suns';
  const buried = dust || event === 'dawn';
  const vessel = buried
    ? scene.add
        .image(0, 0, dust ? 'surface-scenery' : 'transit', dust ? 5 : '0')
        .setDepth(-0.6)
        .setAngle(dust ? 9 : 31)
    : ice || event === 'migration'
      ? filmImage(scene, 3, -0.6)
      : undefined;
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
  const beams =
    event === 'sails' || event === 'choir' || event === 'windows' || event === 'dawn'
      ? plan.steps.map(() => scene.add.image(0, 0, PARTICLE_ATLAS, PARTICLE.flare).setBlendMode(1).setDepth(3.1))
      : [];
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
  return (left: number, base: number, z: number, sky: Light, power: number, awake: boolean) => {
    cracks
      ?.setVisible(power > 0)
      .setPosition((heart - left) * z, base)
      .setScale(z)
      .setAlpha(power * (0.55 + 0.28 * Math.sin(sky.time * 2)));
    for (let i = 0; i < beams.length; i++) {
      const beam = beams[i];
      const at = journey.stepX(i);
      const lit = awake || i < journey.stepsDone;
      beam.setVisible(power > 0);
      if (!beam.visible) continue;
      const span = (lit ? 225 : 114) * z;
      beam
        .setPosition((at - left) * z, base - rover.surface(at) * z - span * 0.4)
        .setDisplaySize(36 * z, span)
        .setTint(lit ? 0xffcd86 : colour)
        .setAlpha(power * (lit ? 0.87 : 0.33));
    }
    vessel?.setVisible(power > 0);
    const t = sky.time;
    const stage = journey.stepsDone;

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
        .setAlpha(power * Math.sin(Math.PI * f) * (spray || dust ? 0.14 : ash ? 0.8 : 0.59));
    }
    if (!power) return;
    const mid = (heart - left) * z;
    if (vessel) {
      if (buried) {
        const lift = awake ? 1 : stage ? 0.68 : 0;
        vessel
          .setPosition(mid, base - (rover.surface(heart) + lift * 124 - 28) * z)
          .setDisplaySize((dust ? 488 : 320) * z, (dust ? 405 : 265) * z)
          .setTint(dust ? 0xffd5a5 : 0xffe6ac)
          .setAlpha(power * (0.47 + 0.4 * lift));
      } else {
        const glide = Math.sin(t * 0.56);
        vessel
          .setPosition(mid + glide * 410 * z, base - (ice ? 55 : 262) * z + 26 * z * Math.sin(t * 1.1))
          .setAngle(glide * 16 - 83)
          .setDisplaySize(355 * z, 116 * z)
          .setAlpha(power * (awake ? 0.78 : 0.4))
          .setTint(colour);
      }
    }
  };
}
