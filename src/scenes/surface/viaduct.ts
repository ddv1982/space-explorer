import type Phaser from 'phaser';
import type { Journey } from '@/systems/exploration/journey';
import { platformWeight, counterweights, deckHeight, terrain } from '@/systems/exploration/terrain';
import { withCanvasTexture } from '@/utils/generatedTexture';

const trim = [
  [13, 0x132334],
  [8, 0xb78050],
  [4, 0x443423],
  [1.5, 0xffdb87],
] as const;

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
  // Static road samples and the platform envelope are cached once. Only
  // the piston stroke changes every frame.
  const lifts = journey.rover.movingDeck ? scene.add.graphics().setDepth(2.5) : undefined;
  const rails = lifts
    ? counterweights.map((offset) => {
        const x = journey.heart + offset;
        const points = Array.from({ length: 35 }, (_, i) => {
          const at = x - 255 + 15 * i;
          return { x: at, y: terrain(world, at) + deckHeight(world, at), weight: platformWeight(at - x) };
        });
        return { x, points };
      })
    : [];
  return (left: number, base: number, z: number, day: number) => {
    if (lifts && (deck.visible || journey.onTrail)) lifts.clear();
    if (lifts && journey.onTrail) {
      lifts.setPosition(-left * z, base).setScale(z);
      for (const rail of rails) {
        if (rail.x < left - 255 || rail.x > left + scene.scale.width / z + 255) continue;
        const height = journey.rover.platform(rail.x);
        lifts.lineStyle(5, 0x263646, 1);
        for (let i = 2; i < rail.points.length - 2; i += 3) {
          const pt = rail.points[i];
          const top = -pt.y - height * pt.weight;
          lifts.lineBetween(pt.x - 8, -pt.y, pt.x, top).lineBetween(pt.x + 8, -pt.y, pt.x, top);
        }
        for (const [size, tint] of trim) {
          lifts.lineStyle(size, tint, 1).beginPath();
          for (let j = 0; j < rail.points.length; j++) {
            const pt = rail.points[j],
              y = -pt.y - height * pt.weight + 4;
            if (!j) lifts.moveTo(pt.x, y);
            else lifts.lineTo(pt.x, y);
          }
          lifts.strokePath();
        }
      }
    }
    deck.setVisible(journey.onTrail);
    if (deck.visible)
      deck
        .setPosition((start - left) * z, base - 240 * z)
        .setDisplaySize(width * z, 400 * z)
        .setAlpha(0.68 + 0.32 * day);
  };
}
