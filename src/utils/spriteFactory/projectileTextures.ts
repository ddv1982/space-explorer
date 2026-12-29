import type Phaser from 'phaser';
import { BEAM_HIT_FRACTION, BEAM_TEXTURE_HEIGHT, BEAM_TEXTURE_WIDTH } from '../../entities/hazardBeamGeometry';
import type { PlayerShotLook } from '../../config/shipSystems';
import { withCanvasFrameStrip, withCanvasTexture } from '../generatedTexture';

// Local coordinates are relative to the hitbox centre. Paint the glow into each frame once.
const DENSITY = 4;
type Canvas = CanvasRenderingContext2D;
type Paint = string | CanvasGradient;
type Painter = (context: Canvas, width: number, height: number) => void;

function centered(draw: (g: Canvas) => void): Painter {
  return (g, width, height) => {
    g.translate(width / 2, height / 2);
    draw(g);
  };
}

function oval(g: Canvas, x: number, y: number, rx: number, ry: number, fill: Paint) {
  g.fillStyle = fill;
  g.beginPath();
  g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  g.fill();
}

function halo(g: Canvas, x: number, y: number, rx: number, ry: number, color: string, alpha = 1) {
  g.save();
  g.translate(x, y);
  g.scale(rx, ry);
  g.globalAlpha = alpha;
  const gradient = g.createRadialGradient(0, 0, 0, 0, 0, 1);
  gradient.addColorStop(0, color);
  gradient.addColorStop(0.15, color + 'cc');
  gradient.addColorStop(0.4, color + '70');
  gradient.addColorStop(0.72, color + '19');
  gradient.addColorStop(1, color + '00');
  oval(g, 0, 0, 1, 1, gradient);
  g.restore();
}

function path(g: Canvas, xy: number[]) {
  g.beginPath();
  g.moveTo(xy[0], xy[1]);
  for (let i = 2; i < xy.length; i += 2) g.lineTo(xy[i], xy[i + 1]);
}

function shape(g: Canvas, color: Paint, ...xy: number[]) {
  path(g, xy);
  g.fillStyle = color;
  g.fill();
}

function line(g: Canvas, color: string, width: number, ...xy: number[]) {
  path(g, xy);
  g.strokeStyle = color;
  g.lineWidth = width;
  g.stroke();
}

function fade(g: Canvas, top: number, bottom: number, ...colors: string[]) {
  const gradient = g.createLinearGradient(0, top, 0, bottom);
  colors.forEach((color, index) => gradient.addColorStop(index / (colors.length - 1), color));
  return gradient;
}

function sides(g: Canvas, draw: () => void) {
  g.save();
  draw();
  g.scale(-1, 1);
  draw();
  g.restore();
}

const ice = '#b9feff',
  white = '#ffffff',
  blue = '#00ceff',
  azure = '#0078ff',
  red = '#ff275a',
  gold = '#ffab30';

