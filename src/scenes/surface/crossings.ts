import { signalLight } from '@/systems/flight/signal';
import { ease } from '@/systems/flight/passage';
import { terrain } from '@/systems/exploration/terrain';
import { withCanvasTexture } from '@/utils/generatedTexture';
import type Phaser from 'phaser';
import type { Journey } from '@/systems/exploration/journey';
import type { Light } from './light';
import { PARTICLE, PARTICLE_ATLAS } from '@/systems/effects/particleTextureFactory';

// A low train silhouette belongs to the track. Bake it once per visit,
// keeping all the detail and light below the skyline.
function coaches(scene: Phaser.Scene, occupied: boolean) {
  const key = withCanvasTexture(scene, 'surface-coaches', 640, 38, (ctx) => {
    const side = ctx.createLinearGradient(0, 0, 0, 38);
    side.addColorStop(0, '#b48458');
    side.addColorStop(0.21, '#453548');
    side.addColorStop(1, '#151326');
    ctx.fillStyle = '#221627';
    ctx.fillRect(4, 27, 618, 5);
    for (let i = 0; i < 6; i++) {
      const x = 106 * i;
      ctx.fillStyle = side;
      ctx.fill(new Path2D(`M${x} 30l5-23h78l18 ${i === 5 ? 18 : 3}V30Z`));
      ctx.fillStyle = '#191626';
      ctx.fillRect(x + 11, 30, 74, 8);
      ctx.fillStyle = '#f9c881';
      for (let j = 0; j < 7; j++) ctx.fillRect(x + 9 + 11 * j, 13, 7, j === 4 ? 5 : 7);
      if (occupied) {
        ctx.fillStyle = '#271926';
        for (let j = 0; j < 7; j++) {
          if ((i + j) % 3 === 0) continue;
          const seat = x + 11 + 11 * j;
          ctx.fillRect(seat, 14 + ((i + j) % 2), 3, 4);
          ctx.fillRect(seat - 1, 18, 5, 3);
        }
      }
    }
  });
  return scene.add.image(0, 0, key).setDepth(-0.5).setOrigin(1, 1);
}

export function crossings(scene: Phaser.Scene, journey: Journey, returning: boolean) {
  const {
    rover,
    heart,
    ferry,
    cycleMs: cycle,
    plan: { signal },
  } = journey;
  const { event } = rover.world;
  const clock = event === 'clock';
  const station = event === 'beacon';
  const crystal = event === 'shoal';
  const dome = event === 'suns';
  const train = clock || station;
  if (!train && !dome && !crystal) return;
  const cars = train ? coaches(scene, clock && returning) : undefined;
  const rail = train
    ? scene.add
        .tileSprite(
          0,
          0,
          1,
          1,
          withCanvasTexture(scene, 'surface-rail', 128, 256, (ctx) => {
            const shade = ctx.createLinearGradient(0, 0, 0, 256);
            shade.addColorStop(0, '#372333');
            shade.addColorStop(1, '#130f28');
            ctx.fillStyle = shade;
            ctx.fillRect(0, 0, 128, 7);
            ctx.fillRect(59, 0, 10, 256);
            ctx.strokeStyle = shade;
            ctx.lineWidth = 4;
            ctx.stroke(new Path2D('M6 5L64 58 122 5'));
            ctx.fillStyle = '#ffb767';
            ctx.fillRect(0, 1, 128, 1);
            ctx.fillRect(59, 8, 2, 68);
          })
        )
        .setOrigin(0.5, 0)
        .setDepth(-0.6)
    : undefined;
  const building = () =>
    crystal
      ? scene.add.image(0, 0, 'surface-crystal').setDepth(2.1).setOrigin(0.5, 0.88).setTint(0xffce68)
      : scene.add
          .image(0, 0, dome ? 'surface-monuments' : 'surface-relics', dome ? 4 : 1)
          .setDepth(-1)
          .setTint(dome ? 0xaaa1dd : 0xdfb394)
          .setOrigin(0.5, 0.88);
  function lamp() {
    const glow = scene.add
      .image(0, 0, PARTICLE_ATLAS, PARTICLE.glow)
      .setDepth(crystal ? 2.2 : -0.4)
      .setTint(station ? signal!.hue : 0xffbf65)
      .setBlendMode(1);
    return (x: number, y: number, width: number, height: number, alpha: number) =>
      glow.setPosition(x, y).setDisplaySize(width, height).setAlpha(alpha);
  }
  const house = !clock && building();
  const far = station && ferry === 'safe' && building();
  const glow = lamp(),
    door = station && lamp(),
    answer = far && lamp();
  // Keep the far track above the moving deck or the highest dune.
  const railY = clock ? rover.surface(heart) + 109 : terrain(rover.world, heart) + 158;
  // The driver stops beside the crystal. Leave room for the roof at the cue.
  const pier = dome ? heart + 430 : crystal ? heart - 108 : heart;
  const sill = terrain(rover.world, pier);
  return (left: number, base: number, z: number, sky: Light, power: number, awake: boolean) => {
    const { width: w } = scene.scale;
    const { response } = rover.wonder;
    const t = sky.time;
    const { atLamp, lampMs } = journey;
    const opening = crystal ? 1 - response * 0.28 : response;
    const strength = power * Math.max(awake ? 0.68 : 0, 0.16 + 0.84 * opening);
    const y = base - (railY + (clock ? 55 * opening : 0)) * z;
    if (house) {
      const px = (pier - left) * z;
      const foot = train ? y + 14 * z : base - (sill - (dome ? 30 : crystal ? 1 : 12)) * z;
      const size = (dome ? 180 : train ? 146 : 102) * z;
      const age = t ? lampMs : 0;
      const held = station && ferry === 'missing' && atLamp ? (t ? ease((age - cycle * 0.5) / 650) : 1) : 0;
      const pulse = signal && atLamp && (!crystal || age < cycle) ? signalLight(signal, age) : 0;
      const lit = strength * (dome ? 0.86 : 0.18 + 0.82 * Math.max(pulse, held));
      house
        .setPosition(px, foot)
        .setDisplaySize(size, size)
        .setAlpha(crystal ? power : strength * 0.87);
      // Keep the glint inside the quartz tip, above a parked Nomad.
      glow(
        px - (train ? 42 * z : 0),
        foot - size * (crystal ? 0.58 : dome ? 0.29 : 0.23),
        size * (train ? 0.47 : crystal ? 0.53 : 0.74),
        size * (crystal ? 0.6 : 0.35),
        lit
      );
      if (door) door(px + 21 * z, foot - 42 * z, 36 * z, 22 * z, lit * (1 - held));
      if (far && answer) {
        far
          .setPosition(px + 143 * z, y + 9 * z)
          .setScale(z * 0.27)
          .setAlpha(strength * 0.67);
        answer(
          px + 118 * z,
          y - 11 * z,
          45 * z,
          32 * z,
          atLamp ? strength * signalLight(signal!, age ? age + cycle * 0.5 : 0) : 0
        );
      }
    }
    if (rail && cars) {
      const head = t ? ((t * 0.075) % 1) * (w + 380 * z) - 30 * z : w * 0.7;
      cars
        .setPosition(head, y + 6 * z)
        .setScale(z * 0.37)
        .setAlpha(clock ? power * 0.77 : strength * 0.69);
      rail
        .setPosition(w * 0.5, y + 6 * z)
        .setSize(w / z + 1, 256)
        .setScale(z)
        .setAlpha(clock ? power * 0.46 : strength * 0.62);
      rail.tilePositionX = left;
      if (!house) glow(head - 4 * z, y - z, 78 * z, 20 * z, strength);
    }
  };
}
