import Phaser from 'phaser';
import type { Encounter, FlightPath } from '@/config/flightPaths';
import { PARTICLE, PARTICLE_ATLAS } from '@/systems/effects/particleTextureFactory';
import { ease, projectedSize, type projectPassage } from '@/systems/flight/passage';
import { createSeededRandom } from '@/utils/seededRandom';
import { createPlanet } from '../shared/orbit';

type Orbit = ReturnType<typeof projectPassage>;
type Pass = (orbit: Orbit, t: number, alpha: number) => void;

const traffic = {
  ark: [0, 1, 0.68],
  convoy: [1, 4, 0.22],
  terminal: [2, 1, 0.48],
  glacier: [3, 6, 0.37],
  crust: [4, 5, 0.42],
  wreckage: [1, 3, 0.58],
} as const;

// Reconstruct every pose from distance. Pause, Still, resizes and retries need no clocks or tweens.
export function createEncounters(scene: Phaser.Scene, path: FlightPath, seed: number, left: boolean) {
  const random = createSeededRandom(`sky-${seed}-${path.name}`);
  const glow = (frame: string, tint: number) =>
    scene.add.image(0, 0, PARTICLE_ATLAS, frame).setDepth(-16).setBlendMode(Phaser.BlendModes.ADD).setTint(tint);

  function createPass(kind: Encounter, late: boolean): Pass {
    const tilt = random() * 0.32 - 0.16;
    if (kind === 'moonrise') {
      const moon = createPlanet(scene, 6, -19, left);
      const direction = path.track === 'rings' || path.track === 'deep' ? 1 : -1;
      return ({ x, y, side, diameter: d, span }, t, alpha) => {
        const rise = ease(t);
        moon?.(
          x - side * d * (0.27 + 0.24 * rise),
          y + direction * d * (0.12 + 0.22 * rise),
          span * (0.14 + 0.14 * rise),
          0xaebedb,
          alpha
        );
      };
    }
    if (kind === 'meteor') {
      const trails = Array.from({ length: 6 }, (_, i) => ({
        streak: glow(PARTICLE.flare, i ? 0xffc583 : 0xffefe1),
        spread: (random() - 0.5) * 0.19,
        lag: random() * 0.15,
      }));
      return ({ span, side }, t, alpha) => {
        const split = ease((t - 0.44) * 4);
        for (const [i, { streak, spread, lag }] of trails.entries()) {
          const size = span * (i ? 0.12 : 0.36);
          const x = span * (0.32 - 0.24 * t + spread * split);
          streak
            .setPosition(
              (side > 0 ? scene.scale.width : 0) - side * x,
              scene.scale.height * (0.19 + 0.53 * t - lag * split)
            )
            .setDisplaySize(size, size * 0.076)
            .setRotation(side * (1.09 + spread * split * 2))
            .setAlpha(alpha * (i ? 0.78 * split : 1 - 0.9 * split));
        }
      };
    }
    if (kind === 'diamond') {
      const glint = glow(PARTICLE.flare, 0xfff4db);
      const halo = glow(PARTICLE.glow, 0xffcb8b);
      return ({ x, y, side, diameter: d, span }, t, alpha) => {
        const angle = Math.PI / 6;
        const sx = x - side * 0.5 * d * Math.cos(angle),
          sy = y - 0.5 * d * Math.sin(angle);
        const size = Math.min(d, span) * (0.43 + 0.48 * Math.sin(t * Math.PI) ** 2);
        glint
          .setPosition(sx, sy)
          .setDisplaySize(size, size * 0.18)
          .setAlpha(alpha);
        halo
          .setPosition(sx, sy)
          .setDisplaySize(size * 0.38, size * 0.38)
          .setAlpha(0.86 * alpha);
      };
    }
    if (kind === 'storm' || kind === 'eruption' || kind === 'tidal-star') {
      if (!scene.textures.exists(kind)) return () => {};
      const image = scene.add
        .image(0, 0, kind)
        .setDepth(kind === 'eruption' ? -18.72 : kind === 'tidal-star' ? -18.12 : -18.18)
        .setBlendMode(Phaser.BlendModes.ADD);
      if (kind === 'tidal-star') {
        return ({ side, span }, t, alpha) => {
          const size = Math.min(1024, span * (0.8 - 0.4 * ease(t)));
          const { width: w, height: h } = scene.scale;
          image
            .setFlipX(side > 0)
            .setPosition(w * (0.5 - side * 0.29) + side * size * 0.27, h * (0.21 + 0.31 * t))
            .setDisplaySize(size, size * 0.5)
            .setRotation(-side * 0.68)
            .setAlpha(alpha);
        };
      }
      if (kind === 'eruption') {
        image.setOrigin(0.5, 0.76);
        return ({ x, y, diameter: d, side, span }, t, alpha) => {
          const angle = 0.63 + tilt;
          const size = Math.min(768, d * 0.75, span * 0.69);
          image
            .setPosition(x - side * d * 0.487 * Math.cos(angle), y - d * 0.487 * Math.sin(angle))
            .setRotation(-side * (Math.PI / 2 - angle))
            .setDisplaySize(size, size * (0.28 + t * 0.54))
            .setAlpha(alpha);
        };
      }
      return ({ x, y, diameter: d, side, span }, t, alpha) => {
        const size = Math.min(768, d * 0.63, span * 0.73);
        image
          .setPosition(x - side * d * 0.31, y + d * (path.track === 'rings' ? 0.18 : -0.19))
          .setRotation(side * (tilt - 0.16))
          .setDisplaySize(size, (size * 2) / 3)
          .setAlpha(alpha * (0.63 - 0.32 * Math.cos(t * 22)));
      };
    }

    const [frame, count, extent] = traffic[kind];
    const pieces = Array.from({ length: count }, (_, i) => {
      const hulk = kind === 'wreckage';
      const body = scene.add
        .image(0, 0, hulk ? 'frontier' : 'transit', String(frame))
        .setDepth(-14.5)
        .setTint(hulk ? 0xa38c93 : 0xb9c6db);
      const lamp = hulk ? glow(PARTICLE.glow, 0xff5922).setDepth(-14.4) : null;
      return {
        body,
        lamp,
        bearing: i ? random() * 0.23 : 0.12,
        offset: i ? (i % 2 ? 1 : -1) * (0.1 + 0.085 * i) : 0,
        angle: kind === 'convoy' || count === 1 ? tilt : random() * 6.28,
        scale: i ? 0.25 + random() * 0.44 : 1,
      };
    });
    const cable =
      kind === 'terminal' ? scene.add.image(0, 0, '__WHITE').setTint(0xffcc88).setDepth(-14.6).setOrigin(0.5, 0) : null;
    return ({ side, span }, t, alpha) => {
      const { width: w, height: h } = scene.scale;
      const edge = late ? -side : side;
      const depth = projectedSize(0.48, 1.42, t);
      for (const { body, lamp, bearing, offset, angle, scale } of pieces) {
        const width = Math.min(body.frame.cutWidth, span * extent * depth * scale);
        const x = (edge > 0 ? w : 0) - edge * span * (bearing + 0.065 - 0.12 * t);
        const y = h * (0.16 + 0.74 * t + offset);
        body
          .setPosition(x, y)
          .setDisplaySize(width, (width * body.height) / body.width)
          .setFlipX(edge > 0)
          .setRotation(angle + edge * (t - 0.5) * 0.35)
          .setAlpha(alpha * 0.81);
        lamp
          ?.setPosition(x, y)
          .setDisplaySize(width * 0.16, width * 0.16)
          .setAlpha(alpha * (0.56 + 0.25 * Math.sin(t * 37 + angle)));
        cable
          ?.setPosition(x, y)
          .setDisplaySize(1.4, h)
          .setRotation(edge * 0.21)
          .setAlpha(alpha * 0.59);
      }
    };
  }

  const passes = path.encounters.map((kind, index) => {
    const draw = createPass(kind, index === 1);
    const duration = kind === 'meteor' ? 0.12 : 0.64;
    const start = index * 0.3 + (0.64 - duration) / 2 + random() * 0.06;
    return { draw, start, kind, duration };
  });
  return (pose: Orbit, p: number) => {
    let boost = 0;
    for (const { draw, start, kind, duration } of passes) {
      const t = Math.max(0, Math.min(1, (p - start) / duration));
      const alpha = ease(t * 4.6) * ease((1 - t) * 4.6);
      draw(pose, t, alpha);
      if (kind === 'diamond' || kind === 'eruption' || kind === 'tidal-star') boost += 0.23 * alpha;
    }
    return boost;
  };
}