// Friendly shots face up. The bright silhouette sits inside a soft additive tail.
const PLAYER_SHOTS: Record<PlayerShotLook, Painter> = {
  bolt: centered((g) => {
    halo(g, 0, -1, 11, 19, azure, 0.78);
    halo(g, 0, -3, 6, 13, blue);
    shape(g, fade(g, -10, 17, ice, blue, azure, '#0033ff00'), 0, -11, 4, -3, 2, 7, 0, 19, -2, 7, -4, -3);
    shape(g, white, 0, -9, 2.4, -3, 0, 10, -2.4, -3);
    sides(g, () => shape(g, blue, 3.8, -6, 5.2, -2, 3, 7, 3.5, -1));
    halo(g, 0, -4, 9, 1.3, ice, 0.75);
  }),
  lance: centered((g) => {
    halo(g, 0, -2, 13, 30, azure, 0.48);
    halo(g, 0, -6, 5, 21, blue, 0.96);
    shape(g, fade(g, -21, 30, white, blue, azure, '#007aff00'), 0, -21, 2.65, -7, 0, 31, -2.65, -7);
    sides(g, () => {
      shape(g, fade(g, -12, 21, ice, blue, '#116dff00'), 1.8, -13, 4.6, -7, 3.2, 17, 3, -6);
      line(g, '#6cf7ff', 0.7, 1.8, -9, 5.2, -6, 2.2, -3);
    });
    shape(g, white, 0, -18, 1.66, -7, 0, 18, -1.66, -7);
    halo(g, 0, -7, 12, 1, ice, 0.85);
    oval(g, 0, -7, 1.6, 2.4, white);
  }),
  pellet: centered((g) => {
    halo(g, 0, 0, 10, 14, azure, 0.9);
    shape(g, fade(g, -7, 10, ice, '#10c4ff', '#1257ff33'), 0, -7, 4.2, -2, 2.9, 4, 0, 10, -2.9, 4, -4.2, -2);
    shape(g, white, 0, -5, 2.7, -1, 0, 3, -2.7, -1);
    line(g, '#a8feff', 0.8, -3.3, 2.2, 0, 5.2, 3.3, 2.2);
  }),
  dart: centered((g) => {
    halo(g, 0, -1, 12, 19, '#485aff', 0.78);
    sides(g, () => {
      shape(g, fade(g, -10, 14, white, '#8dcfff', '#525eff00'), 0, -11, 7, 5, 3.4, 2, 4, 16, 1.3, 1);
      shape(g, '#74adff', 1, -10, 6, 1, 6.6, 4, 2, -1);
    });
    shape(g, white, 0, -11, 2.7, -1, 0, 4, -2.7, -1);
    shape(g, fade(g, 1, 20, ice, '#344cff00'), -1.6, 1, 1.6, 1, 0, 20);
  }),
};

export function ensurePlayerBulletTexture(scene: Phaser.Scene): string {
  return withCanvasFrameStrip(scene, 'player-bullet', 26, 64, PLAYER_SHOTS, DENSITY);
}

export type EnemyShotLook = 'shard' | 'split' | 'barb' | 'aimed';

function casing(g: Canvas, ...points: number[]) {
  path(g, points);
  g.closePath();
  g.lineJoin = 'round';
  g.lineWidth = 2.4;
  g.strokeStyle = '#100819';
  g.stroke();
  g.fillStyle = '#28091c';
  g.fill();
}

