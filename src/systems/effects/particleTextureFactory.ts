import type Phaser from 'phaser';
import { withCanvasTexture } from '../../utils/generatedTexture';
import { randomFromState } from '../../utils/seededRandom';
import { paintBillow, paintBlast, paintShard, paintShock } from './blastPaint';

/**
 * Shared 512x512 texture atlas holding combat effect sprites, painted with Canvas 2D gradients.
 * Packing them onto one WebGL texture lets every additive explosion layer (fire, ember, spark,
 * muzzle, flare, glow, ring) and engine flame batch together without switching textures.
 */
export const PARTICLE_ATLAS = 'effects-particles';

export const PARTICLE = {
  glow: 'glow',
  jet: 'jet',
  flare: 'flare',
  fire: 'fire',
  smoke: 'smoke',
  spark: 'spark',
  ring: 'ring',
  shock: 'shock',
  shield: 'shield',
} as const;

export type ParticleFrame = (typeof PARTICLE)[keyof typeof PARTICLE];

function radial(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  stops: ReadonlyArray<readonly [number, string]>
): void {
  const gradient = context.createRadialGradient(x, y, 0, x, y, radius);
  for (const [offset, color] of stops) gradient.addColorStop(offset, color);
  context.fillStyle = gradient;
  context.beginPath();
  context.arc(x, y, radius, 0, Math.PI * 2);
  context.fill();
}

/** Gaussian-like round glow: hot centre, long soft falloff. */
function paintGlow(context: CanvasRenderingContext2D, size: number): void {
  const c = size / 2;
  radial(context, c, c, c, [
    [0, 'rgba(255,255,255,1)'],
    [0.18, 'rgba(255,255,255,0.85)'],
    [0.42, 'rgba(255,255,255,0.32)'],
    [0.7, 'rgba(255,255,255,0.08)'],
    [1, 'rgba(255,255,255,0)'],
  ]);
}

function paintJet(context: CanvasRenderingContext2D, width: number, height: number) {
  // The drive bell sits a quarter of the way down the sprite. Pin the
  // brightest compression there even as thrust stretches the exhaust.
  context.translate(width / 2, height / 4);
  context.scale(width / 2, height * 0.24);
  for (const [y, radius, alpha] of [
    [0, 0.98, 1],
    [1.05, 0.74, 0.76],
    [1.89, 0.52, 0.48],
    [2.55, 0.36, 0.26],
  ]) {
    radial(context, 0, y, radius, [
      [0, `rgba(255,255,255,${alpha})`],
      [0.38, `rgba(226,249,255,${alpha * 0.68})`],
      [1, 'rgba(177,223,255,0)'],
    ]);
  }
}

/** Lens flare: round core plus long horizontal and vertical spikes and faint diagonals. */
function paintFlare(context: CanvasRenderingContext2D, size: number): void {
  const c = size / 2;
  radial(context, c, c, c * 0.42, [
    [0, 'rgba(255,255,255,1)'],
    [0.35, 'rgba(255,255,255,0.6)'],
    [1, 'rgba(255,255,255,0)'],
  ]);
  const spike = (angle: number, length: number, width: number, alpha: number): void => {
    context.save();
    context.translate(c, c);
    context.rotate(angle);
    const gradient = context.createLinearGradient(-length, 0, length, 0);
    gradient.addColorStop(0, 'rgba(255,255,255,0)');
    gradient.addColorStop(0.5, `rgba(255,255,255,${alpha})`);
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    context.fillStyle = gradient;
    context.beginPath();
    context.moveTo(-length, 0);
    context.quadraticCurveTo(0, -width, length, 0);
    context.quadraticCurveTo(0, width, -length, 0);
    context.fill();
    context.restore();
  };
  spike(0, c, 2.2, 0.95);
  spike(Math.PI / 2, c, 2.2, 0.95);
  spike(Math.PI / 4, c * 0.55, 1.4, 0.45);
  spike(-Math.PI / 4, c * 0.55, 1.4, 0.45);
}

/** Billowing fire puff: overlapping soft lobes around a bright core. */
function paintFire(context: CanvasRenderingContext2D, size: number): void {
  const c = size / 2;
  const random = randomFromState(7);
  for (let lobe = 0; lobe < 7; lobe += 1) {
    const angle = (lobe / 7) * Math.PI * 2 + random() * 0.6;
    const distance = c * (0.18 + random() * 0.2);
    radial(context, c + Math.cos(angle) * distance, c + Math.sin(angle) * distance, c * (0.42 + random() * 0.14), [
      [0, 'rgba(255,255,255,0.55)'],
      [0.6, 'rgba(255,255,255,0.2)'],
      [1, 'rgba(255,255,255,0)'],
    ]);
  }
  radial(context, c, c, c * 0.62, [
    [0, 'rgba(255,255,255,1)'],
    [0.5, 'rgba(255,255,255,0.45)'],
    [1, 'rgba(255,255,255,0)'],
  ]);
}

/** Lumpy, translucent smoke: many faint blobs so stacked puffs read as volume. */
function paintSmoke(context: CanvasRenderingContext2D, size: number): void {
  const c = size / 2;
  const random = randomFromState(23);
  for (let blob = 0; blob < 11; blob += 1) {
    const angle = random() * Math.PI * 2;
    const distance = c * random() * 0.42;
    const shade = Math.round(200 + random() * 55);
    radial(context, c + Math.cos(angle) * distance, c + Math.sin(angle) * distance, c * (0.3 + random() * 0.25), [
      [0, `rgba(${shade},${shade},${shade},0.32)`],
      [1, `rgba(${shade},${shade},${shade},0)`],
    ]);
  }
}

