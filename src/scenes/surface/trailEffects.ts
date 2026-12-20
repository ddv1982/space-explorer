import { ease } from '@/systems/flight/passage';
import { crystalRise } from '@/systems/exploration/geography/choir';
import { sailSpread } from '@/systems/exploration/terrain';
import { ventPositions } from '@/config/vents';
import { crossings } from './crossings';
import { groundedArt } from './landmarks';
import type { Headlight } from './vehicle';
import Phaser from 'phaser';
import type { Journey } from '@/systems/exploration/journey';
import type { Light } from './light';
import { PARTICLE, PARTICLE_ATLAS } from '@/systems/effects/particleTextureFactory';

// Local effects share the field clock and atlas. The landscape pass handles
// the far response. Only the active trail owns these sprites.
export function trailEffects(scene: Phaser.Scene, journey: Journey, returning: boolean) {
  const { rover, plan } = journey;
  const { event, colour } = rover.world;
  const ash = event === 'embers';
  const dust = event === 'beacon';
  const spray = event === 'shoal' || event === 'garden' || event === 'suns';
  const scenery = crossings(scene, journey, returning);
  function instrument(i: number, frame: 'crystal' | number, size: number, wing = 0) {
    const draw = groundedArt(scene, rover.world, frame, size);
    let x = NaN,
      y = 0,
      slope = 0;
    return (left: number, base: number, z: number, sky: Light, lamp: Headlight, power: number) => {
      // Only a new approach from the opposite direction can move the sail.
      const at = wing ? journey.heart + wing : journey.stepX(i);
      if (x !== at || rover.movingDeck) {
        x = at;
        y = rover.surface(x);
        slope = (rover.surface(x + 32) - rover.surface(x - 32)) / 64;
      }
      // The sail opens as the reflection reaches it. The bridge itself
      // still follows pressure. Only accepted notes can charge a crystal.
      const sail = event === 'sails';
      const open = wing
        ? sailSpread(rover.x - at)
        : sky.time
          ? ease((journey.reply - 0.75) / 0.65)
          : Number(!!journey.reply);
      const charge = sail ? open : i < journey.stepsDone ? 1 : i === journey.stepsDone ? 0.32 : 0;
      const rise = sail ? 0 : crystalRise(journey, i);
      draw(
        (x - left) * z,
        base - (y + rise) * z,
        z,
        sky,
        lamp,
        charge,
        power,
        slope,
        sail ? (wing ? 0.12 + 0.88 * open : 0.35 + 0.65 * open) : 1,
        sail ? -0.24 - 0.21 * rover.wonder.balance * rover.wonder.response : rise
      );
    };
  }
  const instruments =
    event === 'choir'
      ? plan.steps.map((_, i) => instrument(i, 'crystal', 104 + i * 14))
      : event === 'sails'
        ? [instrument(0, 9, 271, -600), instrument(plan.steps.length - 1, 9, 178), instrument(0, 9, 271, 600)]
        : [];
  const cue = scene.add.image(0, 0, PARTICLE_ATLAS, PARTICLE.glow).setBlendMode(1).setDepth(4);
  const frame = ash ? PARTICLE.fire : dust || spray ? PARTICLE.smoke : PARTICLE.spark;
  const tint = ash ? 0xff822c : spray ? 0xc1faff : dust ? 0xffc690 : colour;
  const motes = Array.from({ length: 24 }, (_, i) => ({
    vent: ventPositions[i % ventPositions.length],
    side: Math.sin(i * 37),
    sprite: scene.add
      .image(0, 0, PARTICLE_ATLAS, frame)
      .setTint(tint)
      .setDepth(4)
      .setBlendMode(dust ? 0 : 1),
  }));
  return (left: number, base: number, z: number, sky: Light, power: number, awake: boolean, lamp: Headlight) => {
    const t = sky.time;
    const { width: w } = scene.scale;
    scenery?.(left, base, z, sky, power, awake);
    const goal = journey.goal;
    const gx = (goal - left) * z;
    for (const draw of instruments) draw(left, base, z, sky, lamp, power);
    cue.setVisible(power > 0 && !journey.riding && !journey.completed && gx > -60 * z && gx < w + 60 * z);
    if (cue.visible) {
      const glass = ash && !journey.stepsDone;
      const y = base - (rover.surface(goal) + 6) * z;
      cue
        .setPosition(gx, plan.path === 'inversion' ? scene.scale.height * power - y : y)
        .setTint(glass ? 0x7deaff : 0xffdc92)
        .setDisplaySize((glass ? 190 : 106) * z, 27 * z)
        .setAlpha(power * (0.69 + 0.14 * Math.cos(t * 2)));
    }
    const focus = journey.completed ? journey.stepX(plan.steps.length - 1) : journey.goal;
    const cx = (focus - left) * z;
    const visible = power && (ash || (cx > -340 * z && cx < w + 340 * z));
    const n = visible ? (sky.detail ? motes.length : 9) : 0;
    const ground = visible ? base - rover.surface(focus) * z : 0;
    const opacity = power * (event === 'suns' ? 1 - sky.rig[3] : 1);

    for (let i = 0; i < motes.length; i++) {
      const { sprite: mote, side, vent } = motes[i];
      const origin = ash ? (vent - left) * z : cx;
      mote.setVisible(i < n && origin > -340 * z && origin < w + 340 * z);
      if (!mote.visible) continue;
      const f = (t * (ash ? 0.61 : spray ? 0.44 : 0.26) + i * 0.618) % 1;
      const spread = spray || dust ? 160 : ash ? 51 : 85;
      const x = origin + z * (side * spread * (0.5 + f) + f * sky.storm * 60);
      let y = (ash ? base - rover.surface(vent) * z : ground) - z * (10 + f * (ash ? 235 : dust ? 80 : 120));
      if (event === 'gravity') y = scene.scale.height * power - y;
      if (event === 'garden') y = ground - f * 310 * z;
      if (event === 'suns') y = base - (rover.surface(left + x / z) + Math.sin(f * Math.PI) * 18) * z;
      const size =
        z * (event === 'suns' ? 22 + 25 * f : spray || dust ? 45 + 83 * f : ash ? 18 - 14 * f : 6 + 4 * side);
      mote
        .setPosition(x, y)
        .setDisplaySize(size, size * (spray ? 1.55 : 1))
        .setAlpha(opacity * Math.sin(Math.PI * f) * (spray || dust ? 0.095 : ash ? 0.8 : 0.59));
    }
  };
}
