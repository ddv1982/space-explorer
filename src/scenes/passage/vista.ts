import { SECTOR_PATHS } from '@/config/flightPaths';
import { createPanorama } from '../shared/panorama';
import { getPlayerState } from '@/systems/PlayerState';
import { hullTint } from '@/config/mastery';
import { isLastLevel } from '@/config/LevelsConfig';
import { getShipHull, type ShipHullId, type ShipHullSpec } from '@/config/shipHulls';
import { PLAYER_SPRITE, restingFrame } from '@/config/shipyardSprites';
import { surveysFound } from '@/config/expedition';
import Phaser from 'phaser';
import { type Crossing } from '@/config/crossings';
import { getBackgroundMotion } from '@/config/motionSettings';
import { Starfield } from '@/systems/parallax/Starfield';
import { PARTICLE, PARTICLE_ATLAS, generateEffectsParticleTextures } from '@/systems/effects/particleTextureFactory';
import { ease, projectedSize } from '@/systems/flight/passage';
import { createSeededRandom } from '@/utils/seededRandom';
import { FILM_KEY, filmImage } from '@/systems/flight/filmSprites';
import { createPlanet, createSunlight } from '../shared/orbit';

// The original sheet also carries the ray and the other pilot in the contact scene.
function rearKey(id: ShipHullId) {
  return id === 'vanguard' ? FILM_KEY : `passage-${id}`;
}

export function queueFilm(scene: Phaser.Scene, hull: ShipHullId = 'vanguard') {
  if (!scene.textures.exists('harbour')) scene.load.image('harbour', '/assets/planets/harbour.webp');
  function queue(key: string) {
    if (!scene.textures.exists(key))
      scene.load.spritesheet(key, `/assets/planets/${key}.webp`, { frameWidth: 512, frameHeight: 512 });
  }
  queue(FILM_KEY);
  if (hull !== 'vanguard') queue(rearKey(hull));
}

function filmShip(scene: Phaser.Scene, spec: ShipHullSpec) {
  const key = rearKey(spec.id);
  const rear = scene.textures.exists(key);
  const image = rear
    ? scene.add.image(0, 0, key, '1')
    : scene.add.image(0, 0, spec.textureKey, String(restingFrame(PLAYER_SPRITE)));
  image.setDepth(6).setTint(hullTint(spec.id, getPlayerState(scene.registry).voyage?.mode === 'plus'));
  // Foreshorten the overhead combat view if the optional rear sheet failed to load.
  return { image, rear, aspect: rear ? 1 : 0.68 };
}

export function approachShip(scene: Phaser.Scene, id: ShipHullId | undefined) {
  const spec = getShipHull(id);
  const { image: hull, rear, aspect } = filmShip(scene, spec);
  const heavy = spec.id === 'bastion';
  const spacing = heavy ? 0.13 : 0.08;
  const tail = rear ? (heavy ? 0.17 : 0.18) : 0.28;
  const jets = [-1, 1].map(() =>
    scene.add
      .image(0, 0, PARTICLE_ATLAS, PARTICLE.glow)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint(spec.id === 'vanguard' ? 0x55dfff : spec.engineTint)
      .setDepth(5)
      .setOrigin(0.5, 0.12)
  );
  function place(x: number, y: number, width: number, roll: number, thrust: number, alpha = 1) {
    const pose = roll < -0.29 ? 0 : roll > 0.29 ? 2 : 1;
    if (rear && Number(hull.frame.name) !== pose) hull.setFrame(String(pose));
    hull
      .setPosition(x, y)
      .setDisplaySize(width, width * aspect)
      .setRotation(roll * 0.09)
      .setAlpha(alpha);
    // The projected nozzles shift together and dip on opposite sides in a bank.
    const bank = rear ? pose - 1 : 0;
    const offset = bank ? spacing * 0.93 : spacing;
    for (let i = 0; i < jets.length; i++) {
      const side = i * 2 - 1;
      jets[i]
        .setPosition(x + width * (side * offset + bank * 0.014), y + width * (tail + side * bank * spacing * 0.4))
        .setDisplaySize(width * (heavy ? 0.14 : 0.105), width * thrust)
        .setAlpha(alpha * 0.91)
        .setRotation(hull.rotation);
      Phaser.Math.RotateAround(jets[i], x, y, hull.rotation);
    }
  }
  return {
    place,
    image: hull,
    destroy() {
      hull.destroy();
      for (const jet of jets) jet.destroy();
    },
  };
}

function panorama(route: Crossing['vista'], i: number): [string, string] {
  switch (route) {
    case 'aurora':
    case 'choir':
      return [FILM_KEY, '3'];
    case 'ice':
      return ['transit', '3'];
    case 'ash':
      return ['transit', '4'];
    case 'city':
      return ['frontier', i % 3 === 0 ? '2' : '0'];
    case 'reef':
      return i % 2 ? [FILM_KEY, '3'] : ['transit', '4'];
    case 'wreck':
      return ['frontier', '1'];
    case 'eclipse':
      return ['orbital', String(i % 3)];
    case 'fleet':
    case 'home':
      return ['transit', i % 3 === 0 ? '0' : '1'];
  }
}