// Hostile shots face down. An opaque keyline keeps their points legible over sunlit terrain.
const ENEMY_SHOTS: Record<EnemyShotLook, Painter> = {
  shard: centered((g) => {
    halo(g, 0, -1, 12, 16, '#ff154a', 0.82);
    casing(g, 0, 9, -5.7, -0.4, -3.6, -7.2, 0, -5, 3.6, -7.2, 5.7, -0.4);
    const crystal = fade(g, -11, 7, '#eb095000', '#ff0047', '#ff536c', '#ffbe7b');
    shape(g, crystal, 0, 7.1, -4.4, -0.8, -2.6, -11, 0, -4, 2.6, -11, 4.4, -0.8);
    sides(g, () => shape(g, '#ff9283', 0, 6.6, 4.15, -0.65, 3.9, -3, 1, 1.3));
    shape(g, '#fff2dc', 0, 5.5, -2.65, -0.5, 0, -4.2, 2.65, -0.5);
    shape(g, white, 0, 4.8, -1.2, -1.5, 0, -4.5, 1.2, -1.5);
  }),
  split: centered((g) => {
    halo(g, 0, -1, 12, 18, '#ff1b55', 0.79);
    casing(g, 0, 8, -5.8, 1, -4.3, -8, 0, -4, 4.3, -8, 5.8, 1);
    const prong = fade(g, -18, 6, '#ff0d5800', '#ff124c', '#ff626a', '#ffe5b1');
    sides(g, () => {
      shape(g, prong, 0, 6.2, 4.6, 0.6, 3, -17, 1.25, -5, 1.05, 1);
      shape(g, '#fff0cc', 0, 4.8, 3.35, 0.2, 2.68, -7.8, 1.93, -0.7);
    });
  }),
  barb: centered((g) => {
    halo(g, 0, -1, 14, 15, '#fe1643', 0.76);
    casing(g, 0, 8, -7.3, -1, -8.4, -7.9, 0, -3.1, 8.4, -7.9, 7.3, -1);
    shape(g, fade(g, -8, 7, '#ef0a52', '#ff1641', '#ff7963'), 0, 6.8, -6.2, -1.5, -7, -7, 0, -1.8, 7, -7, 6.2, -1.5);
    shape(g, '#ffefcb', 0, 5.4, -5.1, -1.6, -5.7, -4.6, 0, 0.1, 5.7, -4.6, 5.1, -1.6);
    shape(g, white, 0, 4.6, -2.75, 0.2, 0, 1.8, 2.75, 0.2);
  }),
  aimed: centered((g) => {
    halo(g, 0, -2, 13, 22, '#ff2048', 0.8);
    casing(g, 0, 11, -5.3, -2, -3.5, -9, 0, -6, 3.5, -9, 5.3, -2);
    shape(g, fade(g, -21, 9, '#ff0e5a00', '#ff114c', '#ff3040', '#ffbd6d'), 0, -21, -4.15, -2, 0, 9.7, 4.15, -2);
    sides(g, () => {
      shape(g, '#ff5055', 3, 5, 6.85, -1, 7, -6, 5, -2);
      line(g, '#ffedbc', 0.9, 4.3, 1.8, 6.25, -1.5, 6.5, -3.7);
    });
    shape(g, '#ffc969', 0, 8, -2.5, -2, 0, -13, 2.5, -2);
    shape(g, white, 0, 7, -1.35, -1, 0, -10, 1.35, -1);
  }),
};

export function ensureEnemyBulletTexture(scene: Phaser.Scene): string {
  return withCanvasFrameStrip(scene, 'enemy-bullet', 28, 48, ENEMY_SHOTS, DENSITY);
}

export function ensurePicketBoltTexture(scene: Phaser.Scene): string {
  return withCanvasTexture(
    scene,
    'picket-bolt',
    16,
    34,
    centered((g) => {
      halo(g, 0, -1, 8, 15, gold, 0.78);
      casing(g, 0, -8, 3, -3, 1, 7, -1, 7, -3, -3);
      sides(g, () => shape(g, fade(g, -7, 14, '#ffffdf', '#ffbb30', '#ff642000'), 0, -8, 2.8, -3, 2, 13, 0.8, 2));
      shape(g, white, 0, -7, 1.55, -3, 0, 2, -1.55, -3);
    }),
    DENSITY
  );
}

export function ensureBomberBombTexture(scene: Phaser.Scene): string {
  return withCanvasTexture(
    scene,
    'bomber-bomb',
    26,
    32,
    centered((g) => {
      halo(g, 0, 1, 13, 15, '#fc5421', 0.85);
      shape(g, '#130e20', -6, -9, -2, -6, 2, -6, 6, -9, 6, 3, 3, 8, 0, 10, -3, 8, -6, 3);
      sides(g, () => {
        shape(g, fade(g, -8, 6, '#c7ddff', '#53617a', '#222838'), 6, -8, 6, 3, 3, 7, 3, -5);
        line(g, '#ff9249', 1.35, 5, -6, 4, -4, 4, 2, 2, 6);
        line(g, '#ffc075', 1.2, 0, 8.5, 4, 5.8);
      });
      oval(g, 0, -0.8, 3.5, 5, '#4a0d19');
      oval(g, 0, 0, 2.55, 4.6, fade(g, -5, 4, red, gold, '#fffeda'));
      halo(g, 0, 0, 7, 2.7, '#ff702a', 0.9);
      oval(g, 0, 0, 1.25, 2.7, white);
      line(g, '#fff7b2', 1, -5.7, 0, 5.7, 0);
    }),
    DENSITY
  );
}

