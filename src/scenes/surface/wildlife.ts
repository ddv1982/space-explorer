import type Phaser from 'phaser';
import type { Surface } from '@/config/surfaces';
import { withCanvasTexture } from '@/utils/generatedTexture';
import { refuge } from '@/systems/exploration/journey';
import { offsetTo } from '@/systems/exploration/survey';
import type { Rover } from '@/systems/exploration/rover';
import type { Light } from './light';

// A single illuminated profile serves both the field guide and the flock.
// Wingtip, trailing edge and tail length distinguish the local species.
const wings: Record<Surface['event'], [number, number, number]> = {
  shoal: [64, 9, 97],
  leviathan: [132, 45, 46],
  embers: [38, 4, 126],
  clock: [106, 7, 88],
  nursery: [72, 24, 52],
  beacon: [156, 20, 124],
  choir: [172, 6, 127],
  windows: [124, 2, 114],
  sails: [28, 28, 58],
  gravity: [95, 5, 45],
  garden: [120, 36, 55],
  suns: [147, 29, 25],
  migration: [105, 40, 61],
  dawn: [40, 13, 72],
};
export function paintSpecies(ctx: CanvasRenderingContext2D, world: Surface) {
  const [x, y, tail] = wings[world.event];
  const tint = '#' + world.colour.toString(16).padStart(6, '0');
  const ocean = world.event === 'migration' || world.event === 'garden' || world.event === 'leviathan';
  ctx.lineJoin = 'round';
  function plate(d: string, top: number, bottom: number) {
    const gradient = ctx.createLinearGradient(0, top, 0, bottom);
    gradient.addColorStop(0, '#fffada');
    gradient.addColorStop(0.24, tint);
    gradient.addColorStop(0.58, '#275278');
    gradient.addColorStop(1, '#08132f');
    const path = new Path2D(d);
    ctx.fillStyle = gradient;
    ctx.fill(path);
    ctx.strokeStyle = tint;
    ctx.lineWidth = 1.6;
    ctx.stroke(path);
  }
  const belly = ocean ? 118 : 87;
  plate(`M215 66 Q244 16 269 ${y + 15} Q236 58 239 70Z`, y, 70);
  plate(
    `M296 72 Q271 51 228 57 Q161 70 87 69 Q53 64 12 41 Q30 61 47 71 L9 92 Q52 80 101 78 Q${tail} 72 201 ${belly} Q262 ${belly} 296 72Z`,
    54,
    belly
  );
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(0, 72);
    ctx.scale(1, side);
    ctx.translate(0, -72);
    plate(
      `M230 68 Q190 19 ${x} ${y} Q${x + 24} 36 ${tail} 38 L${tail + 22} 43 L${tail - 21} 53 Q143 56 160 71 Q197 83 230 68Z`,
      y,
      76
    );
    ctx.lineWidth = 1;
    for (let i = 0; i < 6; i++) {
      ctx.strokeStyle = i === 0 ? '#fff' : tint + 'a0';
      ctx.beginPath();
      ctx.moveTo(217 - i * 7, 67);
      ctx.quadraticCurveTo(174 - i * 4, 32 + i * 5, x + 20 + i * 3, y + 8 + i * 7);
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.fillStyle = '#feffce';
  ctx.shadowColor = tint;
  ctx.shadowBlur = 6;
  for (let i = 0; i < 8; i++) {
    ctx.beginPath();
    ctx.arc(271 - i * 9, 70 + Math.sin(i * 0.72) * 4, i ? 1.5 : 3, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function wildlifeView(scene: Phaser.Scene, rover: Rover) {
  const texture = withCanvasTexture(scene, 'surface-species', 320, 144, (ctx) => paintSpecies(ctx, rover.world));
  const creatures = Array.from({ length: 6 }, (_, i) => scene.add.image(0, 0, texture).setDepth(i ? 0.2 : 4.5));
  let startled = 0,
    previous = 0;
  return (left: number, base: number, z: number, light: Light, branch: number, studied: boolean) => {
    const { time, storm, day } = light;
    const { x, speed, world } = rover;
    const migration = world.event === 'migration',
      ice = world.event === 'leviathan';
    const escort = branch > 0 && (ice || migration || world.event === 'nursery');
    const distance = offsetTo(x, refuge);
    const dt = time - previous;
    previous = time;
    const alarm = Math.abs(speed) > rover.cruiseSpeed && Math.abs(distance) < 270;
    startled += ((alarm ? 1 : 0) - startled) * Math.min(1, dt * 2);
    const near = 1 - Math.min(1, Math.abs(distance) / 640);
    const centre = (x - left) * z;
    const span = Math.min(scene.scale.height, scene.scale.width);
    for (let i = 0; i < creatures.length; i++) {
      const actor = creatures[i],
        lead = i === 0;
      const active = escort || near > 0;
      actor.setVisible(active && (i < 3 || light.detail) && (!light.inside || escort));
      if (!actor.visible) continue;
      const p = time * (lead ? 0.68 : 1.04) + i * 2.83;
      const fly = escort ? 0 : distance * (studied ? 0.33 : 0.79);
      const sx = centre + (fly + Math.sin(p) * 95 + (i % 2 ? 1 : -1) * i * 42) * z;
      const sy =
        escort && ice
          ? base + span * 0.12
          : base - z * (120 + (1 - day) * 32 + i * 21 + Math.cos(p * 1.6) * 26 + startled * (90 + i * 15) - storm * 45);
      const size = escort && (ice || migration) && lead ? span * 0.76 : z * (lead ? 112 : 64 - i * 5);
      actor
        .setPosition(sx, sy)
        .setAngle(8 * Math.cos(p * 1.3) - startled * 14)
        .setFlipX(escort ? rover.direction < 0 : Math.cos(p) < 0)
        .setDisplaySize(size, size * (0.4 + 0.06 * Math.sin(p * 4)))
        .setAlpha((escort ? branch : Math.min(1, near * 3)) * (ice && escort ? 0.48 : lead ? 1 : 0.72));
    }
  };
}
