import type Phaser from 'phaser';
import type { Journey } from '@/systems/exploration/journey';
import { deckHeight, terrain } from '@/systems/exploration/terrain';
import { withCanvasTexture } from '@/utils/generatedTexture';

// One strip, created only for a raised route. The wheels and road share
// world coordinates, so both rendering tiers agree at the bridge ends.
export function viaduct(scene: Phaser.Scene, journey: Journey) {
  const { world } = journey.rover;
  const [start, end] = journey.plan.forks;
  const width = end - start;
  const key = withCanvasTexture(scene, 'surface-viaduct', Math.ceil(width / 3), 200, (ctx) => {
    ctx.scale(1 / 3, 0.5);
    const steel = ctx.createLinearGradient(0, 80, 0, 320);
    steel.addColorStop(0, '#738e95');
    steel.addColorStop(0.52, '#30445a');
    steel.addColorStop(1, '#0a1c2a');
    const road = new Path2D();
    for (let x = 0; x <= width; x += 5) {
      const lift = deckHeight(world, start + x);
      const y = 240 - terrain(world, start + x) - lift;
      if (x === 0) road.moveTo(x, y + 5);
      else road.lineTo(x, y + 5);
      if (x % 120 === 0 && lift > 14) {
        ctx.fillStyle = steel;
        ctx.fillRect(x - 6, y + 5, 12, lift);
        ctx.fillStyle = '#151f29';
        ctx.fillRect(x - 12, y + lift - 3, 24, 7);
        ctx.beginPath();
        ctx.moveTo(x - 52, y + 4);
        ctx.lineTo(x, y + Math.min(lift, 52));
        ctx.lineTo(x + 52, y + 4);
        ctx.lineWidth = 7;
        ctx.strokeStyle = '#304458';
        ctx.stroke();
      }
    }
    ctx.lineJoin = 'round';
    for (const [size, colour] of [
      [15, '#142335'],
      [10, '#7e919c'],
      [5, '#182940'],
      [2, '#9bfcff'],
    ] as const) {
      ctx.lineWidth = size;
      ctx.strokeStyle = colour;
      ctx.stroke(road);
    }
  });
  const deck = scene.add.image(0, 0, key).setDepth(2.4).setOrigin(0);
  return (left: number, base: number, z: number, day: number) => {
    deck.setVisible(journey.onTrail);
    if (deck.visible)
      deck
        .setPosition((start - left) * z, base - 240 * z)
        .setDisplaySize(width * z, 400 * z)
        .setAlpha(0.68 + 0.32 * day);
  };
}
