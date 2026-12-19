import { offsetTo } from '@/systems/exploration/survey';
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
  const [start, end] = journey.plan.span;
  const width = end - start;
  // Fit the painted strip to the actual profile. Spend the pixels on
  // the rail and its supports, not empty sky above the tallest span.
  const profile: { y: number; floor: number }[] = [];
  let top = -Infinity,
    bottom = Infinity;
  for (let dx = 0; dx <= width; dx += 5) {
    const floor = terrain(world, start + dx);
    const y = floor + deckHeight(world, start + dx);
    profile.push({ y, floor });
    top = Math.max(top, y);
    bottom = Math.min(bottom, floor);
  }
  top += 12;
  const height = Math.ceil(top - bottom + 18);
  const gold = world.event !== 'windows';
  const key = withCanvasTexture(
    scene,
    'surface-viaduct',
    Math.min(2048, Math.ceil(width * 0.6)),
    height,
    (ctx, pixels) => {
      ctx.scale(pixels / width, 1);
      const steel = ctx.createLinearGradient(0, 0, 0, height);
      steel.addColorStop(0, gold ? '#846043' : '#59607d');
      steel.addColorStop(0.7, gold ? '#392c2b' : '#242640');
      steel.addColorStop(1, '#11131e');
      const shadow = ctx.createRadialGradient(0, 0, 0, 0, 0, 22);
      shadow.addColorStop(0, 'rgba(4,8,18,.85)');
      shadow.addColorStop(1, 'rgba(4,8,18,0)');
      const road = new Path2D();
      for (let i = 0; i < profile.length; i++) {
        const x = i * 5,
          y = top - profile[i].y + 5,
          foot = top - profile[i].floor;
        if (i === 0) road.moveTo(x, y);
        else road.lineTo(x, y);
        if (i % 24 || foot - y < 12) continue;
        // Anchor both braces to the curved deck, including the ramps.
        const reach = Math.min(10, Math.floor((foot - y) / 4), i, profile.length - 1 - i);
        ctx.beginPath();
        ctx.moveTo(x - reach * 5, top - profile[i - reach].y + 5);
        ctx.lineTo(x, Math.min(foot, y + 49));
        ctx.lineTo(x + reach * 5, top - profile[i + reach].y + 5);
        ctx.lineWidth = 6;
        ctx.strokeStyle = steel;
        ctx.stroke();
        ctx.fillStyle = steel;
        ctx.fillRect(x - 6, y, 12, foot - y + 3);
        ctx.fillStyle = gold ? '#9e7148' : '#687795';
        ctx.fillRect(x - 5, y, 2, foot - y);
        ctx.fillStyle = '#11131e';
        ctx.fillRect(x - 11, foot - 4, 22, 7);
        ctx.save();
        ctx.translate(x, foot + 2);
        ctx.scale(1, 0.32);
        ctx.fillStyle = shadow;
        ctx.fillRect(-22, -22, 44, 44);
        ctx.restore();
      }
      ctx.lineJoin = 'round';
      for (const [size, colour] of [
        [15, '#111422'],
        [10, gold ? '#a47950' : '#707994'],
        [5, '#212337'],
        [1.5, gold ? '#ffcd76' : '#aad4ff'],
      ] as const) {
        ctx.lineWidth = size;
        ctx.strokeStyle = colour;
        ctx.stroke(road);
      }
      // Feather the rail into solid ground at both ends of the approach.
      const join = ctx.createLinearGradient(0, 0, width, 0);
      join.addColorStop(0, 'transparent');
      join.addColorStop(120 / width, 'black');
      join.addColorStop(1 - 120 / width, 'black');
      join.addColorStop(1, 'transparent');
      ctx.globalCompositeOperation = 'destination-in';
      ctx.fillStyle = join;
      ctx.fillRect(0, 0, width, height);
    }
  );
  const deck = scene.add.image(0, 0, key).setDepth(2.4).setOrigin(0);
  // Static road samples and the platform envelope are cached once. Only
  // the piston stroke changes every frame.
  const lifts = world.event !== 'windows' ? scene.add.graphics().setDepth(2.5) : undefined;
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
  let stroke = NaN,
    piston = NaN;
  return (left: number, base: number, z: number, day: number) => {
    // Use the nearest copy of the bridge when the camera straddles the date line.
    left = start - offsetTo(left, start);
    const visible = end >= left && start <= left + scene.scale.width / z;
    lifts
      ?.setVisible(visible)
      .setPosition(-left * z, base)
      .setScale(z);
    // Translate the retained strokes while driving. Rebuild only when
    // a piston changes by at least a fraction of a world pixel.
    const motion = journey.rover.wonder;
    const next = Math.round((world.event === 'clock' ? motion.balance : motion.response) * 512);
    const load = Math.round(motion.compression * 512);
    if (lifts && visible && (stroke !== next || piston !== load)) {
      piston = load;
      stroke = next;
      lifts.clear();
      for (const rail of rails) {
        const height = journey.rover.platform(rail.x);
        // Polished piston rods catch the light as the opposite end rises.
        lifts.lineStyle(5, 0xa57945, Math.min(1, 0.25 + height / 120 + motion.compression * 0.28));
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
    deck.setVisible(visible);
    if (deck.visible)
      deck
        .setPosition((start - left) * z, base - top * z)
        .setDisplaySize(width * z, height * z)
        .setAlpha(0.68 + 0.32 * day);
  };
}