/** All projection is measured from the horizon. Steering never moves the sky. */
export function createVista(
  scene: Phaser.Scene,
  level: number,
  route: Crossing,
  seed: number,
  nextLevel?: number,
  returning = false
) {
  generateEffectsParticleTextures(scene);
  const motion = getBackgroundMotion() === 'glide';
  const random = createSeededRandom(`passage-${seed}-${level}`);
  const traffic = createPanorama(scene, level, seed, -1);
  const starfield = new Starfield(scene, route.colour, -20);
  const backdrop = scene.textures.exists('nebula-' + level) ? 'nebula-' + level : 'stellar-dust';
  const dust = scene.add.image(0, 0, backdrop).setDepth(-22).setAlpha(0.82);
  let planetX = 0,
    planetY = 0,
    radius = 0;
  const world = createPlanet(scene, level, -16, false, undefined, seed);
  const next = createPlanet(scene, nextLevel ?? (isLastLevel(level) ? 1 : level + 1), -18, true);
  const light = createSunlight(scene, route.colour, false);
  const halo = (depth: number, tint: number) =>
    scene.add
      .image(0, 0, PARTICLE_ATLAS, PARTICLE.glow)
      .setDepth(depth)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint(tint);
  const limb = halo(-14, route.colour);
  let restored = false;
  const windows = Array.from({ length: 7 }, () => halo(-13, 0xffd797).setVisible(false));
  const aurora = scene.textures.exists('aurora')
    ? scene.add.image(0, 0, 'aurora').setDepth(-15).setBlendMode(Phaser.BlendModes.ADD)
    : null;
  const plane = scene.textures.exists('ice-plane')
    ? scene.add.image(0, 0, 'ice-plane').setDepth(-14).setBlendMode(Phaser.BlendModes.ADD)
    : null;
  const fold = halo(-9, 0x8855ff);
  const star = halo(-9, 0xf5ebff);
  const diffraction = scene.add
    .image(0, 0, PARTICLE_ATLAS, PARTICLE.flare)
    .setDepth(-8)
    .setBlendMode(Phaser.BlendModes.ADD);
  const fires =
    route.vista === 'ash' && scene.textures.exists('eruption')
      ? scene.add.image(0, 0, 'eruption').setDepth(-14).setBlendMode(Phaser.BlendModes.ADD)
      : null;
  const gates = [0, 1, 2].map(() => filmImage(scene, 4, -8));
  const fleet = ['fleet', 'home'].includes(route.vista);
  const scenery = Array.from({ length: returning ? 0 : fleet ? 20 : 11 }, (_, i) => {
    const [key, frame] = panorama(route.vista, i);
    const art = key === FILM_KEY ? filmImage(scene, 3, -12) : scene.add.image(0, 0, key, frame).setDepth(-12);
    const living = key === FILM_KEY;
    return {
      art,
      living,
      phase: (i + random()) / (fleet ? 20 : 11),
      bend: random() * 0.2,
      side: i % 2 ? 1 : -1,
      spin: random() - 0.5,
    };
  });
  const escorts = Array.from({ length: returning ? 0 : 5 }, () => scene.add.image(0, 0, 'helper-ship').setDepth(2));
  let oldW = 0,
    oldH = 0;
  function draw(delta: number, progress: number, secret: boolean, opening: boolean, found = 0) {
    const { width: w, height: h } = scene.scale,
      unit = Math.min(w, h);
    if (w !== oldW || h !== oldH) {
      oldW = w;
      oldH = h;
      starfield.resize(w, h);
      const width = Math.max(w, h * 1.5);
      dust.setPosition(w * 0.5, h * 0.5).setDisplaySize(width, width / 1.5);
    }
    const p = motion ? progress : 0.48;
    if (motion) starfield.scroll(delta * 1.8);
    traffic(p, secret ? 0 : opening ? 0.55 : 0.78);
    const dawn = route.vista === 'eclipse' ? Math.sin(p * Math.PI) ** 4 : 0;
    const d = unit * (opening ? 1.32 : 1.55 - 0.73 * ease(p));
    const x = w * 0.86 + d * 0.14 - Math.max(0, w - h * 1.8) * 0.09,
      y = h * 0.42 + d * 0.08;
    dust.setTint(secret ? 0xa881ff : 0xffffff);
    planetX = x;
    planetY = y;
    radius = d * 0.5;
    windows.forEach((lamp, i) => {
      const visible = restored && !secret && !opening;
      lamp.setVisible(visible);
      if (!visible) return;
      const a = 2.7 + 0.13 * i;
      const size = d * (0.024 + 0.016 * Math.sin(i * 37 + p * 17));
      lamp
        .setPosition(x + Math.cos(a) * radius * 0.84, y + Math.sin(a) * radius * 0.83)
        .setDisplaySize(size, size * 0.85)
        .setAlpha(0.86);
    });
    world?.(x, y, d, SECTOR_PATHS[level - 1].crossing, secret ? 0 : 1 - 0.54 * dawn);
    world?.advance(delta, secret ? 0 : 0.82 - 0.49 * dawn);
    next?.(
      w * 0.135,
      h * 0.29,
      unit * (0.23 + 0.43 * ease(p)),
      0xd8e6ff,
      secret || opening ? 0 : 0.85 * ease(p),
      delta
    );
    light.update(x, y, d, secret ? 0 : 0.72, dawn);
    limb
      .setPosition(w * 0.62, h * 0.44)
      .setDisplaySize(w * 1.45, unit * 0.68)
      .setAlpha(secret ? 0 : 0.17);
    aurora
      ?.setVisible(!secret && (level === 1 || level === 7 || level === 13))
      .setPosition(w * 0.64, h * 0.39)
      .setDisplaySize(unit * 1.16, unit * 0.44)
      .setAngle(-13)
      .setTint(route.colour)
      .setAlpha(0.78);
    plane
      ?.setVisible(!secret && [2, 4, 7, 9, 11, 12].includes(level))
      .setPosition(w * 0.5, h * (0.58 + 0.21 * p))
      .setDisplaySize(w * 1.6, unit * 0.35)
      .setRotation(-0.13)
      .setTint(route.colour)
      .setAlpha(0.5);
    fires
      ?.setVisible(!secret)
      .setPosition(x - d * 0.4, y - d * 0.34)
      .setDisplaySize(d * 0.65, d * 0.43)
      .setRotation(-0.82)
      .setAlpha(0.72);
    star
      .setVisible(secret)
      .setPosition(w * 0.5, h * 0.4)
      .setDisplaySize(unit * 0.31, unit * 0.31);
    diffraction
      .setVisible(secret || opening)
      .setPosition(w * (secret ? 0.5 : 0.4), h * (secret ? 0.4 : 0.39))
      .setDisplaySize(unit * 1.35, unit * 0.19)
      .setAlpha(secret ? 0.96 : 0.44);
    fold
      .setVisible(secret)
      .setPosition(w / 2, h * 0.4)
      .setDisplaySize(unit * 2, unit * 1.4);
    for (const [i, ring] of gates.entries()) {
      const locked = route.vista === 'wreck';
      ring.setVisible(!opening && (secret || locked));
      if (!ring.visible) continue;
      const t = (p * 1.1 + i / 3) % 1;
      const radius = Math.min(1220, projectedSize(0.36, 2.4, t) * unit);
      ring
        .setPosition(w * 0.5, h * 0.44)
        .setDisplaySize(radius, radius * 0.8)
        .setRotation(t * 0.33 + i)
        .setAlpha(0.82 * ease(t * 5) * ease((1 - t) * 5))
        .setTint(secret ? 0xbc96ff : 0x958176);
    }
    for (const { art, phase, bend, side, spin, living } of scenery) {
      art.setVisible(!opening && !secret);
      if (!art.visible) continue;
      const t = (phase + p * (fleet ? 0.42 : 1.1)) % 1;
      const z = projectedSize(0.16, 1, t);
      const width = Math.min(art.frame.cutWidth, unit * z * (living ? 0.68 : fleet ? 0.26 : 0.52));
      art
        .setPosition(w * (0.5 + side * (0.06 + 1.12 * z * (bend + 0.44))), h * (0.33 + z * (0.6 + spin * 0.6)))
        .setDisplaySize(width, (width * art.height) / art.width)
        .setAlpha(ease(t * 7) * ease((1 - t) * 7) * (0.48 + 0.48 * t))
        .setRotation(living ? side * 0.36 + 0.14 * Math.sin(t * 12) : fleet ? spin * 0.21 : spin * (2 + t))
        .setTint(living ? 0xe1ecff : 0x9eaec7);
    }
    const company = surveysFound(found);
    escorts.forEach((ship, i) =>
      ship
        .setVisible(i < company && !secret && !opening)
        .setPosition(
          w * (0.5 + (i % 2 ? 1 : -1) * (0.13 + 0.055 * i)),
          h * (0.34 + 0.055 * i + 0.025 * Math.sin(p * 8 + i))
        )
        .setScale(0.56 + i * 0.12)
    );
  }
  return {
    draw,
    motion,
    forecast: world?.forecast,
    relight() {
      restored = true;
    },
    region(x: number, y: number) {
      if (!radius || Math.hypot(x - planetX, y - planetY) > radius) return;
      const f = world?.forecast;
      if (
        f &&
        Math.hypot(
          (x - planetX) / radius + f.radius * Math.cos(f.angle),
          (y - planetY) / radius + f.radius * Math.sin(f.angle)
        ) < f.span
      )
        return 1;
      return y > planetY + radius * 0.26 ? 2 : 0;
    },
  };
}
