import { createSeededRandom } from '../../utils/seededRandom';
import Phaser from 'phaser';
import { withCanvasTexture } from '../../utils/generatedTexture';

/**
 * Three depths of stars with fixed horizontal bearings:
 * - `far`: fixed-position faint dots drawn via a Blitter at `depth - 2` from a 4x4-cell atlas (~2.5% fill).
 * - `mid` and `near`: sparse brighter haloed and diffraction-spike stars drawn via an additive Blitter.
 */
const STELLAR_COLORS = ['#aec4ff', '#cfdcff', '#ffffff', '#fff4e0', '#ffe2b0', '#ffc690'] as const;

const FAR_SIZE = 512;
const FAR_COUNT = 420;
const FAR_CELL = 4;
const FAR_RADII = [0.4, 0.52, 0.64, 0.76] as const;

const MID_SIZE = 512;
const MID_COUNT = 64;
const MID_SPEED = 0.003;
const MID_ALPHA = 0.95;
const MID_CELL = 16;

const NEAR_SIZE = 1024;
const NEAR_COUNT = 10;
const NEAR_SPEED = 0.008;
const NEAR_ALPHA = 0.9;
const NEAR_CELL = 40;

interface StarTemplate {
  x: number;
  y: number;
  frame: string;
  alpha?: number;
}

interface ActiveBob {
  bob: Phaser.GameObjects.Bob;
  baseX: number;
  baseY: number;
  wrapH: number;
  halfCell: number;
  isNear: boolean;
}

function glow(context: CanvasRenderingContext2D, x: number, y: number, radius: number, color: string, alpha: number) {
  const gradient = context.createRadialGradient(x, y, 0, x, y, radius);
  gradient.addColorStop(0, color);
  gradient.addColorStop(1, 'rgba(0,0,0,0)');
  context.globalAlpha = alpha;
  context.fillStyle = gradient;
  context.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  context.globalAlpha = 1;
}

function dot(context: CanvasRenderingContext2D, x: number, y: number, radius: number, color: string, alpha: number) {
  context.globalAlpha = alpha;
  context.fillStyle = color;
  context.beginPath();
  context.arc(x, y, radius, 0, Math.PI * 2);
  context.fill();
  context.globalAlpha = 1;
}

function spike(context: CanvasRenderingContext2D, x: number, y: number, dx: number, dy: number, color: string) {
  const gradient = context.createLinearGradient(x - dx, y - dy, x + dx, y + dy);
  gradient.addColorStop(0, 'rgba(0,0,0,0)');
  gradient.addColorStop(0.5, color);
  gradient.addColorStop(1, 'rgba(0,0,0,0)');
  context.strokeStyle = gradient;
  context.lineWidth = 1;
  context.beginPath();
  context.moveTo(x - dx, y - dy);
  context.lineTo(x + dx, y + dy);
  context.stroke();
}

function tintHexTowardAccent(hex: string, accent: number, amount: number): string {
  const base = Number.parseInt(hex.slice(1), 16);
  const channel = (shift: number): string => {
    const src = (base >> shift) & 0xff;
    const target = (accent >> shift) & 0xff;
    const tinted = Math.round((src * (255 + (target - 255) * amount)) / 255);
    return tinted.toString(16).padStart(2, '0');
  };
  return `#${channel(16)}${channel(8)}${channel(0)}`;
}

function buildTemplates(
  seed: string,
  size: number,
  count: number,
  prefix: string,
  far = false
): readonly StarTemplate[] {
  const random = createSeededRandom(seed);
  const margin = 12;
  const templates: StarTemplate[] = [];
  for (let index = 0; index < count; index += 1) {
    const x = margin + random() * (size - margin * 2);
    const y = margin + random() * (size - margin * 2);
    const colorIndex = Math.floor(random() * STELLAR_COLORS.length);
    const r = random();
    const a = random();
    if (far) {
      const bucket = Math.min(FAR_RADII.length - 1, Math.floor(r * FAR_RADII.length));
      templates.push({ x, y, frame: `f-${colorIndex}-${bucket}`, alpha: 0.22 + a * 0.5 });
    } else {
      templates.push({ x, y, frame: `${prefix}-${colorIndex}` });
    }
  }
  return templates;
}

const FAR_TEMPLATES = buildTemplates('starfield-far', FAR_SIZE, FAR_COUNT, 'f', true);
const MID_TEMPLATES = buildTemplates('starfield-mid', MID_SIZE, MID_COUNT, 'mid');
const NEAR_TEMPLATES = buildTemplates('starfield-near', NEAR_SIZE, NEAR_COUNT, 'near');

