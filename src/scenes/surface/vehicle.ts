import { castShadow } from './shadow';
import { trails } from '@/config/trails';
import { rockFace } from './ground';
import { SHIP_HULL_IDS, getShipHull, type ShipHullId } from '@/config/shipHulls';
import Phaser from 'phaser';
import type { Light } from './light';
import { tireTracks } from './tireTracks';
import { withCanvasTexture } from '@/utils/generatedTexture';
import type { Rover } from '@/systems/exploration/rover';
import { terrain } from '@/systems/exploration/terrain';
import { PARTICLE, PARTICLE_ATLAS } from '@/systems/effects/particleTextureFactory';

export interface Headlight {
  x: number;
  y: number;
  direction: number;
  power: number;
}

function tire(scene: Phaser.Scene) {
  return withCanvasTexture(scene, 'surface-wheel', 64, 64, (ctx) => {
    ctx.translate(32, 32);
    for (const [r, fill] of [
      [31, '#080c19'],
      [25, '#36364a'],
      [21, '#101523'],
      [15, '#8797ad'],
      [11, '#172335'],
      [6, '#65eeff'],
    ] as const) {
      ctx.beginPath();
      ctx.fillStyle = fill;
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 18; i++) {
      ctx.rotate(Math.PI / 9);
      ctx.fillStyle = '#414651';
      ctx.fillRect(-3, -31, 6, 6);
      if (i % 3 === 0) {
        ctx.fillStyle = '#bfdbec';
        ctx.fillRect(-2, -18, 4, 8);
      }
    }
  });
}

