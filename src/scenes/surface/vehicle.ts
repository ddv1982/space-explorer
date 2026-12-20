import { berth, type Landing, rampEnd } from '@/systems/exploration/landing';
import { castShadow } from './shadow';
import { vault } from '@/systems/exploration/forces';
import { rockFace } from './ground';
import { getShipHull, type ShipHullId } from '@/config/shipHulls';
import Phaser from 'phaser';
import type { Light } from './light';
import { futureTrack, tireTracks } from './tireTracks';
import { withCanvasTexture } from '@/utils/generatedTexture';
import { ease } from '@/systems/flight/passage';
import { mixColor } from '@/utils/colorUtils';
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

export function vehicle(scene: Phaser.Scene, pose: Landing, hull: ShipHullId, paint: number) {
  const { rover } = pose;
  const { world, spec } = rover;
  const rgb = Phaser.Display.Color.IntegerToRGB(paint);
  const crawler = world.vehicle === 'Atlas';
  const image = spec.lift ? 'profile-' + hull : 'surface-vehicle';
  const frame = spec.lift ? undefined : crawler ? 1 : 0;
  const body = scene.add.image(0, 0, image, frame).setDepth(7);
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
  let previousTime = 0,
    deposit = 0;
  // A narrow lip forms on upward-facing edges, using the hull's own
  // silhouette. It slips away as the pilot picks up speed.
  const frost = world.event === 'leviathan';
  const coating =
    frost || world.event === 'embers'
      ? scene.add
          .image(0, 0, image, frame)
          .setDepth(6.99)
          .setTint(frost ? 0xc3e6fb : 0xb7a69e)
          .setTintMode(Phaser.TintModes.FILL)
      : undefined;
  const headlight: Headlight = { x: 0, y: 0, direction: 1, power: 0 };
  const reflected = mixColor(0xa2c8ff, world.colour, 0.37);
  const reflection =
    world.vehicle !== 'Skimming'
      ? undefined
      : scene.add.image(0, 0, image, frame).setDepth(3).setFlipY(true).setOrigin(0.5, 0.37).setTint(reflected);
  const rim = light(0xffc582);
  const beam = light(0xffdfaa).setDepth(6.7);
  const pulse = scene.add
    .image(0, 0, PARTICLE_ATLAS, PARTICLE.flare)
    .setDepth(9)
    .setBlendMode(Phaser.BlendModes.ADD)
    .setTint(world.colour);
  const ridge = world.event === 'gravity' ? rockFace(scene, rover) : undefined;
  const forecast = ridge ? futureTrack(scene, rover) : undefined;
  const carriage =
    forecast && gear
      ? scene.add
          .container(0, 0, [...wake, forecast.ink, beam, gear, body, ...wheels, lamp, jet, pool, rim, pulse])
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
    scanTime: number,
    altitude: number,
    glide: number
  ) => {
    const { x, y, direction, tilt, speed } = rover;
    const inverted = !pose.cut && rover.inverted;
    const turn = pose.cut ? 0 : rover.turn;
    const boarding = !pose.pickup && !spec.lift && deploy < 1;
    const distance = pose.distance;
    const deploying = boarding ? berth - distance : 0;
    const floor = rover.surface(x - deploying);
    const pickup = pose.attach;
    const lift = pose.platform + pose.lift;
    const contact = boarding ? pose.road(distance) : y + pickup * (lift - y);
    const air = spec.lift ? altitude * scene.scale.height * 0.42 : 0;
    const cruise = spec.lift ? glide : 0;
    const px = (x - left - deploying) * z - air * 0.82 - cruise * scene.scale.width * 0.105,
      py = base - contact * z - air;
    const alpha = spec.lift || pose.pickup ? deploy : ease((distance + 43) / 38);
    pulse.setVisible(scanTime < 1 && pose.kind === 'parked');

    if (pulse.visible)
      pulse
        .setPosition(px, py)
        .setDisplaySize((90 + scanTime * 270) * z, 18 * z)
        .setAlpha(1 - scanTime);
    const amountOfThrust = Math.max(cruise, Math.min(1, Math.abs(speed) / rover.cruiseSpeed));
    const angle = spec.lift
      ? -tilt * direction + rover.lookAhead * 0.065 + rover.current * 0.032 + altitude * 0.19
      : deploying
        ? Math.atan2(pose.road(distance - 32) - pose.road(distance + 32), 64)
        : -(tilt + rover.pitch) * (1 - pickup);
    const rise = spec.lift ? 0 : (crawler ? 11 : 13) + rover.suspension * (1 - pickup);
    body
      .setPosition(px, py - rise * z)
      .setOrigin(0.5, spec.lift ? 0.63 : crawler ? 0.65 : 0.68)
      .setFlipX(direction < 0)
      .setRotation(angle)
      .setDisplaySize(126 * z, height * z)
      .setAlpha(alpha);
    // Fold the beam and exhaust away during the half turn.
    const contactLight = (1 - 2 * turn) ** 2;
    const lights = alpha * deploy * contactLight;
    const { sun, day, dusk } = lighting;
    const side = sun > 0.5 ? 1 : -1;
    const shade = Phaser.Display.Color.GetColor(
      rgb.r * (0.53 + 0.47 * day + lighting.heat * 0.46 * (1 - day)),
      rgb.g * (0.65 + day * (0.35 - 0.1 * dusk) + lighting.heat * 0.09 * (1 - day)),
      rgb.b * (1 - lighting.heat * 0.38)
    );
    const highlight = Phaser.Display.Color.GetColor(rgb.r, rgb.g * (1 - 0.18 * dusk), rgb.b * (1 - 0.35 * dusk));
    // A cooler belly separates airborne hulls from sunlit water and clouds.
    const underside = spec.lift
      ? Phaser.Display.Color.GetColor(rgb.r * (0.53 + 0.2 * day), rgb.g * (0.65 + 0.15 * day), rgb.b * 0.91)
      : shade;
    const bounce = (0.08 + 0.11 * lighting.wetness + 0.09 * lighting.heat) * (1 - altitude);
    const belly = mixColor(underside, world.colour, bounce);
    body.setTint(direction === side ? shade : highlight, direction === side ? highlight : shade, belly, belly);
    rim
      .setPosition(px + side * 22 * z, py - (rise + 31) * z)
      .setDisplaySize(78 * z, 14 * z)
      .setAlpha(lights * (day * (0.12 + 0.6 * dusk) + lighting.heat * 0.62 + lighting.flash * 0.6));
    reflection?.setVisible(lighting.detail);
    if (reflection?.visible)
      reflection
        .setPosition(px, base + (y - 2 * floor) * z + air)
        .setFlipX(direction < 0)
        .setDisplaySize(126 * z * deploy, height * 0.67 * z * deploy)
        .setRotation(-angle)
        .setAlpha((0.28 - 0.1 * lighting.storm) * deploy * (1 - altitude));
    const bx = px + (54 * direction * Math.cos(angle) + 13 * Math.sin(angle)) * z,
      by = py - (rise + 13 * Math.cos(angle) - direction * Math.sin(angle) * 54) * z;
    const ahead = rover.surface(x - deploying + direction * 73);
    const grade = Math.atan2((floor - ahead) * direction, 73);
    beam
      .setPosition(bx + direction * 50 * z, by + (6 + 50 * direction * Math.sin(grade)) * z)
      .setRotation(grade + 0.11 * direction)
      .setDisplaySize(174 * z, 42 * z)
      .setAlpha((0.38 - 0.26 * day) * lights);
    lamp
      .setPosition(bx, by)
      .setDisplaySize(50 * z, 22 * z)
      .setAlpha(lights);
    pool
      .setPosition(px + direction * 73 * z, base - (ahead + 3) * z)
      .setDisplaySize(138 * z, 24 * z)
      .setAlpha((0.54 - 0.38 * day) * lights * (1 - altitude))
      .setRotation(grade);
    jet
      .setPosition(px - 55 * z * direction, py - (rise + 10 + direction * angle * 55) * z)
      .setRotation(angle)
      .setDisplaySize((boost ? 95 : 41 + amountOfThrust * 20) * z, 24 * z)
      .setAlpha(lights * (spec.lift || boost ? 0.93 : 0.22));
    shadow(base, z, lighting, x - deploying, spec.lift ? 15 : rise, contact - floor + air / z, turn);
    const dirty =
      pose.pickup ||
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
      gear.setAlpha(alpha).lineStyle((crawler ? 24 : 7) * z, 0x101522);
      const wheelY = (i: number) => {
        const ground = Math.max(rover.wheels[i], y + tilt * rover.axles[i] - 6);
        const at = boarding ? pose.road(distance + rover.axles[i]) : ground + (lift - ground) * pickup;
        return base - (at + 11) * z;
      };
      wheels.forEach((wheel, i) => {
        const wx = px + rover.axles[i] * z;
        const wy = wheelY(i);
        if (crawler && i > 0) gear.lineBetween(wx - 32 * z, wheelY(i - 1), wx, wy);
        gear.lineBetween(
          wx,
          wy,
          px + rover.axles[i] * 0.7 * z,
          py - (rise + 10) * z + Math.sin(angle) * rover.axles[i] * 0.7 * z
        );
        wheel
          .setPosition(wx, wy)
          .setDisplaySize(25 * z, 25 * z)
          .setRotation(rover.rotation - deploying / 12.5);
      });
    }
    const rubber = mixColor(0xffffff, world.colour, 0.14 + 0.24 * (1 - day));
    for (const wheel of wheels)
      wheel
        .setVisible(deploy > 0)
        .setAlpha(alpha)
        .setTint(rubber);
    const dt = Math.min(0.1, time - previousTime);
    previousTime = time;
    if (coating) {
      const collecting = !pose.pickup && deploy === 1 && Math.abs(speed) < 2;
      deposit += ((collecting ? lighting.storm : 0) - deposit) * (1 - Math.exp(-dt * (collecting ? 0.29 : 3.8)));
      coating.setVisible(deposit > 0.025);
      if (coating.visible)
        coating
          .setPosition(px, body.y - 3 * deposit * z)
          .setOrigin(body.originX, body.originY)
          .setDisplaySize(body.displayWidth, body.displayHeight)
          .setFlipX(body.flipX)
          .setRotation(angle)
          .setAlpha(alpha * (0.38 + 0.5 * day) * Math.min(1, deposit * 3));
    }
    if (tracks) {
      const grounded =
        !pose.pickup &&
        (deploying ? distance > rampEnd : y - floor < 7) &&
        !inverted &&
        !rover.bridge &&
        (!rover.wonder.wave[1] || Math.abs(x - rover.landing) < 300);
      const erosion = (dt * lighting.storm) / 55;
      tracks(left, base, z, grounded, !inverted, erosion, x - deploying);
    }
    forecast?.draw(left, base, z, deploy * contactLight);
    const amount = Math.max(cruise * (1 - altitude), rover.impact, Math.min(1, Math.abs(speed) / 100)) * deploy;
    const wet =
      world.vehicle === 'Skimming' || (world.event === 'shoal' && (branch > 0 || lighting.storm > 0.06 || floor < -8));

    const showWake = !pose.pickup && amount > 0.01 && time > 0 && (spec.lift > 0 || y - floor < 8);
    if (wakeVisible !== showWake || wet !== lastWet) {
      for (const cloud of wake)
        cloud.setVisible(showWake).setTint(wet ? (world.event === 'nursery' ? 0x71ffe3 : 0xbdeeff) : world.colour);
      wakeVisible = showWake;
      lastWet = wet;
    }
    if (showWake)
      wake.forEach((cloud, i) => {
        const t = (time * 1.35 + i * 0.618) % 1;
        const bloom = world.event === 'nursery';
        const size =
          (wet ? (bloom ? 4 + amount * 5 : 2) + t * 5 : 5 + t * (22 + i)) *
          z *
          (1 + rover.impact * (crawler ? 1.1 : 0.8));
        if (wet) {
          cloud
            .setPosition(
              px - (40 + t * (speed * direction + cruise * 148) * 0.55) * z * direction,
              base - floor * z - t * (1 - t) * (24 + i * 3) * (1 + rover.impact + Math.abs(rover.current) * 0.5) * z
            )
            .setDisplaySize(size * (world.event === 'leviathan' ? 1.2 : boost ? 3.8 : 2), size)
            .setAlpha(amount * (bloom ? 1 : spec.lift ? 0.84 : 0.67) * (1 - t));
          return;
        }
        cloud
          .setPosition(
            px - (42 + t * speed * direction * 0.55) * z * direction + t * t * lighting.wind * 39 * z,
            py - (t * i * (ridge && branch ? 2 : 0.8) + 6) * z
          )
          .setDisplaySize(size, size)
          .setAlpha(amount * (0.24 + 0.24 * rover.impact) * (1 - t));
      });
    if (ridge && carriage) {
      // Keep every wheel, spring and light in the same local space while
      // the vehicle crosses the gravity seam. Controls remain world-relative.
      ridge(left, base, z, lighting, deploy * turn, branch);
      const angle = -Math.PI * turn;
      const flip = inverted ? -1 : 1;
      const height = inverted ? vault - contact : contact;
      // Preserve wheel contact on both faces. Extra portrait space belongs
      // between the two roads, never between a tyre and its shadow.
      const screenY = base - height * z + turn * (scene.scale.height - 2 * base + vault * z);
      carriage
        .setScale(flip, 1)
        .setRotation(angle)
        .setPosition(
          px - Math.cos(angle) * flip * px + Math.sin(angle) * py,
          screenY - Math.sin(angle) * flip * px - Math.cos(angle) * py
        );
    }
    headlight.x = bx;
    headlight.y = by;
    headlight.direction = direction;
    headlight.power = deploy;
    return headlight;
  };
}
