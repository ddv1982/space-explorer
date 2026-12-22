import type Phaser from 'phaser';
import { dimCombat, getVisualQualityProfile } from '@/config/visualQuality';
import type { setPieceAt } from '@/systems/flight/setPiece';
import { warmShader } from '@/utils/warmShader';
import { showLoadRetry } from '@/ui/loadRetry';
import { noiseSheet } from './noiseSheet';
import { createShadows } from './shadows';
import { audioManager } from '@/systems/AudioManager';
import { aurelia } from './grounds/aurelia';
import { ilyra } from './grounds/ilyra';
import { lumenGate } from './grounds/lumenGate';
import { miraShoal } from './grounds/miraShoal';
import { nacre } from './grounds/nacre';
import { solenne } from './grounds/solenne';
import { hiveLathe } from './grounds/hiveLathe';
import { omegaSpire } from './grounds/omegaSpire';
import { umbralRook } from './grounds/umbralRook';
import { vesperNine } from './grounds/vesperNine';
import { cinderreach } from './grounds/cinderreach';
import { gearhaven } from './grounds/gearhaven';
import { bastionFall } from './grounds/bastionFall';
import { korraVale } from './grounds/korraVale';
import { PARTS, type Ground } from './grounds/ground';
import { LAMPS, terrainShader } from './terrainShader';

const ROCK = 'lowpass-rock';
const RELIEF = 'lowpass-relief';
const DETAIL = 'lowpass-detail';
const SHEETS = [ROCK, RELIEF, DETAIL] as const;
const sheetsOf = (ground: Ground) => (ground.detail ? SHEETS : SHEETS.slice(0, 2));
/** Above every orbital layer and below the flight shade. */
const DEPTH = -13.2;

const GROUNDS: Partial<Record<number, Ground>> = {
  1: lumenGate,
  2: miraShoal,
  3: cinderreach,
  4: gearhaven,
  5: korraVale,
  6: bastionFall,
  7: vesperNine,
  8: umbralRook,
  9: hiveLathe,
  10: omegaSpire,
  11: aurelia,
  12: ilyra,
  13: nacre,
  14: solenne,
};

export function queueLowPass(scene: Phaser.Scene, level: number) {
  const ground = GROUNDS[level];
  const { textures } = scene;
  if (scene.registry.get(ROCK) !== ground?.file)
    for (const key of SHEETS) if (textures.exists(key)) textures.remove(key);
  scene.registry.set(ROCK, ground?.file);
  if (!ground) return;
  const files = {
    [ROCK]: `/assets/lowpass/${ground.file}.webp`,
    [RELIEF]: `/assets/lowpass/${ground.file}-form.webp`,
    [DETAIL]: ground.detail,
  };
  // One lost sheet is fetched again on its own.
  for (const key of sheetsOf(ground)) if (!textures.exists(key)) scene.load.image(key, files[key]!);
}

const loaded = (scene: Phaser.Scene, ground: Ground) => sheetsOf(ground).every((key) => scene.textures.exists(key));

/** Offers another download when part of this sector's ground is missing. */
export function finishLowPassLoading(scene: Phaser.Scene, level: number) {
  const ground = GROUNDS[level];
  if (!ground || loaded(scene, ground)) return true;
  showLoadRetry(scene, 'Artwork');
  return false;
}

export type LowPass = NonNullable<ReturnType<typeof createLowPass>>;

