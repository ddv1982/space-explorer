import Phaser from 'phaser';
import type { ShipHullId } from '@/config/shipHulls';
import { gearFrames } from '@/config/undercarriage';
import { getShipHull } from '@/config/shipHulls';
import { PARTICLE_ATLAS, PARTICLE } from '@/systems/effects/particleTextureFactory';
import { pickupHeight, berth, rampEnd, rampStart, type Landing } from '@/systems/exploration/landing';
import { offsetTo } from '@/systems/exploration/survey';
import { mixColor } from '@/utils/colorUtils';

import type { Light } from './light';

export function lander(scene: Phaser.Scene, pose: Landing, hull: ShipHullId, paint: number) {
  const { gear, rover } = pose;
  const atlas = scene.textures.get('surface-gear');
  const scale = atlas.getSourceImage().width / 256;
  for (const [name, [x, y, w, h]] of Object.entries(gearFrames)) {
    if (!atlas.has(name)) atlas.add(name, 0, x * scale, y * scale, w * scale, h * scale);
  }
  const shell = scene.add
    .image(0, 0, 'profile-' + hull)
    .setFlipX(true)
    .setDepth(6);
  const engine = getShipHull(hull).engineTint;
  const parts = [shell];
  function part(frame: keyof typeof gearFrames, depth: number) {
    const image = scene.add.image(0, 0, atlas, frame).setDepth(depth);
    parts.push(image);
    return image;
  }
  function shade(depth: number) {
    const shadow = scene.add.image(0, 0, PARTICLE_ATLAS, PARTICLE.glow).setDepth(depth).setTint(0x000008);
    parts.push(shadow);
    return shadow;
  }
  const light = shade(5.1).setBlendMode(Phaser.BlendModes.ADD);
  const flood = shade(6.5).setBlendMode(Phaser.BlendModes.ADD).setTint(0xff9b32);
  const bay = part('cabin', 5.65);
  const door = part('shutter', 5.7).setOrigin(0.5, 0);
  const edge = part('cheek', 5.9).setOrigin(1, 1);
  const tail = part('hinge', 5.84).setOrigin(0, 1);
  const deck = part('sill', 6.25).setOrigin(0, 0.4);
  const cables = [part('ram', 5.45), part('ram', 5.45)];
  const deckShade = shade(3.2);
  const legs = pose.feet.map((foot) => ({
    ...foot,
    pad: part('foot', 5.42),
    ram: part('ram', 5.43),
    cover: part('guard', 6.05),
    joint: part('hub', 6.1),
    shadow: shade(3.1),
  }));
  const width = 394 + 42 * (gear.mass - 1);
  const wide = Math.sqrt(gear.mass);
  let shown = true;
  let lastX = NaN,
    lastY = NaN,
    lastZ = NaN;
  return (left: number, base: number, z: number, sky: Light) => {
    const { height, extension, door: open, ramp, pickup } = pose;
    const site = pickup ? rover.x : left + offsetTo(left, rover.landing) - berth;
    const ground = base - pose.pad * z;
    const { width: w, height: h } = scene.scale;
    const air = height * h * (pickup ? 0.95 : 0.69);
    const x = (site - left) * z + (pickup ? 0 : height * w * 0.31);
    const visible = (pickup || pose.progress > 0.34) && x > -225 * z && x < w + 225 * z;
    if (!shown && !visible) return;
    if (shown !== visible) {
      for (const p of parts) p.setVisible(visible);
      shown = visible;
    }
    if (!visible) {
      lastX = NaN;
      return;
    }
    const sill = base - (pickup ? pose.platform + pickupHeight : pose.floor) * z - air;
    // The cradle slides out of the keel before the ramp extends. The
    // shoulders keep carrying the ship while the floor moves independently.
    const bayFloor = sill - 34 * (1 - open) * z;
    const depth = 86 + gear.belly * 0.52;
    const y = sill - (depth - 12 * (1 - open)) * z;
    const sun = Math.min(1, sky.day * sky.shade + sky.flash * 0.5);
    // Every plate takes the hour, or the white leg covers shine at night.
    const lit = (color: number) => {
      const { r, g, b } = Phaser.Display.Color.IntegerToRGB(color);
      return Phaser.Display.Color.GetColor(
        r * Math.min(1, 0.46 + 0.54 * sun + sky.heat * 0.22),
        g * (0.56 + 0.44 * sun),
        b * (0.8 + 0.2 * sun - sky.dusk * 0.19)
      );
    };
    const steel = lit(paint);
    const plate = lit(gear.shell);
    const trim = lit(gear.trim);
    const openBay = open > 0 && !pickup;
    // The front jamb masks the rolling chassis, but the far leg stays behind it.
    if (shell.depth > 7 !== openBay) {
      shell.setDepth(openBay ? 8.7 : 6);
      edge.setDepth(openBay ? 8.45 : 5.9);
      legs[0].joint.setDepth(openBay ? 8.6 : 6.1);
      legs[0].cover.setDepth(openBay ? 8.5 : 6.05);
    }
    const bounce = mixColor(steel, rover.world.colour, (1 - height) * (0.09 + 0.12 * sky.wetness));
    shell
      .setPosition(x, y)
      .setDisplaySize(width * z, width * 0.625 * z)
      .setTint(steel, steel, bounce, bounce);
    edge.setTint(plate, steel, steel, steel);
    tail.setTint(plate, steel, steel, steel);
    door.setTint(steel);
    for (const leg of legs) {
      leg.ram.setTint(steel);
      leg.cover.setTint(plate, plate, steel, steel);
      leg.pad.setTint(steel, steel, bounce, bounce);
    }
    deckShade.setAlpha(pickup ? 0.65 * open : (0.44 + 0.34 * sun) * extension);
    if (pose.kind === 'parked') {
      if (x === lastX && y === lastY && z === lastZ) return x;
      lastX = x;
      lastY = y;
      lastZ = z;
    }
    const reveal = pickup ? 1 : extension;

    const aperture = pickup ? 139 : 100;
    const rim = x + (pickup ? -66 : rampStart) * z;
    const bayHeight = 78;
    const roof = bayFloor - bayHeight * z;
    bay
      .setPosition(rim + aperture * z * 0.5, bayFloor - bayHeight * z * 0.5)
      .setDisplaySize(aperture * z, bayHeight * z)
      .setAlpha(reveal);
    door
      .setPosition(bay.x, roof)
      .setDisplaySize(aperture * z, bayHeight * (1 - open) * z)
      .setAlpha(reveal);
    edge
      .setPosition(rim + 3 * z, bayFloor + 2 * z)
      .setDisplaySize((Math.abs(gear.front) + 18) * z, (depth - 40 * (1 - open)) * z)
      .setAlpha(reveal);
    tail
      .setPosition(rim + aperture * z - 6 * z, bayFloor - 14 * z)
      .setDisplaySize((53 + gear.mass * 11) * z, (depth - 40 * (1 - open)) * z)
      .setAlpha(reveal);

    for (const leg of legs) {
      // Each shoe stops at its own contact point. The ram continues to
      // compress as the loaded hull settles over the planted feet.
      const dir = Math.sign(leg.socket);
      const sx = x + leg.socket * z,
        sy = sill - (37 + gear.mass * 6) * z;
      const reach = extension * extension;
      const fx = sx + (leg.x - leg.socket) * reach * z;
      const contact = ground - leg.rise * z;
      const fy = Math.min(contact, sy + (14 + (92 - leg.rise) * extension) * z);
      const angle = Math.atan2(fy - 8 * z - sy, fx - sx);
      const length = Math.hypot(fx - sx, fy - 8 * z - sy);

      leg.ram
        .setPosition((sx + fx) / 2, (sy + fy - 8 * z) / 2)
        .setDisplaySize(length, 21 * z * wide)
        .setRotation(angle)
        .setAlpha(extension);
      leg.cover
        .setPosition(sx + (fx - sx) * 0.31 + dir * 6 * z, sy + (fy - sy) * 0.24 - 4 * z)
        .setDisplaySize(length * 0.68, 23 * z * wide)
        .setRotation(angle)
        .setFlipY(dir < 0)
        .setAlpha(extension);
      leg.joint
        .setPosition(sx, sy)
        .setDisplaySize(29 * z * wide, 29 * z * wide)
        .setTint(trim)
        .setAlpha(extension);
      leg.pad
        .setPosition(fx, fy - 8 * z)
        .setDisplaySize(59 * z * wide, 17 * z)
        .setRotation(leg.angle * reach)
        .setFlipX(dir > 0)
        .setAlpha(extension);
      leg.shadow
        .setPosition(fx, contact)
        .setRotation(leg.angle)
        .setDisplaySize(138 * z, 34 * z)
        .setAlpha(extension * Math.max(0, 1 - (contact - fy) / (50 * z)));
    }
    flood
      .setPosition(bay.x, roof + 27 * z)
      .setDisplaySize(174 * z, 93 * z)
      .setAlpha(0.55 * open);
    const rampX = x + rampStart * z,
      dx = (rampEnd - rampStart) * z,
      dy = ground - bayFloor;
    const lift = base - (pose.platform + pose.lift) * z;

    const py = bayFloor + (lift - bayFloor) * pose.lower;
    if (pickup) {
      deck
        .setPosition(x - 78 * z, py)
        .setDisplaySize(156 * z, 16 * z)
        .setRotation(0)
        .setAlpha(open);
    } else {
      deck
        .setPosition(rampX, bayFloor)
        .setDisplaySize(Math.hypot(dx, dy) * ramp, 16 * z)
        .setRotation(Math.atan2(dy, dx))
        .setAlpha(ramp);
    }
    for (let i = 0; i < 2; i++) {
      const cable = cables[i];
      cable.setAlpha(pickup ? open : 0);
      if (pickup)
        cable
          .setPosition(x + (i ? 70 : -70) * z, (py + bayFloor) * 0.5)
          .setRotation(Math.PI / 2)
          .setDisplaySize(Math.abs(py - bayFloor), 4 * z);
    }
    // Keep the landing shadow between the feet. A projection of the high
    // keel would land on the vertical cliff below the pad.
    deckShade
      .setPosition(x + (pickup ? 0 : 72 * ramp) * z, pickup ? base - (pose.platform - 10) * z : ground)
      .setDisplaySize((pickup ? 230 : 290 + 62 * ramp) * z, 34 * z);
    light
      .setPosition(bay.x, pickup ? py : ground)
      .setDisplaySize(220 * z, 62 * z)
      .setTint(open ? 0xffab53 : engine)
      .setAlpha((0.13 + 0.71 * open) * (1 - height));
    return x;
  };
}