function ensureStarSpriteAtlas(scene: Phaser.Scene, accent: number): string {
  const key = `starfield-sprites-${accent.toString(16).padStart(6, '0')}`;
  if (scene.textures.exists(key)) return key;

  withCanvasTexture(scene, key, 256, 64, (context) => {
    for (let i = 0; i < STELLAR_COLORS.length; i += 1) {
      const baseColor = STELLAR_COLORS[i]!;
      const midColor = tintHexTowardAccent(baseColor, accent, 0.45);
      const mx = i * MID_CELL + MID_CELL / 2;
      const my = MID_CELL / 2;
      glow(context, mx, my, 4.5, midColor, 0.38);
      dot(context, mx, my, 0.95, tintHexTowardAccent('#ffffff', accent, 0.35), 0.9);

      const nx = i * NEAR_CELL + NEAR_CELL / 2;
      const ny = MID_CELL + NEAR_CELL / 2;
      const reach = 14;
      glow(context, nx, ny, reach * 0.75, baseColor, 0.5);
      spike(context, nx, ny, reach, 0, baseColor);
      spike(context, nx, ny, 0, reach, baseColor);
      dot(context, nx, ny, 1.3, '#ffffff', 1);

      for (let r = 0; r < FAR_RADII.length; r += 1) {
        dot(context, (i * FAR_RADII.length + r) * FAR_CELL + 2, 58, FAR_RADII[r]!, baseColor, 1);
      }
    }
  });

  const texture = scene.textures.get(key);
  for (let i = 0; i < STELLAR_COLORS.length; i += 1) {
    texture.add(`mid-${i}`, 0, i * MID_CELL, 0, MID_CELL, MID_CELL);
    texture.add(`near-${i}`, 0, i * NEAR_CELL, MID_CELL, NEAR_CELL, NEAR_CELL);
    for (let r = 0; r < FAR_RADII.length; r += 1) {
      texture.add(`f-${i}-${r}`, 0, (i * FAR_RADII.length + r) * FAR_CELL, 56, FAR_CELL, FAR_CELL);
    }
  }
  return key;
}

function wrapCoord(value: number, span: number): number {
  const mod = value % span;
  return mod < 0 ? mod + span : mod;
}

export interface StarOptics {
  lens: Phaser.GameObjects.Image | null;
  wave: { x: number; y: number; age: number; size: number };
}

export class Starfield {
  private readonly farBlitter: Phaser.GameObjects.Blitter;
  private readonly blitter: Phaser.GameObjects.Blitter;
  private readonly bobs: ActiveBob[] = [];
  private readonly farScrollX: number;
  private readonly farScrollY: number;
  private readonly midScrollX: number;
  private midScrollY: number;
  private readonly nearScrollX: number;
  private nearScrollY: number;
  private lastW = -1;
  private lastH = -1;
  private lastL = Number.NaN;

  /** `offsets` starts each layer at a share of its tile, so every run sees a different sky. */
  constructor(
    scene: Phaser.Scene,
    accent: number,
    depth: number,
    offsets: ReadonlyArray<readonly [number, number]> = []
  ) {
    const [farOffX, farOffY] = offsets[0] ?? [0, 0];
    this.farScrollX = farOffX * FAR_SIZE;
    this.farScrollY = farOffY * FAR_SIZE;

    const [midOffX, midOffY] = offsets[1] ?? [0, 0];
    const [nearOffX, nearOffY] = offsets[2] ?? [0, 0];
    this.midScrollX = midOffX * MID_SIZE;
    this.midScrollY = midOffY * MID_SIZE;
    this.nearScrollX = nearOffX * NEAR_SIZE;
    this.nearScrollY = nearOffY * NEAR_SIZE;

    const atlasKey = ensureStarSpriteAtlas(scene, accent);
    // Sit behind additive mist (-21.5) and nebula (-21) so all additive sky layers draw consecutively.
    this.farBlitter = scene.add.blitter(0, 0, atlasKey).setDepth(depth - 2);
    this.blitter = scene.add.blitter(0, 0, atlasKey).setDepth(depth).setBlendMode(Phaser.BlendModes.ADD);
  }

  resize(width: number, height: number, left = 0): void {
    if (this.lastW === width && this.lastH === height && this.lastL === left) return;
    this.lastW = width;
    this.lastH = height;
    this.lastL = left;
    this.rebuildBobs(width, height, left);
    this.positionBobs();
  }

