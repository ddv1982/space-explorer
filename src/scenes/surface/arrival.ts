import { cargoBay } from './cargoBay';
import Phaser from 'phaser';
import { getShipHull, type ShipHullId } from '@/config/shipHulls';
import { ease } from '@/systems/flight/passage';
import { berth, rampEnd, touchdown, type motion } from '@/systems/exploration/landing';
import { offsetTo } from '@/systems/exploration/survey';
import { terrain } from '@/systems/exploration/terrain';
import type { Rover } from '@/systems/exploration/rover';
import { PARTICLE_ATLAS, PARTICLE } from '@/systems/effects/particleTextureFactory';
import type { approachShip } from '../passage/vista';
import { castShadow } from './shadow';
import type { Light } from './light';

// Distance from the profile centre to its belly and the two leg sockets,
// in local units. The bay is on the aft (right) side of the parked hull.
const mounts: Record<ShipHullId, [number, number, number]> = {
  vanguard: [34, -64, 51],
  falcon: [38, -60, 63],
  bastion: [50, -74, 65],
  spectre: [38, -47, 42],
  kestrel: [39, -58, 54],
  tempest: [42, -52, 55],
  leviathan: [51, -75, 66],
  eclipse: [43, -46, 45],
  oriole: [46, -68, 60],
};

function bay(scene: Phaser.Scene, rover: Rover, hull: ShipHullId, paint: number) {
  const [belly, front, rear] = mounts[hull];
  const shell = scene.add
    .image(0, 0, 'profile-' + hull)
    .setFlipX(true)
    .setDepth(6);
  const shadow = castShadow(scene, rover, shell, true);
  const legs = scene.add.graphics().setDepth(5.6);
  const hatch = scene.add.graphics().setDepth(8.5);
  const glow = scene.add.image(0, 0, PARTICLE_ATLAS, PARTICLE.glow).setBlendMode(1).setDepth(5.7);
  const colour = getShipHull(hull).engineTint;
  const hold = cargoBay(scene, colour);
  const tint = Phaser.Display.Color.IntegerToRGB(paint);
  let parked = false;
  function drawGear(m: ReturnType<typeof motion>) {
    if (parked && m.gear === 1 && !m.door && !m.ramp) return;
    parked = m.gear === 1 && !m.door && !m.ramp;
    legs.clear().setAlpha(m.gear);
    const knee = belly + 18 + 32 * m.gear;
    for (const socket of [front, rear]) {
      const foot = socket + Math.sign(socket) * m.gear * 14;
      legs
        .lineStyle(10, 0x101a2d)
        .lineBetween(socket, 8, foot, knee)
        .lineStyle(4, 0x8294aa)
        .lineBetween(socket, 8, foot, knee)
        .fillStyle(0x0b1626)
        .fillRect(foot - 13, knee - 6, 26, 7)
        .fillStyle(colour)
        .fillRect(foot - 7, knee - 5, 13, 2);
    }
    if (m.door > 0) {
      legs
        .fillStyle(0x0a1220)
        .fillRect(-69, belly - 18, 90, 48)
        .fillStyle(0xffcc88, 0.85)
        .fillRect(17, belly - 13, 5, 39);
    }
    if (m.ramp) {
      const x = 16 + (rampEnd - 16) * m.ramp;
      const y = belly + 27 + 23 * m.ramp;
      legs
        .lineStyle(8, 0x121f32)
        .lineBetween(16, belly + 27, x, y)
        .lineStyle(3, 0x98a6ac)
        .lineBetween(16, belly + 25, x, y - 2);
      for (let i = 25; i < x; i += 17) legs.fillStyle(0xffbd66).fillRect(i, belly + 27 + (i - 16) * 0.258, 6, 2);
    }
  }
  return (
    site: number,
    left: number,
    base: number,
    z: number,
    sky: Light,
    m: ReturnType<typeof motion>,
    visible: boolean,
    t: number
  ) => {
    const x = (site - left) * z;
    const ground = base - terrain(rover.world, site) * z;
    const altitude = (m.height * scene.scale.height * 0.68) / z;
    const sink = 6 * Math.sin(Math.PI * ease((t - touchdown) / 0.052));
    const y = ground - (altitude + 50 + belly - sink) * z;
    const px = x + m.height * scene.scale.width * 0.31;
    const show = visible && px > -160 * z && px < scene.scale.width + 160 * z;
    shell.setVisible(show).setAlpha(Number(show));
    legs.setVisible(show);
    glow.setVisible(show);
    hold.setVisible(show);
    hatch.setVisible(show);
    shell
      .setPosition(px, y)
      .setDisplaySize(280 * z, 175 * z)
      .setRotation(-0.1 * m.height);
    shadow(base, z, sky, site + (px - x) / z, belly + 50, altitude);
    if (!show) return;
    const sun = sky.day * sky.shade;
    const steel = Phaser.Display.Color.GetColor(
      tint.r * (0.48 + 0.52 * sun),
      tint.g * (0.59 + 0.41 * sun),
      tint.b * (0.85 + 0.15 * sun)
    );
    shell.setTint(paint, paint, steel, steel);
    if (hold.depth > 7 !== m.door > 0) {
      hold.setDepth(m.door ? 8.4 : 5.92);
      hatch.setDepth(m.door ? 8.5 : 5.96);
    }
    hold
      .setPosition(px + 20 * z, y + (belly - 4) * z)
      .setDisplaySize(133 * z, 66 * z)
      .setAlpha(m.gear)
      .setTint(steel);
    legs.setPosition(px, y).setScale(z);
    const redraw = !parked || m.door > 0 || m.gear < 1;
    drawGear(m);
    if (redraw) {
      hatch
        .clear()
        .fillStyle(0xffda9b)
        .fillRect(16, belly - 18, 3, 43);
      for (let i = 0; i < 6; i++) {
        const height = 7 * (1 - m.door);
        hatch.fillStyle(i % 2 ? 0x42546d : 0x22334b).fillRect(15, belly - 18 + i * height, 7, height);
      }
    }
    hatch.setPosition(px, y).setScale(z).setAlpha(m.gear);
    glow
      .setPosition(px + z * 28, ground)
      .setDisplaySize(177 * z, 44 * z)
      .setTint(m.door ? 0xffbe71 : colour)
      .setAlpha((0.21 + 0.53 * m.door) * (1 - m.height));
    return px;
  };
}

