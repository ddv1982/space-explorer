import { nightTint } from './light';
import { offsetTo } from '@/systems/exploration/survey';
import type Phaser from 'phaser';
import type { Journey } from '@/systems/exploration/journey';
import {
  petalTilt,
  platformWeight,
  counterweights,
  deckHeight,
  terrain,
  sailSpread,
} from '@/systems/exploration/terrain';
import { plateCentres, plateLift, plateLock } from '@/systems/exploration/geography/clock';
import { withCanvasTexture } from '@/utils/generatedTexture';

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
  const hive = world.event === 'sails';
  const pixels = Math.min(2048, Math.ceil(width * 0.6));
  const ramps = world.event === 'clock' ? plateCentres : [];
  // Keep the steel bearer continuous. A plate spans 17 samples either
  // side of its centre. Paint one extra pixel at each end for filtering
  // and leave a four-pixel gutter between cells below the bridge.
  const plates = ramps.map((x, i) => {
    const centre = (x - start) / 5;
    const run = profile.slice(centre - 17, centre + 18).map((p) => p.y);
    const roof = Math.max(...run) + 10;
    return { x, frame: i + 1, cell: 99 + 176 * i, roof, height: Math.ceil(roof - Math.min(...run) + 26), centre };
  });
  const key = withCanvasTexture(
    scene,
    'surface-viaduct',
    pixels,
    height + (gold ? Math.max(plates.length ? 112 : 36, ...plates.map((p) => p.height)) + 4 : 0),
    (ctx) => {
      ctx.save();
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
        const bay = plates.find((p) => Math.abs(p.centre - i) <= 17);
        if ((bay ? i !== bay.centre : i % 24) || foot - y < 12) continue;
        // Anchor both braces to the curved deck, including the ramps.
        const reach = Math.min(10, Math.floor((foot - y) / 4), i, profile.length - 1 - i);
        ctx.beginPath();
        ctx.moveTo(x - reach * 5, top - profile[i - reach].y + 5);
        const right = top - profile[i + reach].y + 5;
        if (hive) {
          ctx.quadraticCurveTo(x, y, x, foot);
          ctx.quadraticCurveTo(x, y, x + reach * 5, right);
        } else {
          ctx.lineTo(x, Math.min(foot, y + 49));
          ctx.lineTo(x + reach * 5, right);
        }
        ctx.lineWidth = 6;
        ctx.strokeStyle = steel;
        ctx.stroke();
        if (hive) {
          ctx.strokeStyle = '#e3ac60';
          ctx.lineWidth = 2;
          ctx.stroke();
        } else {
          ctx.fillStyle = steel;
          ctx.fillRect(x - 6, y, 12, foot - y + 3);
          ctx.fillStyle = gold ? '#9e7148' : '#687795';
          ctx.fillRect(x - 5, y, 2, foot - y);
        }
        ctx.save();
        ctx.translate(x, foot);
        if (reach) ctx.rotate(Math.atan2(profile[i - 1].floor - profile[i + 1].floor, 10));
        // The soil closes over the foot, and a soft shadow lies around it.
        ctx.translate(0, 3);
        ctx.scale(1, 0.32);
        ctx.fillStyle = shadow;
        ctx.globalCompositeOperation = 'destination-out';
        ctx.fillRect(-22, -22, 44, 44);
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 0.55;
        ctx.fillRect(-22, -22, 44, 44);
        ctx.restore();
      }
      function rail(path: Path2D, plate = false) {
        ctx.lineJoin = 'round';
        for (const [size, colour, offset] of [
          [plate ? 23 : 15, '#111422'],
          [plate ? 18 : 10, gold ? '#a47950' : '#707994'],
          [plate ? 13 : 5, hive ? '#ffd777' : plate ? '#593939' : '#212337'],
          [plate ? 3 : 1.5, hive ? '#fffde8' : gold ? '#ffcd76' : '#aad4ff', plate ? -5 : 0],
        ] as const) {
          if (offset) ctx.translate(0, offset);
          ctx.lineWidth = size;
          ctx.strokeStyle = colour;
          ctx.stroke(path);
        }
      }
      rail(road);
      // Feather the rail into solid ground at both ends of the approach.
      const join = ctx.createLinearGradient(0, 0, width, 0);
      join.addColorStop(0, 'transparent');
      join.addColorStop(120 / width, 'black');
      join.addColorStop(1 - 120 / width, 'black');
      join.addColorStop(1, 'transparent');
      ctx.globalCompositeOperation = 'destination-in';
      ctx.fillStyle = join;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
      if (!gold) return;
      ctx.translate(0, height + 2);
      rail(new Path2D('M0 10h68'));
      const brass = ctx.createLinearGradient(0, 20, 0, 36);
      brass.addColorStop(0, '#161520');
      brass.addColorStop(0.23, '#ffcf80');
      brass.addColorStop(0.4, '#a26538');
      brass.addColorStop(0.8, '#392532');
      brass.addColorStop(1, '#161520');
      ctx.fillStyle = brass;
      ctx.fillRect(0, 20, 68, 16);
      // A dark machined knuckle with a square bolt head.
      ctx.fillStyle = '#242130';
      ctx.fill(new Path2D('M72 7l7-7h10l7 7v10l-7 7H79l-7-7Z'));
      ctx.fillStyle = '#cb965f';
      ctx.fillRect(79, 7, 10, 10);
      for (const p of plates) {
        ctx.save();
        ctx.translate(p.cell, 0);
        ctx.beginPath();
        ctx.rect(0, 0, 172, p.height);
        ctx.clip();
        ctx.translate(start - p.x + 86, p.roof - top + 4);
        rail(road, true);
        ctx.restore();
      }
      if (plates.length)
        ctx.drawImage(scene.textures.get('surface-escapement').getSourceImage() as HTMLImageElement, 1164, 0, 112, 112);
    }
  );

  const atlas = scene.textures.get(key);
  if (plates.length) atlas.add('wheel', 0, 1164, height + 2, 112, 112);
  atlas.add('deck', 0, 0, 0, pixels, height);
  const deck = scene.add.image(0, 0, key, 'deck').setDepth(2.4).setOrigin(0);
  if (gold) {
    atlas.add('beam', 0, 2, height + 4, 64, 16);
    atlas.add('rod', 0, 2, height + 22, 64, 16);
    atlas.add('pin', 0, 72, height + 2, 24, 24);
  }
  function part(group: Phaser.GameObjects.Container, frame: string | number, x: number, y: number) {
    const image = scene.add.image(x, y, key, frame);
    group.add(image);
    return image;
  }
  function piston(group: Phaser.GameObjects.Container, x: number, y: number) {
    return part(group, 'rod', x, y)
      .setOrigin(0, 0.5)
      .setRotation(-Math.PI / 2);
  }
  // The hinges fold under the plate. Both links are rigid and
  // equal, so the elbow stays on the perpendicular bisector.
  const cranks = plates.map((p) => {
    const { x, frame, centre } = p;
    const group = scene.add.container().setDepth(2.5);
    const y = profile[centre].y;
    const slope = profile[centre - 10].y - profile[centre + 10].y;
    const side = slope < 0 ? 1 : -1;
    const seat = Math.atan(slope / 100);
    const guides = [-16, 16].map((k) => piston(group, k * 5, y - profile[centre + k].y + 5));
    const link = part(group, 'rod', 0, 32).setOrigin(0, 0.5).setDisplaySize(56, 22);
    const arm = part(group, 'rod', 0, 0).setOrigin(0, 0.5).setDisplaySize(56, 17);
    const elbow = part(group, 'pin', 0, 0);

    atlas.add(frame, 0, p.cell, height + 2, 172, p.height);
    const plate = part(group, frame, 0, 0).setOrigin(0.5, 0);
    const latch = part(group, 'rod', 0, 13).setOrigin(0, 0.5).setDisplaySize(42, 15);
    part(group, 'pin', 0, 13);
    return {
      x,
      group,
      update(time: number) {
        const lift = time ? plateLift(x, journey.rover.x) : 0;
        const half = (24 + lift) / 2;
        const reach = side * Math.sqrt(56 * 56 - half * half);
        const angle = Math.atan2(half, reach);
        for (const guide of guides) guide.setDisplaySize(lift, 8);
        link.rotation = -angle;
        arm.setY(8 - lift).setRotation(angle);
        elbow.setPosition(reach, 32 - half).setRotation(angle);
        // The catch swings out from the pier after the plate lands.
        const locked = time ? plateLock(x, journey.rover.x) : 1;
        latch.rotation = Math.PI / 2 + (seat + (side * Math.PI) / 2) * locked;
        plate.y = y - p.roof - lift;
      },
      y,
      radius: 90,
    };
  });
  // Each balancing rail has a fixed number of articulated sections.
  // Change their transforms only, with the same samples as the wheels.
  const rails = gold
    ? counterweights.map((offset) => {
        const x = journey.heart + offset;
        const group = scene.add.container().setDepth(2.5);
        const points = Array.from({ length: 35 }, (_, i) => {
          const dx = 15 * i - 255;
          const y = -(terrain(world, x + dx) + deckHeight(world, x + dx)) + 5;
          return {
            dx,
            y,
            weight: platformWeight(dx),
            piston: i % 3 === 2 && i < 33 ? piston(group, dx, y) : undefined,
          };
        });
        const cog = !hive && part(group, 'wheel', 0, points[17].y + 53);
        const rack = cog && piston(group, 51, 0).setDisplaySize(156, 10);
        const sections = points.slice(1).map(() => part(group, 'beam', 0, 0));
        let last = NaN,
          spread = 0,
          angle = 0;
        return {
          x,
          group,
          y: 0,
          radius: 270,
          update() {
            const lift = journey.rover.platform(x);
            const tilt = petalTilt(journey.rover.wonder);
            const open = hive && offset ? sailSpread(journey.rover.x - x) : journey.rover.wonder.response;
            if (lift === last && angle === tilt && open === spread) return;
            spread = open;
            last = lift;
            angle = tilt;
            if (cog && rack) {
              cog.rotation = -lift / 51;
              // It slides into its shaft: nothing shows below the ground.
              const top = points[20].y * 0.6 + points[21].y * 0.4 - lift;
              rack.y = Math.min(top + 156, 4 - terrain(world, x + 51));
              rack.setDisplaySize(Math.max(1, rack.y - top), 10);
            }
            let y = points[0].y;
            for (let j = 1; j < points.length; j++) {
              const { dx, y: road, piston, weight } = points[j];
              const rise = (lift + dx * tilt) * weight;
              const next = road - rise;
              if (hive) {
                const dy = points[17].y - next;
                piston
                  ?.setPosition(0, points[17].y)
                  .setDisplaySize(Math.hypot(dx, dy), 6)
                  .setRotation(Math.atan2(-dy, dx));
                // A gold highlight tracks the petal's tilt. Fade the tint
                // to the fixed rail at each end of the fan.
                const shade = Math.min(1, Math.abs(dx - tilt * 980) / 95);
                const shadow = spread * Math.max(0, 1 - Math.abs(dx + tilt * 1530 + offset * 0.12) / 103);
                sections[j - 1].setTint(
                  0xffffff - Math.round(55 * shade * weight) * 258 - Math.round(106 * shadow) * 0x010100
                );
              } else piston?.setDisplaySize(rise, 9);
              sections[j - 1]
                .setPosition(dx - 7.5, (y + next) / 2)
                .setDisplaySize(Math.hypot(15, next - y) + 2, 15)
                .setRotation(Math.atan2(next - y, 15));
              y = next;
            }
          },
        };
      })
    : [];
  const moving = [...cranks, ...rails];
  // Gearhaven's brass takes the night like the painting behind it. The petals at Hive Lathe
  // carry their own light, and the steel at Umbral Rook is cold enough.
  const metal =
    world.event !== 'clock' ? [] : [deck, ...moving.flatMap(({ group }) => group.list as Phaser.GameObjects.Image[])];
  let tint = 0xffffff;
  return (left: number, base: number, z: number, day: number, time: number) => {
    // Use the nearest copy of the bridge when the camera straddles the date line.
    left = start - offsetTo(left, start);
    const right = left + scene.scale.width / z;
    const hue = nightTint(world.event, day);
    if (hue !== tint) {
      tint = hue;
      for (const image of metal) image.setTint(hue);
    }
    for (const piece of moving) {
      const { x, y, radius, group } = piece;
      group.setVisible(x + radius >= left && x - radius <= right);
      if (!group.visible) continue;
      group
        .setPosition((x - left) * z, base - y * z)
        .setScale(z)
        .setAlpha(0.82 + 0.18 * day);
      piece.update(time);
    }
    deck.setVisible(end >= left && start <= right);
    if (deck.visible)
      deck
        .setPosition((start - left) * z, base - top * z)
        .setDisplaySize(width * z, height * z)
        .setAlpha(0.68 + 0.32 * day);
  };
}