export function createLowPass(scene: Phaser.Scene, level: number, mirrored: boolean) {
  const world = GROUNDS[level];
  const side = mirrored ? -1 : 1;
  if (!world || !loaded(scene, world)) return;
  const noise = noiseSheet(scene);
  const quad = scene.add
    .shader(
      {
        name: `LowPass-${world.file}`,
        fragmentSource: terrainShader(world.source),
        initialUniforms: { uRock: 0, uRelief: 1, uDetail: 2, uNoise: 3 },
      },
      0,
      0,
      1,
      1,
      [ROCK, RELIEF, world.detail ? DETAIL : noise, noise]
    )
    .setDepth(DEPTH);
  const cold = warmShader(scene);
  const detail = Number(getVisualQualityProfile().tier !== 'low');
  const view = [0, 0, 0, 0],
    veil = [0, 0, 0, detail],
    lake = [0, 0, 0.3, 0],
    lamps = new Array<number>(LAMPS * 4).fill(0),
    hues = new Array<number>(LAMPS * 3).fill(0),
    life = new Array<number>(LAMPS).fill(0),
    peak = new Array<number>(LAMPS).fill(0),
    parts = new Array<number>(PARTS * 4).fill(0);
  let slot = 0,
    clock = 0,
    beat = 0,
    scale = 1,
    originX = 0,
    originY = 0;
  const shadows = createShadows(scene, DEPTH + 0.05, world.casts);
  let splash = 0;
  const orbit = new Set<Phaser.GameObjects.GameObject>();
  /** The camera skips the whole orbital view while solid ground covers it. */
  function bury(ground: boolean) {
    const camera = scene.cameras.main;
    for (const item of orbit) item.cameraFilter &= ~camera.id;
    orbit.clear();
    if (!ground) return;
    for (const item of scene.children.list) {
      const { depth } = item as Phaser.GameObjects.Image;
      if (item === quad || depth > DEPTH) continue;
      orbit.add(item);
      item.cameraFilter |= camera.id;
    }
  }
  return {
    shadows,
    veil: world.veil,
    get down() {
      return orbit.size > 0;
    },
    get strike() {
      return world.strike?.(parts) ?? 0;
    },
    /** Screen pixels flown over so far. */
    get travel() {
      return view[2] * scale;
    },
    /** Draws the pass around the view centre. `delta` is 0 whenever the scenery is held. */
    layout(
      { cover, ground, travel }: ReturnType<typeof setPieceAt>,
      { width, height, left }: { width: number; height: number; left: number },
      delta: number
    ) {
      if (ground !== orbit.size > 0) bury(ground);
      const visible = ground || cover > 0;
      if (quad.visible !== (visible || cold())) quad.setVisible(visible || cold());
      if (!visible) return;
      clock += delta / 1000;
      // The score keeps time. Without it the scenery keeps its own.
      if (delta) beat = audioManager.musicBeat() ?? beat + delta / 640;
      // A phone sees the middle of the canyon at the same scale as a desktop window.
      scale = Math.max(width, height * (world.portrait ?? 1.18));
      originX = left + width / 2;
      originY = height / 2;
      quad.setPosition(originX, originY).setScale(width, height);
      view[0] = (side * width) / scale / 2;
      view[1] = height / scale / 2;
      view[2] = travel;
      view[3] = clock;
      veil[0] = cover;
      veil[1] = Number(ground);
      veil[2] = dimCombat.get() === 'on' ? 0.62 : 1;
      for (let i = 0; i < LAMPS; i++) {
        life[i] = Math.max(0, life[i] - delta / 420);
        lamps[i * 4 + 3] = detail * peak[i] * life[i] * life[i];
      }
      if (splash > 0) {
        splash = Math.max(0, splash - delta / 1500);
        lake[3] = 0.2 * splash * splash;
      }
      world.move?.(clock, parts, beat);
      quad
        .setUniform('uView', view)
        .setUniform('uPart[0]', parts)
        .setUniform('uVeil', veil)
        .setUniform('uLake', lake)
        .setUniform('uLamp[0]', lamps)
        .setUniform('uHue[0]', hues);
    },
    /** World-space light on the ground. The oldest one gives way. */
    flash(x: number, y: number, colour: number, radius: number, strength: number) {
      lamps[slot * 4] = (side * (x - originX)) / scale;
      lamps[slot * 4 + 1] = (originY - y) / scale;
      lamps[slot * 4 + 2] = radius / scale;
      hues[slot * 3] = (colour >> 16) / 255;
      hues[slot * 3 + 1] = ((colour >> 8) & 255) / 255;
      hues[slot * 3 + 2] = (colour & 255) / 255;
      peak[slot] = strength;
      life[slot] = 1;
      slot = (slot + 1) % LAMPS;
    },
    /** Lift the lava around a point until it drowns the canyon floor. */
    flood(x: number, y: number, radius: number, rise: number) {
      lake[0] = (side * (x - originX)) / scale;
      lake[1] = (originY - y) / scale;
      lake[2] = radius / scale;
      lake[3] = rise;
    },
    /** A pool opens in the crust and swells until it erupts. */
    vent(x: number, y: number, r: number, charge: number) {
      if (splash > 0) return;
      this.flood(x, y, r * 3.3, 0.32 * charge);
      if (charge > 0.99) this.flash(x, y, 0xff8a30, r * 7, 1.2);
    },
    /** Something heavy falls into the ground: the lava jumps, then settles. */
    crash(x: number, y: number, size: number) {
      this.flood(x, y, size * 34, 0.2);
      this.flash(x, y, world.ember, size * 110, 3);
      splash = 1;
    },
  };
}