export function vehicle(scene: Phaser.Scene, rover: Rover, hull: ShipHullId, paint: number) {
  const { world, spec } = rover;
  const rgb = Phaser.Display.Color.IntegerToRGB(paint);
  const crawler = world.vehicle === 'Atlas';
  const frame = spec.lift ? SHIP_HULL_IDS.indexOf(hull) : crawler ? 1 : 0;
  const body = scene.add.image(0, 0, 'surface-vehicle', frame).setDepth(7);
  const height = (126 * body.frame.realHeight) / body.frame.realWidth;
  const wheels = spec.lift ? [] : rover.axles.map(() => scene.add.image(0, 0, tire(scene)).setDepth(8));
  const gear = wheels.length ? scene.add.graphics().setDepth(6.9) : undefined;
  let lastX = NaN,
    lastY = NaN,
    lastAngle = NaN,
    lastZoom = NaN,
    lastBase = NaN,
    lastRise = NaN;
  const light = (tint: number) =>
    scene.add.image(0, 0, PARTICLE_ATLAS, PARTICLE.glow).setBlendMode(Phaser.BlendModes.ADD).setTint(tint).setDepth(8);
  const lamp = light(0xffdd94),
    jet = light(spec.lift ? getShipHull(hull).engineTint : 0x43deff),
    pool = light(0xffdb9c);
  const wake = Array.from({ length: 30 }, () =>
    scene.add.image(0, 0, PARTICLE_ATLAS, PARTICLE.smoke).setDepth(5).setTint(world.colour)
  );
  let wakeVisible = true,
    lastWet = false;
  const tracks = spec.lift ? undefined : tireTracks(scene, rover);
  let previousTime = 0;
  let underpass: ReturnType<typeof tireTracks> | undefined;
  let trailTracks: ReturnType<typeof tireTracks> | undefined;
  // The Omega relay shows a projected trail ahead of the actual tyres.
  const forecast =
    trails[world.event].path === 'inversion'
      ? Array.from({ length: 24 }, () => scene.add.rectangle(0, 0, 1, 1, 0xa7eeff, 0.7).setDepth(4))
      : [];
  const headlight: Headlight = { x: 0, y: 0, direction: 1, power: 0 };
  const reflection =
    world.vehicle !== 'Skimming'
      ? undefined
      : scene.add
          .image(0, 0, 'surface-vehicle', frame)
          .setDepth(3)
          .setFlipY(true)
          .setOrigin(0.5, 0.32)
          .setTint(0xa2c8ff);
  const rim = light(0xffc582);
  const beam = light(0xffdfaa).setDepth(6.7);
  const pulse = scene.add
    .image(0, 0, PARTICLE_ATLAS, PARTICLE.flare)
    .setDepth(9)
    .setBlendMode(Phaser.BlendModes.ADD)
    .setTint(world.colour);
  const ridge = trails[world.event].path === 'inversion' ? rockFace(scene, rover) : undefined;
  const carriage =
    ridge && gear
      ? scene.add
          .container(0, 0, [...wake, ...forecast, beam, gear, body, ...wheels, lamp, jet, pool, rim, pulse])
          .setDepth(7)
      : undefined;
  const shadow = castShadow(scene, rover, body);
  return (
    left: number,
    base: number,
    z: number,
    time: number,
    deploy: number,
    boost: boolean,
    lighting: Light,
    branch: number,
    scanTime: number
  ) => {
    const { x, y, direction, tilt, speed } = rover;
    const inverted = !!ridge && branch > 0.5;
    const deploying = (1 - deploy) * 165;
    const px = (x - left - deploying) * z,
      py = base - (deploy === 1 ? y : terrain(world, x - deploying) + spec.lift) * z;
    const floor = rover.surface(x);
    pulse.setVisible(scanTime < 1);
    if (pulse.visible)
      pulse
        .setPosition(px, py)
        .setDisplaySize((90 + scanTime * 270) * z, 18 * z)
        .setAlpha(1 - scanTime);
    const angle = spec.lift ? -tilt * direction + rover.lookAhead * 0.065 : -tilt;
    const rise = spec.lift ? 0 : (crawler ? 11 : 13) + rover.suspension;
    body
      .setPosition(px, py - rise * z)
      .setOrigin(0.5, spec.lift ? 0.63 : crawler ? 0.65 : 0.68)
      .setFlipX(direction < 0)
      .setRotation(angle)
      .setDisplaySize(126 * z, height * z)
      .setAlpha(Math.min(1, deploy * 3));
    const { sun, day, dusk } = lighting;
    const side = sun > 0.5 ? 1 : -1;
    const shade = Phaser.Display.Color.GetColor(
      rgb.r * (0.53 + 0.47 * day + lighting.heat * 0.46 * (1 - day)),
      rgb.g * (0.65 + day * (0.35 - 0.1 * dusk) + lighting.heat * 0.09 * (1 - day)),
      rgb.b * (1 - lighting.heat * 0.38)
    );
    const highlight = Phaser.Display.Color.GetColor(rgb.r, rgb.g * (1 - 0.18 * dusk), rgb.b * (1 - 0.35 * dusk));
    body.setTint(direction === side ? shade : highlight, direction === side ? highlight : shade, shade, shade);
    rim
      .setPosition(px + side * 22 * z, py - (rise + 31) * z)
      .setDisplaySize(78 * z, 14 * z)
      .setAlpha(deploy * (day * (0.12 + 0.6 * dusk) + lighting.heat * 0.62 + lighting.flash * 0.32));
    reflection?.setVisible(lighting.detail);
    if (reflection?.visible)
      reflection
        .setPosition(px, base + (y - 2 * floor) * z)
        .setFlipX(direction < 0)
        .setDisplaySize(126 * z * deploy, height * 0.67 * z * deploy)
        .setRotation(-angle)
        .setAlpha(0.28);
    const bx = px + 54 * z * direction,
      by = py - (rise + 13 - direction * angle * 52) * z;
    beam
      .setPosition(bx + direction * 50 * z, by + 6 * z)
      .setRotation(0.11 * direction)
      .setDisplaySize(174 * z, 42 * z)
      .setAlpha((0.38 - 0.26 * day) * deploy);
    lamp
      .setPosition(bx, by)
      .setDisplaySize(50 * z, 22 * z)
      .setAlpha(deploy);
    pool
      .setPosition(px + direction * 73 * z, base - (floor + 3) * z)
      .setDisplaySize(138 * z, 24 * z)
      .setAlpha((0.54 - 0.38 * day) * deploy)
      .setRotation(angle);
    jet
      .setPosition(px - 55 * z * direction, py - (rise + 10 + direction * angle * 55) * z)
      .setRotation(angle)
      .setDisplaySize((boost ? 95 : 47) * z, 24 * z)
      .setAlpha(deploy * (spec.lift || boost ? 0.93 : 0.22));
    shadow(
      base,
      z,
      lighting,
      x - deploying,
      spec.lift ? 15 : rise,
      deploy === 1 ? y - floor : spec.lift,
      ridge ? branch : 0
    );
    const dirty =
      deploy !== 1 ||
      lastX !== px ||
      lastY !== py ||
      lastAngle !== angle ||
      lastZoom !== z ||
      lastBase !== base ||
      lastRise !== rise ||
      speed !== 0;
    if (dirty) gear?.clear();
    if (deploy > 0 && dirty && gear) {
      lastX = px;
      lastY = py;
      lastAngle = angle;
      lastZoom = z;
      lastBase = base;
      lastRise = rise;
      gear.lineStyle((crawler ? 24 : 7) * z, 0x101522);
      const wheelY = (i: number) =>
        base -
        ((deploy === 1
          ? Math.max(rover.wheels[i], y + tilt * rover.axles[i] - 6)
          : terrain(world, x - deploying + rover.axles[i])) +
          11) *
          z;
      wheels.forEach((wheel, i) => {
        const wx = px + rover.axles[i] * z;
        const wy = wheelY(i);
        if (crawler && i > 0) gear.lineBetween(wx - 32 * z, wheelY(i - 1), wx, wy);
        gear.lineBetween(wx, wy, px + rover.axles[i] * 0.7 * z, py - 22 * z);
        wheel
          .setPosition(wx, wy)
          .setDisplaySize(25 * z, 25 * z)
          .setRotation(rover.rotation);
      });
    }
    for (const wheel of wheels) wheel.setVisible(deploy > 0).setAlpha(Math.min(1, deploy * 3));
    if (tracks) {
      if (lighting.inside) underpass ??= tireTracks(scene, rover);
      if (branch) trailTracks ??= tireTracks(scene, rover);
      const grounded = deploy === 1 && y - floor < 7 && !inverted && !rover.movingDeck;
      const erosion = ((time - previousTime) * lighting.storm) / 55;
      previousTime = time;
      tracks(left, base, z, grounded, !lighting.inside && !branch, erosion);
      underpass?.(left, base, z, grounded, lighting.inside, 0);
      trailTracks?.(left, base, z, grounded, !!branch && !inverted, erosion);
    }
    forecast.forEach((dash, i) => {
      const projected = Math.round(x / 16) * 16 + (i + 5) * 16 * direction;
      dash
        .setPosition((projected - left) * z, base - (terrain(world, projected) + 4) * z)
        .setDisplaySize(9 * z, 2 * z)
        .setAlpha(deploy * (0.8 - i / 32));
    });
    const amount = Math.max(rover.impact, Math.min(1, Math.abs(speed) / 100)) * deploy;
    const wet =
      world.vehicle === 'Skimming' ||
      (world.event === 'shoal' && !lighting.inside && !branch && (lighting.storm > 0.06 || floor < -8));

    const showWake = amount > 0.01 && time > 0 && (spec.lift > 0 || y - floor < 8);
    if (wakeVisible !== showWake || wet !== lastWet) {
      for (const cloud of wake) cloud.setVisible(showWake).setTint(wet ? 0xbdeeff : world.colour);
      wakeVisible = showWake;
      lastWet = wet;
    }
    if (showWake)
      wake.forEach((cloud, i) => {
        const t = (time * 1.35 + i * 0.618) % 1;
        const size = (wet ? 2 + t * 5 : 5 + t * (22 + i)) * z * (1 + rover.impact * 0.8);
        if (wet) {
          cloud
            .setPosition(
              px - (40 + t * speed * direction * 0.55) * z * direction,
              base - floor * z - t * (1 - t) * (24 + i * 3) * z
            )
            .setDisplaySize(size * (boost ? 2.8 : 2), size)
            .setAlpha(amount * (spec.lift ? 0.84 : 0.67) * (1 - t));
          return;
        }
        cloud
          .setPosition(px - (42 + t * speed * direction * 0.55) * z * direction, py - (t * i * 0.8 + 6) * z)
          .setDisplaySize(size, size)
          .setAlpha(amount * (0.24 + 0.24 * rover.impact) * (1 - t));
      });
    if (ridge && carriage) {
      // Keep every wheel, spring and light in the same local space while
      // the vehicle crosses the gravity seam. Controls remain world-relative.
      const turn = Phaser.Math.SmoothStep(branch, 0.28, 0.84);
      const axis = scene.scale.height;
      ridge(left, base, z, lighting, deploy, branch);
      carriage.setScale(1, inverted ? -1 : 1);
      carriage.y = inverted ? 2 * py + (axis - 2 * py) * turn : (axis - 2 * py) * turn;
    }
    headlight.x = bx;
    headlight.y = by;
    headlight.direction = direction;
    headlight.power = deploy;
    return headlight;
  };
}