// The warning rails bound the damaging band. Crossbeams fill the whole height of their body.
function beamFrame(horizontal: boolean, active: boolean, kind?: 'flare' | 'fill'): Painter {
  return (g, w, h) => {
    const span = horizontal ? h : w;
    const edge = horizontal ? 0 : (1 - BEAM_HIT_FRACTION) / 2;
    if (active) {
      const beam = g.createLinearGradient(0, 0, horizontal ? 0 : w, horizontal ? h : 0);
      if (!horizontal) {
        beam.addColorStop(0, '#ffffff00');
        beam.addColorStop(1, '#ffffff00');
      }
      // Normal blending keeps the live edge dark even over a sunlit planet.
      for (const side of [-1, 1]) {
        const at = (offset: number) => 0.5 + side * (0.5 - edge - offset);
        if (!horizontal) beam.addColorStop(at(-0.02), kind === 'fill' ? '#ffffff12' : '#ffffff66');
        beam.addColorStop(at(0), '#0a0c21');
        beam.addColorStop(at(0.02), '#0a0c21');
        beam.addColorStop(at(0.052), kind === 'fill' ? '#ffffff52' : '#ffffffb0');
      }
      beam.addColorStop(0.5, kind === 'fill' ? '#d4bbcc' : white);
      g.fillStyle = beam;
      g.fillRect(0, 0, w, h);
      if (kind === 'flare') {
        // Feather the halo only. The core ends exactly at the collision
        // boundary, with a bright lip on either side of the safe gap.
        const fade = g.createLinearGradient(0, 0, 0, h);
        for (const stop of [0, 0.08, 0.92, 1]) fade.addColorStop(stop, stop === 0 || stop === 1 ? white : '#ffffff00');
        g.globalCompositeOperation = 'destination-out';
        g.fillStyle = fade;
        for (const x of [0, 1 - edge]) g.fillRect(x * w, 0, edge * w, h);
        g.globalCompositeOperation = 'source-over';
        g.fillStyle = white;
        for (const y of [0, h - 1]) g.fillRect(edge * w, y, w * BEAM_HIT_FRACTION, 1);
      }
      return;
    }
    const inset = edge * span;
    g.fillStyle = '#ffffff30';
    g.fillRect(
      horizontal ? 0 : inset,
      horizontal ? inset : 0,
      horizontal ? w : w - 2 * inset,
      horizontal ? h - 2 * inset : h
    );
    // Keep the dashes independent of the frame padding at each edge.
    for (const side of [-1, 1]) {
      const pos = span / 2 + side * (span / 2 - inset);
      if (horizontal) {
        g.setLineDash([0.65, 0.35]);
        line(g, '#060b19', 12, 0, pos - side * 5, w, pos - side * 5);
        line(g, white, 8, 0, pos - side * 4, w, pos - side * 4);
      } else {
        g.setLineDash([2, 1.5]);
        line(g, '#060b19', 3.4, pos, 0, pos, h);
        line(g, white, 1.6, pos, 0, pos, h);
      }
    }
  };
}

const BEAMS = {
  warning: beamFrame(false, false),
  active: beamFrame(false, true),
  flare: beamFrame(false, true, 'flare'),
  fill: beamFrame(false, true, 'fill'),
  crossWarning: beamFrame(true, false),
  crossActive: beamFrame(true, true),
};

export function ensureBeamTexture(scene: Phaser.Scene): string {
  return withCanvasFrameStrip(scene, 'hazard-beam', BEAM_TEXTURE_WIDTH, BEAM_TEXTURE_HEIGHT, BEAMS, DENSITY);
}