/** Tapered streak, brightest just behind the leading tip (the texture points along +X). */
function paintSpark(context: CanvasRenderingContext2D, width: number, height: number): void {
  const cy = height / 2;
  const gradient = context.createLinearGradient(0, 0, width, 0);
  gradient.addColorStop(0, 'rgba(255,255,255,0)');
  gradient.addColorStop(0.7, 'rgba(255,255,255,0.8)');
  gradient.addColorStop(0.9, 'rgba(255,255,255,1)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  context.fillStyle = gradient;
  context.beginPath();
  context.moveTo(0, cy);
  context.quadraticCurveTo(width * 0.7, cy - height / 2, width, cy);
  context.quadraticCurveTo(width * 0.7, cy + height / 2, 0, cy);
  context.fill();
}

/** Shockwave: a soft-edged ring with a faint inner wash. */
function paintRing(context: CanvasRenderingContext2D, size: number): void {
  const c = size / 2;
  radial(context, c, c, c, [
    [0, 'rgba(255,255,255,0)'],
    [0.55, 'rgba(255,255,255,0.02)'],
    [0.72, 'rgba(255,255,255,0.18)'],
    [0.8, 'rgba(255,255,255,0.06)'],
    [0.91, 'rgba(255,255,255,1)'],
    [0.95, 'rgba(255,255,255,0.4)'],
    [1, 'rgba(255,255,255,0)'],
  ]);
}

function shield(context: CanvasRenderingContext2D, size: number) {
  const c = size / 2;
  context.translate(c, c);
  for (let i = 0; i < 12; i++) {
    context.rotate(Math.PI / 6);
    context.strokeStyle = i % 3 === 0 ? '#ffffff' : '#71ceff';
    context.lineWidth = i % 3 === 0 ? 2 : 1;
    context.beginPath();
    context.arc(0, 0, c - 4, 0, 0.42);
    context.stroke();
    context.strokeStyle = '#92eaff80';
    context.beginPath();
    context.arc(0, 0, c - 9, 0.12, 0.49);
    context.stroke();
  }
}

/** Variants picked at random for each particle, so no two blasts share a silhouette. */
export const BLAST_FRAMES = ['blast0', 'blast1', 'blast2'];
export const BILLOW_FRAMES = ['billow0', 'billow1', 'billow2'];
export const SHARD_FRAMES = ['shard0', 'shard1', 'shard2', 'shard3'];

interface AtlasFrameSpec {
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  paint: (context: CanvasRenderingContext2D, width: number, height: number) => void;
}

const SHARDS = [
  [
    [0.1, 0.4],
    [0.55, 0.08],
    [0.92, 0.3],
    [0.7, 0.62],
    [0.3, 0.9],
  ],
  [
    [0.06, 0.5],
    [0.7, 0.3],
    [0.95, 0.44],
    [0.6, 0.62],
  ],
  [
    [0.2, 0.12],
    [0.5, 0.3],
    [0.85, 0.16],
    [0.74, 0.7],
    [0.5, 0.56],
    [0.24, 0.88],
  ],
  [
    [0.3, 0.06],
    [0.62, 0.2],
    [0.6, 0.94],
    [0.42, 0.7],
  ],
] as const;

const ATLAS_FRAMES: readonly AtlasFrameSpec[] = [
  { name: PARTICLE.ring, x: 2, y: 2, w: 128, h: 128, paint: (ctx, w) => paintRing(ctx, w) },
  { name: PARTICLE.flare, x: 134, y: 2, w: 96, h: 96, paint: (ctx, w) => paintFlare(ctx, w) },
  { name: PARTICLE.glow, x: 2, y: 134, w: 64, h: 64, paint: (ctx, w) => paintGlow(ctx, w) },
  { name: PARTICLE.jet, x: 234, y: 2, w: 20, h: 96, paint: paintJet },
  { name: PARTICLE.fire, x: 70, y: 134, w: 64, h: 64, paint: (ctx, w) => paintFire(ctx, w) },
  { name: PARTICLE.smoke, x: 138, y: 134, w: 64, h: 64, paint: (ctx, w) => paintSmoke(ctx, w) },
  { name: PARTICLE.spark, x: 206, y: 134, w: 32, h: 6, paint: paintSpark },
  { name: PARTICLE.shield, x: 2, y: 200, w: 54, h: 54, paint: shield },
  { name: PARTICLE.shock, x: 258, y: 2, w: 192, h: 192, paint: paintShock },
  ...BLAST_FRAMES.map((name, i) => ({ name, x: 2 + i * 130, y: 258, w: 128, h: 128, paint: paintBlast(17 + i * 40) })),
  ...BILLOW_FRAMES.map((name, i) => ({ name, x: 2 + i * 130, y: 388, w: 128, h: 124, paint: paintBillow(5 + i * 60) })),
  ...SHARDS.map((points, i) => ({
    name: SHARD_FRAMES[i],
    x: 400,
    y: 260 + i * 34,
    w: 32,
    h: 32,
    paint: paintShard(points),
  })),
];

export function generateEffectsParticleTextures(scene: Phaser.Scene): void {
  if (scene.textures.exists(PARTICLE_ATLAS)) return;
  withCanvasTexture(scene, PARTICLE_ATLAS, 512, 512, (context) => {
    for (const frame of ATLAS_FRAMES) {
      context.save();
      context.translate(frame.x, frame.y);
      context.beginPath();
      context.rect(0, 0, frame.w, frame.h);
      context.clip();
      frame.paint(context, frame.w, frame.h);
      context.restore();
    }
  });
  const texture = scene.textures.get(PARTICLE_ATLAS);
  for (const frame of ATLAS_FRAMES) {
    texture.add(frame.name, 0, frame.x, frame.y, frame.w, frame.h);
  }
}
