import { terrain } from '@/systems/exploration/terrain';
import { withCanvasTexture } from '@/utils/generatedTexture';
import type Phaser from 'phaser';
import type { Journey } from '@/systems/exploration/journey';
import type { Light } from './light';
import { PARTICLE, PARTICLE_ATLAS } from '@/systems/effects/particleTextureFactory';

// A low train silhouette belongs to the track. Bake it once per visit,
// keeping all the detail and light below the skyline.
function coaches(scene: Phaser.Scene) {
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
      ctx.beginPath();
      ctx.moveTo(x, 30);
      ctx.lineTo(x + 5, 7);
      ctx.lineTo(x + 83, 7);
      ctx.lineTo(x + 101, i === 5 ? 25 : 10);
      ctx.lineTo(x + 101, 30);
      ctx.fill();
      ctx.fillStyle = '#191626';
      ctx.fillRect(x + 11, 30, 74, 8);
      ctx.fillStyle = '#f9c881';
      for (let j = 0; j < 7; j++) ctx.fillRect(x + 9 + 11 * j, 13, 7, j === 4 ? 5 : 7);
    }
  });
  return scene.add.image(0, 0, key).setDepth(-0.5).setOrigin(1, 1);
}

export function crossings(scene: Phaser.Scene, journey: Journey) {
  const { rover, heart } = journey;
  const { event } = rover.world;
  const clock = event === 'clock';
  const train = clock || event === 'beacon';
  const cabin = event === 'shoal' || event === 'suns' || event === 'beacon';
  if (!train && !cabin) return;
  const cars = train ? coaches(scene) : undefined;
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
            ctx.beginPath();
            ctx.moveTo(6, 5);
            ctx.lineTo(64, 58);
            ctx.lineTo(122, 5);
            ctx.stroke();
            ctx.fillStyle = '#ffb767';
            ctx.fillRect(0, 1, 128, 1);
            ctx.fillRect(59, 8, 2, 68);
          })
        )
        .setOrigin(0.5, 0)
        .setDepth(-0.6)
    : undefined;
  const dome = event === 'suns';
  const ferry = event === 'shoal';
  const house = cabin
    ? scene.add
        .image(0, 0, dome ? 'surface-monuments' : 'surface-relics', dome ? 4 : ferry ? 0 : 1)
        .setDepth(-1)
        .setOrigin(0.5, 0.88)
    : undefined;
  const glow = scene.add.image(0, 0, PARTICLE_ATLAS, PARTICLE.glow).setDepth(-0.4).setTint(0xffbf65).setBlendMode(1);
  // Keep the far track above the moving deck or the highest dune.
  const railY = clock ? rover.surface(heart) + 70 : terrain(rover.world, heart) + 158;
  const pier = dome ? heart + 430 : journey.stepX(1);
  const sill = terrain(rover.world, pier);
  return (left: number, base: number, z: number, sky: Light, power: number, awake: boolean) => {
    const { width: w } = scene.scale;
    const { response } = rover.wonder;
    const t = sky.time;
    const opening = ferry ? 1 - response * 0.28 : response;
    const strength = power * Math.max(awake ? 0.68 : 0, 0.16 + 0.84 * opening);
    const y = base - (railY + (clock ? 55 * opening : 0)) * z;
    if (house) {
      const px = (pier - left) * z;
      const foot = train ? y + 14 * z : base - (sill - (dome ? 30 : 12)) * z;
      const size = (dome ? 180 : train ? 146 : 174) * z;
      house
        .setPosition(px, foot)
        .setDisplaySize(size, size)
        .setTint(dome ? 0xaaa1dd : 0xdfb394)
        .setAlpha(strength * 0.79);
      glow
        .setPosition(px, foot - size * (ferry ? 0.65 : 0.29))
        .setDisplaySize(size * (ferry && awake ? 1.24 : 0.7), size * 0.39)
        .setAlpha(strength * 0.86);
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
      if (!house)
        glow
          .setPosition(head - 4 * z, y - 1 * z)
          .setDisplaySize(78 * z, 20 * z)
          .setAlpha(strength);
    }
  };
}