// One small reusable pool handles plasma, cloud wisps and the touchdown wash.
export function arrivalArt(
  scene: Phaser.Scene,
  rover: Rover,
  hull: ShipHullId,
  pilot: ReturnType<typeof approachShip>
) {
  const { world } = rover;
  const dock = rover.spec.lift ? undefined : bay(scene, rover, hull, pilot.image.tintTopLeft);
  const veil = scene.add.rectangle(0, 0, 1, 1, 0x030916).setOrigin(0).setDepth(12);
  const dust = world.event === 'beacon' || world.event === 'windows';
  const heat = world.event === 'embers';
  const mist = scene.add
    .rectangle(0, 0, 1, 1, heat ? 0x9b4838 : dust ? 0xb5896d : 0x7991ac)
    .setOrigin(0)
    .setDepth(9.4);
  const plume: Phaser.GameObjects.Image[] = [];
  function fillPlume() {
    for (let i = 0; i < 26; i++)
      plume.push(
        scene.add
          .image(0, 0, PARTICLE_ATLAS, i < 10 ? PARTICLE.glow : PARTICLE.smoke)
          .setDepth(i < 10 ? 5.8 : 10)
          .setBlendMode(i < 10 ? 1 : 0)
          .setVisible(false)
      );
  }
  let resting = false;
  return (
    t: number,
    m: ReturnType<typeof motion>,
    left: number,
    base: number,
    z: number,
    sky: Light,
    away: boolean,
    leaving: boolean
  ) => {
    const { width: w, height: h } = scene.scale,
      span = Math.min(w, h);
    const site = (leaving ? rover.x : left + offsetTo(left, rover.landing)) - berth;
    const pad = dock?.(site, left, base, z, sky, m, !away && t > 0.34, t);
    if (t === 1 && resting) return;
    resting = t === 1;
    if (resting) {
      for (const puff of plume) puff.destroy();
      plume.length = 0;
    } else if (!plume.length && (m.heat || m.cloud || m.wash)) fillPlume();
    const cx = w * (0.5 + 0.09 * Math.sin(t * 10)),
      cy = h * (0.41 + 0.38 * t);
    const size = span * (0.42 + 0.14 * Math.sin(t * 9));
    pilot.place(cx, cy, size, Math.sin(t * 15) * 0.63, 0.65 + m.heat * 0.43, t <= 0.34 ? 1 : 0);
    const fade = 1 - ease(t / 0.075);
    veil
      .setVisible(fade > 0)
      .setDisplaySize(w, h)
      .setAlpha(fade);
    mist
      .setVisible(m.cloud > 0)
      .setDisplaySize(w, h)
      .setAlpha(Math.min(1, m.cloud * 1.14));
    const floor = m.wash ? base - terrain(world, dock ? site : rover.x) * z : 0;
    const skyTint = heat ? 0xff9467 : dust ? 0xe8c496 : world.colour;
    for (let i = 0; i < plume.length; i++) {
      const actor = plume[i],
        side = i % 2 ? 1 : -1;
      const f = (t * 14 + i * 0.618) % 1;
      const rear = i < 10;
      const strength = rear ? m.heat + m.wash : m.cloud + m.wash;
      actor.setVisible(strength > 0.001);
      if (!actor.visible) continue;
      if (m.wash > 0) {
        const x = pad ?? (rover.x - left) * z;

        const colour = heat ? 0xff8a36 : dust ? 0xd4aa83 : rover.spec.lift ? 0xb8edff : 0x9ba39f;
        if (rear && dock)
          actor
            .setPosition(x + side * 64 * z, floor - (28 + 45 * m.height) * z)
            .setDisplaySize(25 * z, (98 + 18 * f) * z)
            .setAlpha(0.38 * m.wash)
            .setTint(0x92eaff)
            .setRotation(0);
        else
          actor
            .setPosition(x + side * (52 + f * 145) * z, floor - (3 + 15 * f) * z)
            .setDisplaySize((53 + 106 * f) * z, (20 + 49 * f) * z)
            .setTint(colour)
            .setAlpha(0.51 * m.wash * Math.sin(f * Math.PI))
            .setRotation(0);
      } else if (rear) {
        actor
          .setPosition(cx + side * size * (0.15 + 0.28 * f), cy + size * (-0.17 + 0.54 * f))
          .setDisplaySize(size * 0.16, size * (0.21 + 0.42 * f))
          .setRotation(-side * 0.41)
          .setTint(i % 3 ? 0xff631e : 0xffe6a3)
          .setAlpha(0.85 * m.heat * (1 - f));
      } else {
        const k = (i * 0.382) % 1;
        actor
          .setPosition(w * (k + side * (t - 0.34) * 1.6), h * (0.5 + 0.32 * Math.sin(i * 15) + (t - 0.34) * 3))
          .setDisplaySize(w * 0.73, span * 0.92)
          .setTint(i % 2 ? 0xc0cfdd : skyTint)
          .setAlpha(m.cloud * 0.87)
          .setRotation(i);
      }
    }
  };
}