  scroll(deltaMs: number, optics?: StarOptics): void {
    this.midScrollY -= deltaMs * MID_SPEED;
    this.nearScrollY -= deltaMs * NEAR_SPEED;
    this.positionBobs(optics);
  }

  destroy(): void {
    this.farBlitter.destroy();
    this.blitter.destroy();
    this.bobs.length = 0;
  }

  private rebuildBobs(width: number, height: number, left: number): void {
    this.farBlitter.clear();
    this.blitter.clear();
    this.bobs.length = 0;

    const populate = (
      templates: readonly StarTemplate[],
      tileSize: number,
      cellSize: number,
      alpha: number,
      scrollX: number,
      scrollY: number,
      target: Phaser.GameObjects.Blitter,
      isNear?: boolean
    ) => {
      const cols = Math.max(1, Math.ceil(width / tileSize));
      const rows = Math.max(1, Math.ceil(height / tileSize));
      const wrapW = cols * tileSize;
      const wrapH = rows * tileSize;
      const half = cellSize / 2;
      for (let row = 0; row < rows; row += 1) {
        const oy = row * tileSize;
        for (let col = 0; col < cols; col += 1) {
          const ox = col * tileSize;
          for (const star of templates) {
            const x = wrapCoord(ox + star.x - scrollX, wrapW);
            if (isNear === undefined) {
              const y = wrapCoord(oy + star.y - scrollY, wrapH);
              if (x <= width + half && y <= height + half)
                target.create(left + x - half, y - half, star.frame).setAlpha(star.alpha ?? alpha);
              continue;
            }
            const bob = target.create(left + x - half, 0, star.frame).setAlpha(alpha);
            this.bobs.push({ bob, baseX: bob.x, baseY: oy + star.y, wrapH, halfCell: half, isNear });
          }
        }
      }
    };

    populate(FAR_TEMPLATES, FAR_SIZE, FAR_CELL, 1, this.farScrollX, this.farScrollY, this.farBlitter);
    populate(MID_TEMPLATES, MID_SIZE, MID_CELL, MID_ALPHA, this.midScrollX, 0, this.blitter, false);
    populate(NEAR_TEMPLATES, NEAR_SIZE, NEAR_CELL, NEAR_ALPHA, this.nearScrollX, 0, this.blitter, true);
  }

  // Only bend the stars. Shots, HUD, player and horizon remain in their exact positions.
  private positionBobs(optics?: StarOptics): void {
    const lens = optics?.lens;
    const wave = optics?.wave;
    const radius = (lens?.displayWidth ?? 0) * 0.26;
    const hasLens = Boolean(lens && radius > 0);
    const hasWave = Boolean(wave && wave.age < 1);
    const bobs = this.bobs;
    const midY = this.midScrollY;
    const nearY = this.nearScrollY;

    if (!hasLens && !hasWave) {
      for (let i = 0; i < bobs.length; i += 1) {
        const entry = bobs[i]!;
        const y = wrapCoord(entry.baseY - (entry.isNear ? nearY : midY), entry.wrapH);
        entry.bob.x = entry.baseX;
        entry.bob.y = y - entry.halfCell;
      }
      return;
    }

    const invRadiusSq = hasLens ? 1 / (radius * radius) : 0;
    const waveRadius = hasWave ? wave!.size * (1 - (1 - wave!.age) ** 3) : 0;
    const waveScale = hasWave ? (1 - wave!.age) * 9 : 0;
    for (let i = 0; i < bobs.length; i += 1) {
      const entry = bobs[i]!;
      let x = entry.baseX + entry.halfCell;
      let y = wrapCoord(entry.baseY - (entry.isNear ? nearY : midY), entry.wrapH);
      if (hasLens) {
        const dx = x - lens!.x;
        const dy = y - lens!.y;
        const r2 = (dx * dx + dy * dy) * invRadiusSq;
        if (r2 < 1) {
          const bend = (0.12 * (1 - r2) ** 2) / (0.16 + r2);
          x += dx * bend;
          y += dy * bend;
        }
      }
      if (hasWave) {
        const dx = x - wave!.x;
        const dy = y - wave!.y;
        const distance = Math.sqrt(dx * dx + dy * dy);
        const band = Math.max(0, 1 - Math.abs(distance - waveRadius) / 30);
        const bend = (band * band * waveScale) / Math.max(1, distance);
        x += dx * bend;
        y += dy * bend;
      }
      entry.bob.x = x - entry.halfCell;
      entry.bob.y = y - entry.halfCell;
    }
  }
}
